import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DefaultAiProviderRegistry,
  GEMINI_SAFETY_BLOCKED_MESSAGE,
  GeminiColoringProvider,
  ProviderExecutionError,
  isGeminiSafetyBlocked,
} from '../backend/src/modules/ai-providers/index.ts';
import { FirebaseAdminTokenVerifier } from '../backend/src/modules/auth/index.ts';
import {
  BotProtectionError,
  DefaultBotProtectionVerifier,
} from '../backend/src/modules/bot-protection/index.ts';
import { parseServerConfig } from '../backend/src/modules/config/index.ts';
import { calculateGenerationCost } from '../backend/src/modules/cost-estimation/index.ts';
import { FilesystemPromptRepository } from '../backend/src/modules/prompts/index.ts';
import { PROJECTED_BOOK_PAGES } from '../shared/config/index.ts';

test('parseServerConfig validates defaults, --port CLI override, and fails fast on invalid env', () => {
  const defaults = parseServerConfig({}, []);
  assert.equal(defaults.port, 3000);
  assert.equal(defaults.defaultProvider, 'gemini');
  assert.equal(defaults.geminiModel, 'gemini-nano-banana-2.1');
  assert.deepEqual(defaults.adminEmails, []);

  const cliOverride = parseServerConfig({ PORT: '8080' }, ['node', 'server.ts', '--port', '3000']);
  assert.equal(cliOverride.port, 3000);

  assert.throws(
    () => parseServerConfig({ PORT: 'not-a-number' }, []),
    /Invalid server environment configuration/
  );

  assert.throws(
    () => parseServerConfig({ AI_PROVIDER: 'invalid-provider' }),
    /Invalid server environment configuration/
  );

  assert.throws(
    () => parseServerConfig({ BOT_PROTECTION_REQUIRED: 'true' }),
    /BOT_PROTECTION_REQUIRED=true requires/
  );

  assert.throws(
    () => parseServerConfig({ ADMIN_EMAILS: 'not-an-email' }),
    /ADMIN_EMAILS contains invalid email/
  );

  assert.throws(
    () =>
      parseServerConfig({
        NODE_ENV: 'production',
        BETA_INVITE_REQUIRED: 'true',
      }),
    /BETA_INVITE_REQUIRED=true in production requires BETA_SESSION_SECRET/
  );

  assert.throws(
    () =>
      parseServerConfig({
        NODE_ENV: 'production',
        BETA_INVITES_ENABLED: 'true',
      }),
    /BETA_INVITES_ENABLED=true in production requires BETA_SESSION_SECRET/
  );

  const betaDisabledOverride = parseServerConfig({
    NODE_ENV: 'production',
    BETA_INVITES_ENABLED: 'false',
    BETA_INVITE_REQUIRED: 'true',
  });
  assert.equal(betaDisabledOverride.betaInvitesEnabled, false);
  assert.equal(betaDisabledOverride.betaInviteRequired, false);

  const betaProd = parseServerConfig({
    NODE_ENV: 'production',
    BETA_INVITE_REQUIRED: 'true',
    BETA_SESSION_SECRET: 'secret-at-least-16-chars-long',
  });
  assert.equal(betaProd.betaInvitesEnabled, true);
  assert.equal(betaProd.betaInviteRequired, true);
  assert.equal(betaProd.betaSessionSecret, 'secret-at-least-16-chars-long');
  assert.equal(betaProd.maxDailyGenerations, 50);
  assert.equal(betaProd.dailyQuotaStoreMode, 'firestore');

  const devQuotaDefaults = parseServerConfig({ NODE_ENV: 'development' });
  assert.equal(devQuotaDefaults.maxDailyGenerations, 50);
  assert.equal(devQuotaDefaults.dailyQuotaStoreMode, 'memory');

  const disabledDailyCap = parseServerConfig({
    MAX_DAILY_GENERATIONS: '0',
    DAILY_QUOTA_STORE: 'firestore',
  });
  assert.equal(disabledDailyCap.maxDailyGenerations, 0);
  assert.equal(disabledDailyCap.dailyQuotaStoreMode, 'firestore');

  const customDailyCap = parseServerConfig({ MAX_DAILY_GENERATIONS: '25' });
  assert.equal(customDailyCap.maxDailyGenerations, 25);

  assert.throws(
    () => parseServerConfig({ MAX_DAILY_GENERATIONS: '-1' }),
    /Invalid server environment configuration/
  );

  assert.throws(
    () => parseServerConfig({ MAX_DAILY_GENERATIONS: '25.5' }),
    /Invalid server environment configuration/
  );
});

