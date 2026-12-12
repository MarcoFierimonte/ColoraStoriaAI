import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import { ProviderExecutionError } from '../backend/src/modules/ai-providers/index.ts';
import {
  DefaultBetaAccessService,
  InMemoryBetaInviteStore,
} from '../backend/src/modules/beta-access/index.ts';
import { parseServerConfig } from '../backend/src/modules/config/index.ts';
import {
  DefaultFakeDoorService,
  FakeDoorError,
  InMemoryFakeDoorStore,
} from '../backend/src/modules/fake-door/index.ts';
import { FilesystemPromptRepository } from '../backend/src/modules/prompts/index.ts';
import { createColoringRouter } from '../backend/src/routes/coloringRoutes.ts';
import {
  createAdminFakeDoorRouter,
  createPublicFakeDoorRouter,
} from '../backend/src/routes/fakeDoorRoutes.ts';
import type {
  AccessSessionResponse,
  AdminFakeDoorSummaryResponse,
  ColoringGenerationResponse,
  RecordFakeDoorIntentResponse,
  ResetFakeDoorMetricsResponse,
} from '../shared/types/index.ts';

function extractCookiePair(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0] ?? '';
}

test('DefaultFakeDoorService enforces disabled state, deduplicates intent cookies, caps 2 trials per IP per 7 days, and refunds cleanly', async () => {
  let currentNowMs = 1_750_000_000_000;
  const store = new InMemoryFakeDoorStore();

  const disabledConfig = parseServerConfig({
    NODE_ENV: 'production',
    BETA_INVITE_REQUIRED: 'true',
    BETA_SESSION_SECRET: 'secret-fake-door-key-for-tests-2026',
    FAKE_DOOR_ENABLED: 'false',
  });
  const disabledService = new DefaultFakeDoorService(
    store,
    disabledConfig,
    () => currentNowMs
  );

  await assert.rejects(
    () =>
      disabledService.recordIntentAndGrantTrial(
        { headers: {}, ip: '203.0.113.10' },
        { packageId: 'convenienza_12' }
      ),
    (err: unknown) =>
      err instanceof FakeDoorError &&
      err.statusCode === 403 &&
      err.reason === 'disabled'
  );

  const enabledConfig = parseServerConfig({
    NODE_ENV: 'production',
    BETA_INVITE_REQUIRED: 'false',
    BETA_SESSION_SECRET: 'secret-fake-door-key-for-tests-2026',
    FAKE_DOOR_ENABLED: 'true',
    FAKE_DOOR_TRIAL_COOLDOWN_DAYS: '7',
    FAKE_DOOR_MAX_TRIALS_PER_IP: '2',
  });
  const service = new DefaultFakeDoorService(
    store,
    enabledConfig,
    () => currentNowMs
  );

  // First visitor on IP grants 1 credit and sets HttpOnly + Secure cs_trial cookie
  const firstGrant = await service.recordIntentAndGrantTrial(
    { headers: {}, ip: '203.0.113.10' },
    {
      packageId: 'convenienza_12',
      mode: 'creativa',
      themeId: 'pirati',
      ageGroup: '3-4',
      utmSource: 'pinterest',
      utmMedium: 'social',
      utmCampaign: 'launch',
      referrerHost: 'https://www.pinterest.com/pin/123',
    }
  );
  assert.equal(firstGrant.response.trialGranted, true);
  assert.equal(firstGrant.response.alreadyClaimed, false);
  assert.equal(firstGrant.response.status, 'granted');
  assert.equal(firstGrant.response.trial?.remainingGenerations, 1);
  assert.equal(firstGrant.response.session.inviteRequired, false);
  assert.equal(firstGrant.response.session.betaInvitesEnabled, false);
  assert.equal(firstGrant.response.session.accessSource, 'fake_door_gift');
  assert.match(firstGrant.setCookieHeader, /^cs_trial=/);
  assert.match(firstGrant.setCookieHeader, /HttpOnly/);
  assert.match(firstGrant.setCookieHeader, /Secure/);

  const firstCookie = extractCookiePair(firstGrant.setCookieHeader);

  // Repeat Pay click with existing cs_trial cookie deduplicates intent
  const repeatClick = await service.recordIntentAndGrantTrial(
    { headers: { cookie: firstCookie }, ip: '203.0.113.10' },
    { packageId: 'mini_3' }
  );
  assert.equal(repeatClick.response.trialGranted, true);
  assert.equal(repeatClick.response.alreadyClaimed, true);
  assert.equal(repeatClick.setCookieHeader, '');

  // Second distinct device/cookie on the same IP within 7 days succeeds (2/2 limit)
  const secondGrant = await service.recordIntentAndGrantTrial(
    { headers: {}, ip: '203.0.113.10' },
    { packageId: 'standard_6', mode: 'fedele' }
  );
  assert.equal(secondGrant.response.trialGranted, true);
  assert.ok(secondGrant.setCookieHeader.startsWith('cs_trial='));

  // Third attempt from same IP within 7 days is blocked without granting a cookie
  const thirdBlocked = await service.recordIntentAndGrantTrial(
    { headers: {}, ip: '203.0.113.10' },
    { packageId: 'mini_3' }
  );
  assert.equal(thirdBlocked.response.trialGranted, false);
  assert.equal(thirdBlocked.response.alreadyClaimed, true);
  assert.equal(thirdBlocked.response.status, 'exhausted');
  assert.equal(thirdBlocked.setCookieHeader, '');

  // Advancing clock past 7-day rolling window permits a new trial on same IP
  currentNowMs += 7 * 24 * 60 * 60 * 1000 + 1000;
  const afterWindow = await service.recordIntentAndGrantTrial(
    { headers: {}, ip: '203.0.113.10' },
    { packageId: 'mini_3' }
  );
  assert.equal(afterWindow.response.trialGranted, true);
  assert.ok(afterWindow.setCookieHeader.startsWith('cs_trial='));

  // Atomic reserve + refund + exhaust + PDF export still permitted at 0 credits
  const afterCookie = extractCookiePair(afterWindow.setCookieHeader);
  const reqObj = { headers: { cookie: afterCookie }, ip: '203.0.113.10' };

  const res1 = await service.reserveGeneration(reqObj);
  assert.equal(res1.trialQuota.remainingGenerations, 0);

  await service.refundGeneration(res1);
  const sessionRefunded = await service.getTrialSession(reqObj);
  assert.equal(sessionRefunded?.remainingGenerations, 1);

  await service.reserveGeneration(reqObj);
  await assert.rejects(
    () => service.assertCanGenerate(reqObj),
    (err: unknown) =>
      err instanceof FakeDoorError &&
      err.statusCode === 403 &&
      err.reason === 'trial_exhausted'
  );
  await service.assertCanExportPdf(reqObj);

  // Admin summary KPIs and intent deletion
  const summary = await service.getAdminSummary();
  assert.equal(summary.kpis.totalUniqueIntents, 3);
  assert.equal(summary.kpis.totalTrialsGranted, 3);
  assert.equal(summary.kpis.totalTrialsUsed, 1);
  assert.equal(summary.kpis.packageCounts.convenienza_12, 1);
  assert.equal(summary.kpis.packageCounts.standard_6, 1);
  assert.equal(summary.kpis.packageCounts.mini_3, 1);

  const intentToRemove = summary.recentIntents[0];
  assert.ok(intentToRemove);
  await service.deleteIntent(intentToRemove.id);

  const summaryAfterDelete = await service.getAdminSummary();
  assert.equal(summaryAfterDelete.kpis.totalUniqueIntents, 2);

  await assert.rejects(
    () => service.deleteIntent('non-existent-intent'),
    (err: unknown) =>
      err instanceof FakeDoorError &&
      err.statusCode === 404 &&
      err.reason === 'not_found'
  );

  // Admin resetMetrics clears all intents and trials
  const resetResult = await service.resetMetrics();
  assert.equal(resetResult.ok, true);
  assert.equal(resetResult.deletedIntents, 2);
  assert.equal(resetResult.deletedTrials, 3);

  const summaryAfterReset = await service.getAdminSummary();
  assert.equal(summaryAfterReset.kpis.totalUniqueIntents, 0);
  assert.equal(summaryAfterReset.kpis.totalTrialsGranted, 0);
  assert.equal(summaryAfterReset.kpis.totalTrialsUsed, 0);
  assert.equal(summaryAfterReset.recentIntents.length, 0);
});

