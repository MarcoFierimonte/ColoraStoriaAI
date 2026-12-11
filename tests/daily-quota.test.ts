import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import sharp from 'sharp';
import {
  ProviderExecutionError,
  type AiProviderRegistry,
  type ColoringGenerationInput,
  type ColoringGenerationOutput,
  type ColoringProvider,
} from '../backend/src/modules/ai-providers/index.ts';
import type { AuthTokenVerifier } from '../backend/src/modules/auth/index.ts';
import type { BetaAccessService } from '../backend/src/modules/beta-access/index.ts';
import type { BotProtectionVerifier } from '../backend/src/modules/bot-protection/index.ts';
import { parseServerConfig } from '../backend/src/modules/config/index.ts';
import {
  DAILY_QUOTA_EXCEEDED_MESSAGE,
  DailyQuotaError,
  DefaultDailyQuotaService,
  InMemoryDailyQuotaStore,
  formatRomeDateKey,
} from '../backend/src/modules/daily-quota/index.ts';
import { BufferImageValidator } from '../backend/src/modules/media-validation/index.ts';
import { FilesystemPromptRepository } from '../backend/src/modules/prompts/index.ts';
import { createColoringRouter } from '../backend/src/routes/coloringRoutes.ts';

test('DefaultDailyQuotaService enforces daily cap, refunds failures, resets at Europe/Rome midnight, and supports 0 = disabled', async () => {
  // 2026-12-03 23:55:00 CET (+01:00) == 2026-12-03T22:55:00Z
  let currentNowMs = Date.parse('2026-12-03T22:55:00Z');
  assert.equal(formatRomeDateKey(currentNowMs), '2026-12-03');

  const store = new InMemoryDailyQuotaStore();
  const service = new DefaultDailyQuotaService(
    store,
    { maxDailyGenerations: 2 },
    () => currentNowMs
  );

  assert.equal(service.getMaxDailyGenerations(), 2);

  await service.assertCanGenerate();
  const first = await service.reserveGeneration();
  assert.equal(first?.dateKey, '2026-12-03');
  assert.equal(first?.usedGenerations, 1);
  assert.equal(first?.maxGenerations, 2);

  // Simulate upstream AI failure -> refund must restore the daily slot
  await service.refundGeneration(first);
  const afterRefund = await store.getByDateKey('2026-12-03');
  assert.equal(afterRefund?.usedGenerations, 0);

  // Consume all 2 daily slots
  await service.reserveGeneration();
  const second = await service.reserveGeneration();
  assert.equal(second?.usedGenerations, 2);

  await assert.rejects(
    () => service.assertCanGenerate(),
    (err: unknown) =>
      err instanceof DailyQuotaError &&
      err.statusCode === 429 &&
      err.message === DAILY_QUOTA_EXCEEDED_MESSAGE
  );

  await assert.rejects(
    () => service.reserveGeneration(),
    (err: unknown) => err instanceof DailyQuotaError && err.statusCode === 429
  );

  // Advance clock by 10 minutes -> crosses Europe/Rome midnight into 2026-12-04
  currentNowMs += 10 * 60 * 1000;
  assert.equal(formatRomeDateKey(currentNowMs), '2026-12-04');
  await service.assertCanGenerate();
  const nextDay = await service.reserveGeneration();
  assert.equal(nextDay?.dateKey, '2026-12-04');
  assert.equal(nextDay?.usedGenerations, 1);

  // maxDailyGenerations = 0 disables the cap cleanly
  const disabledService = new DefaultDailyQuotaService(
    store,
    { maxDailyGenerations: 0 },
    () => currentNowMs
  );
  await disabledService.assertCanGenerate();
  assert.equal(await disabledService.reserveGeneration(), null);
});