test('FirebaseAdminTokenVerifier enforces email_verified and custom claim / allowlist', async () => {
  const config = parseServerConfig({
    ADMIN_EMAILS: 'ops@example.com',
  });
  const verifier = new FirebaseAdminTokenVerifier(config);

  const anonymous = await verifier.verifyOptionalRequest({ headers: {} });
  assert.deepEqual(anonymous, {
    authenticated: false,
    isAdmin: false,
    hasAdminClaim: false,
  });

  const claimAdmin = verifier.evaluateDecodedToken({
    uid: 'u1',
    email: 'owner@example.com',
    email_verified: true,
    admin: true,
  });
  assert.equal(claimAdmin.authenticated, true);
  assert.equal(claimAdmin.isAdmin, true);
  assert.equal(claimAdmin.hasAdminClaim, true);

  const unverifiedClaim = verifier.evaluateDecodedToken({
    uid: 'u2',
    email: 'owner@example.com',
    email_verified: false,
    admin: true,
  });
  assert.equal(unverifiedClaim.isAdmin, false);
  assert.equal(unverifiedClaim.hasAdminClaim, false);

  const allowlistAdmin = verifier.evaluateDecodedToken({
    uid: 'u3',
    email: 'OPS@example.com',
    email_verified: true,
  });
  assert.equal(allowlistAdmin.isAdmin, true);
  assert.equal(allowlistAdmin.hasAdminClaim, false);

  const regularUser = verifier.evaluateDecodedToken({
    uid: 'u4',
    email: 'visitor@example.com',
    email_verified: true,
  });
  assert.equal(regularUser.authenticated, true);
  assert.equal(regularUser.isAdmin, false);
  assert.equal(regularUser.hasAdminClaim, false);
});

test('DefaultAiProviderRegistry selects default, override, and fallback provider', () => {
  const config = parseServerConfig({
    AI_PROVIDER: 'gemini',
    GEMINI_API_KEY: 'test-gemini-key',
    OPENAI_API_KEY: '',
  });
  const prompts = new FilesystemPromptRepository();
  const registry = new DefaultAiProviderRegistry({
    config,
    promptRepository: prompts,
  });

  assert.equal(registry.getProvider().id, 'gemini');
  assert.equal(registry.getProvider('openai').id, 'openai');
  assert.equal(registry.getProvider('unknown-vendor').id, 'gemini');

  const statuses = registry.listStatuses();
  const geminiStatus = statuses.find((s) => s.id === 'gemini');
  const openaiStatus = statuses.find((s) => s.id === 'openai');
  assert.equal(geminiStatus?.isDefault, true);
  assert.equal(geminiStatus?.configured, true);
  assert.equal(geminiStatus?.model, 'gemini-nano-banana-2.1');
  assert.equal(openaiStatus?.isDefault, false);
  assert.equal(openaiStatus?.configured, false);
});

test('calculateGenerationCost calculates known rates and warns on unknown models', () => {
  const warnings: string[] = [];
  const unknown = calculateGenerationCost(
    {
      model: 'future-unmapped-model',
      inputTokens: 1000,
      cachedInputTokens: 0,
      textOutputTokens: 200,
      imageOutputTokens: 0,
    },
    (msg) => warnings.push(msg)
  );
  assert.equal(unknown.estimatedCostUsd, 0);
  assert.equal(unknown.isFreeTier, true);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Unknown model "future-unmapped-model"/);

  const paid = calculateGenerationCost(
    {
      model: 'gemini-nano-banana-2.1',
      inputTokens: 1_000_000,
      cachedInputTokens: 0,
      textOutputTokens: 0,
      imageOutputTokens: 1_000_000,
    },
    (msg) => warnings.push(msg)
  );
  assert.equal(paid.isFreeTier, false);
  assert.equal(paid.estimatedCostUsd, 31.5);
  assert.equal(
    paid.projectedBook16CostUsd,
    Number((31.5 * PROJECTED_BOOK_PAGES).toFixed(4))
  );
});