test('Fake door HTTP routes cascade auth, filter honeypots, refund on AI failure, and enforce admin permissions', async () => {
  let providerShouldFail = false;
  const config = parseServerConfig({
    NODE_ENV: 'development',
    BETA_INVITES_ENABLED: 'true',
    BETA_INVITE_REQUIRED: 'false',
    BETA_SESSION_SECRET: 'http-router-secret-signing-key-2026',
    FAKE_DOOR_ENABLED: 'true',
  });
  const betaStore = new InMemoryBetaInviteStore();
  const betaService = new DefaultBetaAccessService(betaStore, config);
  const fakeDoorStore = new InMemoryFakeDoorStore();
  const fakeDoorService = new DefaultFakeDoorService(fakeDoorStore, config);

  await betaService.createInvite(
    { label: 'BetaVIP', code: 'VIP-2026', maxGenerations: 3 },
    'admin@example.com'
  );
  const inviteRedeem = await betaService.redeemCode('VIP-2026');
  const inviteCookie = extractCookiePair(inviteRedeem.setCookieHeader);

  const authStub = {
    verifyOptionalRequest: async (req: { headers: { authorization?: string | string[] } }) => {
      const authHeader =
        typeof req.headers.authorization === 'string'
          ? req.headers.authorization
          : '';
      if (authHeader === 'Bearer admin-token') {
        return {
          authenticated: true,
          isAdmin: true,
          hasAdminClaim: true,
          uid: 'admin-1',
          email: 'admin@example.com',
        };
      }
      if (authHeader === 'Bearer user-token') {
        return {
          authenticated: true,
          isAdmin: false,
          hasAdminClaim: false,
          uid: 'user-1',
          email: 'user@example.com',
        };
      }
      return {
        authenticated: false,
        isAdmin: false,
      };
    },
  };

  const app = express();
  app.use(express.json());
  app.use(
    '/api/admin/fake-door',
    createAdminFakeDoorRouter({ fakeDoor: fakeDoorService, auth: authStub })
  );
  app.use(
    '/api/fake-door',
    createPublicFakeDoorRouter({ fakeDoor: fakeDoorService, auth: authStub })
  );
  app.use(
    '/api',
    createColoringRouter({
      auth: authStub,
      betaAccess: betaService,
      fakeDoor: fakeDoorService,
      prompts: new FilesystemPromptRepository(),
      botProtection: {
        isEnforced: () => false,
        verifyRequest: async () => ({ verified: true, provider: 'disabled' }),
      },
      mediaValidator: {
        validate: () => ({ mimeType: 'image/png', width: 800, height: 800 }),
        prepareForAi: async (buffer) => ({
          buffer,
          mimeType: 'image/png',
          width: 800,
          height: 800,
        }),
      },
      printPdf: {
        generatePdf: async () => ({
          pdfBuffer: Buffer.from('%PDF-1.4\n%fake-pdf'),
          filename: 'pagina.pdf',
          layout: '1-up',
          pageWidthPt: 595,
          pageHeightPt: 842,
        }),
        generateBookPdf: async () => ({
          pdfBuffer: Buffer.from('%PDF-1.4\n%fake-book'),
          filename: 'libro.pdf',
          pageCount: 1,
          pageWidthPt: 595,
          pageHeightPt: 842,
        }),
      },
      providers: {
        listStatuses: () => [],
        getProvider: () => ({
          id: 'gemini',
          label: 'Gemini Mock',
          isConfigured: () => true,
          getStatus: (isDefault) => ({
            id: 'gemini',
            label: 'Gemini Mock',
            configured: true,
            isDefault,
            model: 'mock-model',
            tierLabel: 'Bilanciata',
          }),
          generateColoringPage: async () => {
            if (providerShouldFail) {
              throw new ProviderExecutionError('Upstream provider failed', 502);
            }
            return {
              provider: 'gemini',
              model: 'mock-model',
              promptVersion: 'v4',
              outputFormat: 'raster',
              imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
              sceneSummary: 'Un pirata felice',
              latencyMs: 12,
              usage: {
                inputTokens: 100,
                cachedInputTokens: 0,
                textOutputTokens: 10,
                imageOutputTokens: 100,
                estimatedCostUsd: 0.03,
                projectedBook16CostUsd: 0.48,
                isFreeTier: false,
              },
            };
          },
        }),
      },
    })
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Session cascade: even with BETA_INVITE_REQUIRED=false, fakeDoor takes over public users
    const anonSessionRes = await fetch(`${baseUrl}/api/access/session`);
    const anonSession = (await anonSessionRes.json()) as AccessSessionResponse;
    assert.equal(anonSession.fakeDoorEnabled, true);
    assert.equal(anonSession.betaInvitesEnabled, true);
    assert.equal(anonSession.inviteRequired, false);
    assert.equal(anonSession.hasAccess, false);
    assert.equal(anonSession.accessSource, 'none');

    // Admin priority
    const adminSessionRes = await fetch(`${baseUrl}/api/access/session`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    const adminSession = (await adminSessionRes.json()) as AccessSessionResponse;
    assert.equal(adminSession.accessSource, 'admin');
    assert.equal(adminSession.hasAccess, true);

    // Active invite priority
    const inviteSessionRes = await fetch(`${baseUrl}/api/access/session`, {
      headers: { Cookie: inviteCookie },
    });
    const inviteSession = (await inviteSessionRes.json()) as AccessSessionResponse;
    assert.equal(inviteSession.accessSource, 'invite');
    assert.equal(inviteSession.hasAccess, true);

    // 2. Honeypot filtering on /api/fake-door/intent writes nothing
    const honeypotIntentRes = await fetch(`${baseUrl}/api/fake-door/intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageId: 'mini_3',
        website: 'https://bot-spam.example',
      }),
    });
    assert.equal(honeypotIntentRes.status, 200);
    assert.equal(honeypotIntentRes.headers.get('set-cookie'), null);
    const honeypotIntentBody =
      (await honeypotIntentRes.json()) as RecordFakeDoorIntentResponse;
    assert.equal(honeypotIntentBody.trialGranted, false);

    // 3. Real fake-door intent grants cs_trial cookie
    const intentRes = await fetch(`${baseUrl}/api/fake-door/intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageId: 'convenienza_12',
        mode: 'fedele',
        utmSource: 'instagram',
      }),
    });
    assert.equal(intentRes.status, 200);
    const setCookie = intentRes.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.startsWith('cs_trial='));
    const trialCookie = extractCookiePair(setCookie);
    const intentBody = (await intentRes.json()) as RecordFakeDoorIntentResponse;
    assert.equal(intentBody.trialGranted, true);

    const buildFormData = () => {
      const fd = new FormData();
      fd.set(
        'photo',
        new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], {
          type: 'image/png',
        }),
        'sample.png'
      );
      fd.set('mode', 'fedele');
      return fd;
    };

    // 4. Failed generation automatically refunds the fake-door trial credit
    providerShouldFail = true;
    const failedGenRes = await fetch(`${baseUrl}/api/coloring/generate`, {
      method: 'POST',
      headers: { Cookie: trialCookie },
      body: buildFormData(),
    });
    assert.equal(failedGenRes.status, 502);

    const afterFailSessionRes = await fetch(`${baseUrl}/api/access/session`, {
      headers: { Cookie: trialCookie },
    });
    const afterFailSession =
      (await afterFailSessionRes.json()) as AccessSessionResponse;
    assert.equal(afterFailSession.fakeDoorTrial?.remainingGenerations, 1);

    // 5. Successful generation consumes 1 credit and returns fakeDoorTrial quota
    providerShouldFail = false;
    const genRes = await fetch(`${baseUrl}/api/coloring/generate`, {
      method: 'POST',
      headers: { Cookie: trialCookie },
      body: buildFormData(),
    });
    assert.equal(genRes.status, 200);
    const genBody = (await genRes.json()) as ColoringGenerationResponse;
    assert.equal(genBody.fakeDoorTrial?.remainingGenerations, 0);
    assert.equal(genBody.fakeDoorTrial?.status, 'exhausted');

    // 6. Second generation with same trial cookie is blocked (403)
    const secondGenRes = await fetch(`${baseUrl}/api/coloring/generate`, {
      method: 'POST',
      headers: { Cookie: trialCookie },
      body: buildFormData(),
    });
    assert.equal(secondGenRes.status, 403);

    // 7. PDF export still works on 0 remaining trial generations
    const pdfRes = await fetch(`${baseUrl}/api/coloring/export-pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: trialCookie,
      },
      body: JSON.stringify({
        imageDataUrl: genBody.imageDataUrl,
        layout: '1-up',
      }),
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');

    // 8. Public waitlist endpoint is removed (returns 404)
    const waitlistRes = await fetch(`${baseUrl}/api/fake-door/waitlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mamma@colora.it',
        consentAccepted: true,
        selectedPackageId: 'convenienza_12',
        source: 'post_generation',
        utmSource: 'instagram',
      }),
    });
    assert.equal(waitlistRes.status, 404);

    // 9. Admin endpoints require authenticated admin
    const unauthAdminRes = await fetch(`${baseUrl}/api/admin/fake-door/summary`);
    assert.equal(unauthAdminRes.status, 401);

    const nonAdminRes = await fetch(`${baseUrl}/api/admin/fake-door/summary`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(nonAdminRes.status, 403);

    const adminSummaryRes = await fetch(`${baseUrl}/api/admin/fake-door/summary`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(adminSummaryRes.status, 200);
    const adminSummary =
      (await adminSummaryRes.json()) as AdminFakeDoorSummaryResponse;
    assert.equal(adminSummary.kpis.totalUniqueIntents, 1);
    assert.equal(adminSummary.kpis.totalTrialsUsed, 1);
    assert.equal(adminSummary.recentIntents.length, 1);

    const delIntentRes = await fetch(
      `${baseUrl}/api/admin/fake-door/intents/${adminSummary.recentIntents[0]!.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-token' },
      }
    );
    assert.equal(delIntentRes.status, 200);

    // 10. Reset metrics endpoint requires admin auth and clears all KPIs
    const unauthResetRes = await fetch(
      `${baseUrl}/api/admin/fake-door/metrics`,
      { method: 'DELETE' }
    );
    assert.equal(unauthResetRes.status, 401);

    const nonAdminResetRes = await fetch(
      `${baseUrl}/api/admin/fake-door/metrics`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer user-token' },
      }
    );
    assert.equal(nonAdminResetRes.status, 403);

    const adminResetRes = await fetch(
      `${baseUrl}/api/admin/fake-door/metrics`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-token' },
      }
    );
    assert.equal(adminResetRes.status, 200);
    const adminReset =
      (await adminResetRes.json()) as ResetFakeDoorMetricsResponse;
    assert.equal(adminReset.ok, true);
    assert.equal(adminReset.deletedTrials, 1);

    const postResetSummaryRes = await fetch(
      `${baseUrl}/api/admin/fake-door/summary`,
      { headers: { Authorization: 'Bearer admin-token' } }
    );
    const postResetSummary =
      (await postResetSummaryRes.json()) as AdminFakeDoorSummaryResponse;
    assert.equal(postResetSummary.kpis.totalUniqueIntents, 0);
    assert.equal(postResetSummary.kpis.totalTrialsGranted, 0);
    assert.equal(postResetSummary.kpis.totalTrialsUsed, 0);
    assert.equal(postResetSummary.recentIntents.length, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('When BETA_INVITES_ENABLED=false and FAKE_DOOR_ENABLED=true, invite cookies/redeem/admin routes are disabled', async () => {
  const enabledConfig = parseServerConfig({
    NODE_ENV: 'production',
    BETA_INVITES_ENABLED: 'true',
    BETA_INVITE_REQUIRED: 'false',
    BETA_SESSION_SECRET: 'disabled-flag-test-secret-signing-key-2026',
    FAKE_DOOR_ENABLED: 'true',
  });
  const betaStore = new InMemoryBetaInviteStore();
  const enabledBetaService = new DefaultBetaAccessService(betaStore, enabledConfig);
  await enabledBetaService.createInvite(
    { label: 'OldBeta', code: 'OLD-BETA', maxGenerations: 5 },
    'admin@example.com'
  );
  const inviteRedeem = await enabledBetaService.redeemCode('OLD-BETA');
  const inviteCookie = extractCookiePair(inviteRedeem.setCookieHeader);

  const disabledConfig = parseServerConfig({
    NODE_ENV: 'production',
    BETA_INVITES_ENABLED: 'false',
    BETA_INVITE_REQUIRED: 'true',
    BETA_SESSION_SECRET: 'disabled-flag-test-secret-signing-key-2026',
    FAKE_DOOR_ENABLED: 'true',
  });
  const betaService = new DefaultBetaAccessService(betaStore, disabledConfig);
  const fakeDoorService = new DefaultFakeDoorService(
    new InMemoryFakeDoorStore(),
    disabledConfig
  );

  const authStub = {
    verifyOptionalRequest: async (req: { headers: { authorization?: string | string[] } }) => {
      if (req.headers.authorization === 'Bearer admin-token') {
        return {
          authenticated: true,
          isAdmin: true,
          hasAdminClaim: true,
          uid: 'admin-1',
          email: 'admin@example.com',
        };
      }
      return { authenticated: false, isAdmin: false };
    },
  };

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createColoringRouter({
      auth: authStub,
      betaAccess: betaService,
      fakeDoor: fakeDoorService,
      prompts: new FilesystemPromptRepository(),
      botProtection: {
        isEnforced: () => false,
        verifyRequest: async () => ({ verified: true, provider: 'disabled' }),
      },
      mediaValidator: {
        validate: () => ({ mimeType: 'image/png', width: 800, height: 800 }),
        prepareForAi: async (buffer) => ({
          buffer,
          mimeType: 'image/png',
          width: 800,
          height: 800,
        }),
      },
      providers: {
        listStatuses: () => [],
        getProvider: () => {
          throw new Error('Should not be called');
        },
      },
    })
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Existing cs_invite cookie is ignored when BETA_INVITES_ENABLED=false
    const sessionRes = await fetch(`${baseUrl}/api/access/session`, {
      headers: { Cookie: inviteCookie },
    });
    assert.equal(sessionRes.status, 200);
    const session = (await sessionRes.json()) as AccessSessionResponse;
    assert.equal(session.betaInvitesEnabled, false);
    assert.equal(session.inviteRequired, false);
    assert.equal(session.accessSource, 'none');
    assert.equal(session.invite, null);
    assert.equal(session.fakeDoorEnabled, true);

    // Code redemption is disabled
    const redeemRes = await fetch(`${baseUrl}/api/access/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'OLD-BETA' }),
    });
    assert.equal(redeemRes.status, 403);

    // Admin invites CRUD is disabled even for authenticated admins
    const adminInvitesRes = await fetch(`${baseUrl}/api/admin/invites`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(adminInvitesRes.status, 403);

    const adminSessionRes = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(adminSessionRes.status, 200);
    const adminSession = (await adminSessionRes.json()) as {
      betaInvitesEnabled?: boolean;
    };
    assert.equal(adminSession.betaInvitesEnabled, false);

    // Generation with only cs_invite cookie fails (403) because invites are disabled
    const fd = new FormData();
    fd.set(
      'photo',
      new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }),
      'sample.png'
    );
    fd.set('mode', 'fedele');
    const genRes = await fetch(`${baseUrl}/api/coloring/generate`, {
      method: 'POST',
      headers: { Cookie: inviteCookie },
      body: fd,
    });
    assert.equal(genRes.status, 403);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