test('POST /api/coloring/generate enforces global daily cap pre-upload (HTTP 429) and refunds on provider failure', async () => {
  const samplePng = await sharp({
    create: {
      width: 400,
      height: 400,
      channels: 3,
      background: { r: 240, g: 200, b: 150 },
    },
  })
    .png()
    .toBuffer();

  let shouldFail = true;
  let providerCalls = 0;

  const stubProvider: ColoringProvider = {
    id: 'gemini',
    label: 'Stub Gemini',
    isConfigured: () => true,
    getStatus: (isDefault) => ({
      id: 'gemini',
      label: 'Stub Gemini',
      model: 'gemini-nano-banana-2.1',
      configured: true,
      isDefault,
      tierLabel: 'Test',
    }),
    async generateColoringPage(
      _input: ColoringGenerationInput
    ): Promise<ColoringGenerationOutput> {
      providerCalls += 1;
      if (shouldFail) {
        throw new ProviderExecutionError(
          'Errore temporaneo del provider.',
          502,
          'upstream failure'
        );
      }
      return {
        provider: 'gemini',
        model: 'gemini-nano-banana-2.1',
        promptVersion: 'v4',
        outputFormat: 'raster',
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        sceneSummary: 'Fedele',
        latencyMs: 10,
        usage: {
          inputTokens: 10,
          cachedInputTokens: 0,
          textOutputTokens: 0,
          imageOutputTokens: 100,
          estimatedCostUsd: 0,
          projectedBook16CostUsd: 0,
          isFreeTier: true,
        },
      };
    },
  };

  const providers: AiProviderRegistry = {
    getProvider: () => stubProvider,
    listStatuses: () => [stubProvider.getStatus(true)],
  };
  const auth: AuthTokenVerifier = {
    verifyOptionalRequest: async () => ({
      authenticated: false,
      isAdmin: false,
      hasAdminClaim: false,
    }),
  };
  const botProtection: BotProtectionVerifier = {
    isEnforced: () => false,
    verifyRequest: async () => ({ verified: true, provider: 'disabled' }),
  };
  const betaAccess: BetaAccessService = {
    isInvitesEnabled: () => false,
    isInviteRequired: () => false,
    getSession: async () => ({
      inviteRequired: false,
      hasAccess: true,
      accessSource: 'open',
      invite: null,
    }),
    redeemCode: async () => {
      throw new Error('Unused in test');
    },
    buildClearCookieHeader: () => '',
    assertCanGenerate: async () => {},
    assertCanExportPdf: async () => {},
    reserveGeneration: async () => null,
    refundGeneration: async () => {},
    listInvites: async () => [],
    createInvite: async () => {
      throw new Error('Unused in test');
    },
    updateInvite: async () => {
      throw new Error('Unused in test');
    },
    deleteInvite: async () => {},
  };

  const dailyQuota = new DefaultDailyQuotaService(
    new InMemoryDailyQuotaStore(),
    { maxDailyGenerations: 1 },
    () => Date.parse('2026-12-03T12:00:00Z')
  );

  const app = express();
  app.use(
    '/api',
    createColoringRouter({
      providers,
      auth,
      prompts: new FilesystemPromptRepository(parseServerConfig({}, [])),
      botProtection,
      mediaValidator: new BufferImageValidator(),
      betaAccess,
      dailyQuota,
    })
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const postSample = async (url: string) => {
    const form = new FormData();
    form.append(
      'photo',
      new Blob([new Uint8Array(samplePng)], { type: 'image/png' }),
      'photo.png'
    );
    form.append('mode', 'fedele');
    return fetch(url, { method: 'POST', body: form });
  };

  try {
    const port = (server.address() as AddressInfo).port;
    const endpoint = `http://127.0.0.1:${port}/api/coloring/generate`;

    // 1. Provider fails -> 502 and daily quota is refunded
    const failedRes = await postSample(endpoint);
    assert.equal(failedRes.status, 502);
    assert.equal(providerCalls, 1);

    // 2. Retry succeeds (refund restored the single daily slot) -> 200
    shouldFail = false;
    const okRes = await postSample(endpoint);
    assert.equal(okRes.status, 200);
    assert.equal(providerCalls, 2);

    // 3. Subsequent request is rejected pre-upload with 429 without invoking AI provider
    const cappedRes = await postSample(endpoint);
    assert.equal(cappedRes.status, 429);
    const cappedBody = (await cappedRes.json()) as { error?: string };
    assert.equal(cappedBody.error, DAILY_QUOTA_EXCEEDED_MESSAGE);
    assert.equal(providerCalls, 2);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