test('DefaultBotProtectionVerifier ignores placeholder Turnstile "none" and enforces real secrets', async () => {
  const placeholderConfig = parseServerConfig({
    NODE_ENV: 'production',
    TURNSTILE_SECRET_KEY: 'none',
    BOT_PROTECTION_REQUIRED: 'false',
  });
  assert.equal(placeholderConfig.turnstileSecretKey, '');
  assert.equal(placeholderConfig.botProtectionRequired, false);

  const disabledVerifier = new DefaultBotProtectionVerifier(placeholderConfig);
  assert.equal(disabledVerifier.isEnforced(), false);
  const bypassResult = await disabledVerifier.verifyRequest({
    headers: {},
    isAdmin: false,
  });
  assert.deepEqual(bypassResult, { verified: true, provider: 'disabled' });

  const enforcedConfig = parseServerConfig({
    NODE_ENV: 'production',
    TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
  });
  assert.equal(enforcedConfig.botProtectionRequired, true);
  const enforcedVerifier = new DefaultBotProtectionVerifier(enforcedConfig);
  assert.equal(enforcedVerifier.isEnforced(), true);

  await assert.rejects(
    () => enforcedVerifier.verifyRequest({ headers: {}, isAdmin: false }),
    (err: unknown) => err instanceof BotProtectionError && err.statusCode === 403
  );
});

test('GeminiColoringProvider maps safety/policy blocks to HTTP 422 Italian message reassuring no credit consumed', async () => {
  assert.equal(isGeminiSafetyBlocked('STOP', 'NONE'), false);
  assert.equal(isGeminiSafetyBlocked('UNKNOWN', 'BLOCKED_REASON_UNSPECIFIED'), false);
  assert.equal(isGeminiSafetyBlocked('OTHER', 'NONE'), false);
  assert.equal(isGeminiSafetyBlocked('UNKNOWN', 'SAFETY'), true);
  assert.equal(isGeminiSafetyBlocked('IMAGE_SAFETY', 'NONE'), true);
  assert.equal(isGeminiSafetyBlocked('PROHIBITED_CONTENT', 'NONE'), true);
  assert.equal(isGeminiSafetyBlocked('MODEL_ARMOR', 'NONE'), true);
  assert.equal(isGeminiSafetyBlocked('JAILBREAK', 'NONE'), true);

  const prompts = new FilesystemPromptRepository();
  const rasterConfig = parseServerConfig({
    GEMINI_API_KEY: 'fake-key-for-test',
    GEMINI_MODEL: 'gemini-nano-banana-2.1',
  });
  const rasterProvider = new GeminiColoringProvider({
    config: rasterConfig,
    promptRepository: prompts,
    createClient: () =>
      ({
        models: {
          generateContent: async () => ({
            promptFeedback: { blockReason: 'SAFETY' },
            candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
            usageMetadata: {},
            text: '',
          }),
        },
      }) as never,
  });

  await assert.rejects(
    () =>
      rasterProvider.generateColoringPage({
        imageBuffer: Buffer.from([1, 2, 3]),
        mimeType: 'image/jpeg',
        mode: 'fedele',
      }),
    (err: unknown) =>
      err instanceof ProviderExecutionError &&
      err.statusCode === 422 &&
      err.message === GEMINI_SAFETY_BLOCKED_MESSAGE &&
      /nessun credito è stato consumato/i.test(err.message)
  );

  const svgConfig = parseServerConfig({
    GEMINI_API_KEY: 'fake-key-for-test',
    GEMINI_MODEL: 'gemini-2.5-flash',
  });
  const svgProvider = new GeminiColoringProvider({
    config: svgConfig,
    promptRepository: prompts,
    createClient: () =>
      ({
        models: {
          generateContent: async () => ({
            promptFeedback: { blockReason: 'NONE' },
            candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [] } }],
            usageMetadata: {},
            text: '',
          }),
        },
      }) as never,
  });

  await assert.rejects(
    () =>
      svgProvider.generateColoringPage({
        imageBuffer: Buffer.from([1, 2, 3]),
        mimeType: 'image/jpeg',
        mode: 'fedele',
      }),
    (err: unknown) =>
      err instanceof ProviderExecutionError &&
      err.statusCode === 422 &&
      /nessun credito è stato consumato/i.test(err.message)
  );

  for (const finishReason of ['MODEL_ARMOR', 'JAILBREAK'] as const) {
    const rasterFinishProvider = new GeminiColoringProvider({
      config: rasterConfig,
      promptRepository: prompts,
      createClient: () =>
        ({
          models: {
            generateContent: async () => ({
              promptFeedback: { blockReason: 'NONE' },
              candidates: [{ finishReason, content: { parts: [] } }],
              usageMetadata: {},
              text: '',
            }),
          },
        }) as never,
    });

    await assert.rejects(
      () =>
        rasterFinishProvider.generateColoringPage({
          imageBuffer: Buffer.from([1, 2, 3]),
          mimeType: 'image/jpeg',
          mode: 'fedele',
        }),
      (err: unknown) =>
        err instanceof ProviderExecutionError &&
        err.statusCode === 422 &&
        err.message === GEMINI_SAFETY_BLOCKED_MESSAGE
    );

    const svgFinishProvider = new GeminiColoringProvider({
      config: svgConfig,
      promptRepository: prompts,
      createClient: () =>
        ({
          models: {
            generateContent: async () => ({
              promptFeedback: { blockReason: 'NONE' },
              candidates: [{ finishReason, content: { parts: [] } }],
              usageMetadata: {},
              text: '',
            }),
          },
        }) as never,
    });

    await assert.rejects(
      () =>
        svgFinishProvider.generateColoringPage({
          imageBuffer: Buffer.from([1, 2, 3]),
          mimeType: 'image/jpeg',
          mode: 'fedele',
        }),
      (err: unknown) =>
        err instanceof ProviderExecutionError &&
        err.statusCode === 422 &&
        err.message === GEMINI_SAFETY_BLOCKED_MESSAGE
    );
  }

  // Truncated non-empty JSON in SVG mode when stopped for SAFETY must still return 422
  const svgPartialJsonProvider = new GeminiColoringProvider({
    config: svgConfig,
    promptRepository: prompts,
    createClient: () =>
      ({
        models: {
          generateContent: async () => ({
            promptFeedback: { blockReason: 'NONE' },
            candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
            usageMetadata: {},
            text: '{"sceneSummary":"parziale',
          }),
        },
      }) as never,
  });

  await assert.rejects(
    () =>
      svgPartialJsonProvider.generateColoringPage({
        imageBuffer: Buffer.from([1, 2, 3]),
        mimeType: 'image/jpeg',
        mode: 'fedele',
      }),
    (err: unknown) =>
      err instanceof ProviderExecutionError &&
      err.statusCode === 422 &&
      err.message === GEMINI_SAFETY_BLOCKED_MESSAGE
  );

  // Valid JSON with truncated/missing </svg> tags when stopped for SAFETY must also return 422
  const svgPartialMarkupProvider = new GeminiColoringProvider({
    config: svgConfig,
    promptRepository: prompts,
    createClient: () =>
      ({
        models: {
          generateContent: async () => ({
            promptFeedback: { blockReason: 'NONE' },
            candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
            usageMetadata: {},
            text: JSON.stringify({
              sceneSummary: 'parziale',
              svgMarkup: '<svg><rect width="10"',
            }),
          }),
        },
      }) as never,
  });

  await assert.rejects(
    () =>
      svgPartialMarkupProvider.generateColoringPage({
        imageBuffer: Buffer.from([1, 2, 3]),
        mimeType: 'image/jpeg',
        mode: 'fedele',
      }),
    (err: unknown) =>
      err instanceof ProviderExecutionError &&
      err.statusCode === 422 &&
      err.message === GEMINI_SAFETY_BLOCKED_MESSAGE
  );
});
