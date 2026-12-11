import { z } from 'zod';
import {
  FAKE_DOOR_DEFAULT_COOLDOWN_DAYS,
  FAKE_DOOR_DEFAULT_MAX_TRIALS_PER_IP,
  SUPPORTED_PROVIDER_IDS,
  type ProviderId,
} from '../../../../shared/config/index.ts';

export type SupportedProviderId = ProviderId;

export type EmailProviderId = 'none' | 'resend' | 'brevo';
export type PromptEvalStoreMode = 'firestore' | 'memory';
export type DailyQuotaStoreMode = 'firestore' | 'memory';
export type FeedbackStoreMode = 'firestore' | 'memory';
export type SocialPostsStoreMode = 'firestore' | 'memory';
export type FakeDoorStoreMode = 'firestore' | 'memory';

export interface ServerConfig {
  port: number;
  isDevelopment: boolean;
  defaultProvider: SupportedProviderId;
  promptVersion: string;
  adminEmails: string[];
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
  turnstileSecretKey: string;
  appCheckEnabled: boolean;
  botProtectionRequired: boolean;
  betaInvitesEnabled: boolean;
  betaInviteRequired: boolean;
  betaSessionSecret: string;
  maxDailyGenerations: number;
  dailyQuotaStoreMode: DailyQuotaStoreMode;
  feedbackStoreMode: FeedbackStoreMode;
  socialPostsStoreMode: SocialPostsStoreMode;
  fakeDoorEnabled: boolean;
  fakeDoorStoreMode: FakeDoorStoreMode;
  fakeDoorTrialCooldownDays: number;
  fakeDoorMaxTrialsPerIp: number;
  emailProvider: EmailProviderId;
  resendApiKey: string;
  brevoApiKey: string;
  emailFrom: string;
  appBaseUrl: string;
  promptEvalCronSecret: string;
  promptEvalStoreMode: PromptEvalStoreMode;
}

const rawEnvSchema = z.object({
  PORT: z.preprocess(
    (val) => (val === undefined || String(val).trim() === '' ? '3000' : val),
    z.coerce
      .number({ error: 'PORT deve essere un numero intero valido.' })
      .int()
      .min(1)
      .max(65535)
  ),
  NODE_ENV: z.string().optional(),
  AI_PROVIDER: z.preprocess(
    (val) => {
      const trimmed = typeof val === 'string' ? val.trim() : '';
      return trimmed === '' ? 'gemini' : trimmed;
    },
    z.enum(SUPPORTED_PROVIDER_IDS)
  ),
  PROMPT_VERSION: z.string().optional().default(''),
  ADMIN_EMAILS: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default(''),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().optional().default(''),
  TURNSTILE_SECRET_KEY: z.string().optional().default(''),
  APP_CHECK_ENABLED: z
    .enum(['true', 'false', ''])
    .optional()
    .default('false'),
  BOT_PROTECTION_REQUIRED: z.enum(['true', 'false', '']).optional().default(''),
  BETA_INVITES_ENABLED: z.enum(['true', 'false', '']).optional().default(''),
  BETA_INVITE_REQUIRED: z
    .enum(['true', 'false', ''])
    .optional()
    .default('false'),
  BETA_SESSION_SECRET: z.string().optional().default(''),
  MAX_DAILY_GENERATIONS: z.preprocess(
    (val) => (val === undefined || String(val).trim() === '' ? '50' : val),
    z.coerce
      .number({ error: 'MAX_DAILY_GENERATIONS deve essere un numero intero valido.' })
      .int()
      .min(0)
      .max(100000)
  ),
  DAILY_QUOTA_STORE: z
    .enum(['firestore', 'memory', ''])
    .optional()
    .default(''),
  FEEDBACK_STORE: z
    .enum(['firestore', 'memory', ''])
    .optional()
    .default(''),
  SOCIAL_POSTS_STORE: z
    .enum(['firestore', 'memory', ''])
    .optional()
    .default(''),
  FAKE_DOOR_ENABLED: z
    .enum(['true', 'false', ''])
    .optional()
    .default('false'),
  FAKE_DOOR_STORE: z
    .enum(['firestore', 'memory', ''])
    .optional()
    .default(''),
  FAKE_DOOR_TRIAL_COOLDOWN_DAYS: z.preprocess(
    (val) =>
      val === undefined || String(val).trim() === ''
        ? String(FAKE_DOOR_DEFAULT_COOLDOWN_DAYS)
        : val,
    z.coerce
      .number({
        error: 'FAKE_DOOR_TRIAL_COOLDOWN_DAYS deve essere un numero intero valido.',
      })
      .int()
      .min(1)
      .max(365)
  ),
  FAKE_DOOR_MAX_TRIALS_PER_IP: z.preprocess(
    (val) =>
      val === undefined || String(val).trim() === ''
        ? String(FAKE_DOOR_DEFAULT_MAX_TRIALS_PER_IP)
        : val,
    z.coerce
      .number({
        error: 'FAKE_DOOR_MAX_TRIALS_PER_IP deve essere un numero intero valido.',
      })
      .int()
      .min(1)
      .max(20)
  ),
  EMAIL_PROVIDER: z
    .enum(['none', 'resend', 'brevo', ''])
    .optional()
    .default(''),
  RESEND_API_KEY: z.string().optional().default(''),
  BREVO_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default(''),
  APP_BASE_URL: z.string().optional().default(''),
  PROMPT_EVAL_CRON_SECRET: z.string().optional().default(''),
  PROMPT_EVAL_STORE: z
    .enum(['firestore', 'memory', ''])
    .optional()
    .default(''),
});

const emailSchema = z.string().email();

function parseAdminEmails(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const emails = trimmed
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  for (const email of emails) {
    const check = emailSchema.safeParse(email);
    if (!check.success) {
      throw new Error(
        `Invalid server environment configuration: ADMIN_EMAILS contains invalid email "${email}".`
      );
    }
  }

  return emails;
}

function readCliPort(argv: readonly string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg.startsWith('--port=')) {
      return arg.slice('--port='.length);
    }
  }
  return undefined;
}

export function parseServerConfig(
  env: Record<string, string | undefined> = process.env,
  argv: readonly string[] = process.argv
): ServerConfig {
  const cliPort = readCliPort(argv);
  const effectiveEnv =
    cliPort !== undefined ? { ...env, PORT: cliPort } : env;

  const parsed = rawEnvSchema.safeParse(effectiveEnv);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const rawTurnstileSecret = data.TURNSTILE_SECRET_KEY.trim();
  const turnstileSecretKey =
    rawTurnstileSecret.toLowerCase() === 'none' ? '' : rawTurnstileSecret;
  const appCheckEnabled = data.APP_CHECK_ENABLED === 'true';
  const botProtectionRequired =
    data.BOT_PROTECTION_REQUIRED === 'true'
      ? true
      : data.BOT_PROTECTION_REQUIRED === 'false'
        ? false
        : Boolean(turnstileSecretKey || appCheckEnabled);

  if (botProtectionRequired && !turnstileSecretKey && !appCheckEnabled) {
    throw new Error(
      'Invalid server environment configuration: BOT_PROTECTION_REQUIRED=true requires TURNSTILE_SECRET_KEY or APP_CHECK_ENABLED=true.'
    );
  }

  const isDevelopment = data.NODE_ENV === 'development';
  const betaInvitesEnabled =
    data.BETA_INVITES_ENABLED === 'true'
      ? true
      : data.BETA_INVITES_ENABLED === 'false'
        ? false
        : data.BETA_INVITE_REQUIRED === 'true';
  const betaInviteRequired =
    betaInvitesEnabled && data.BETA_INVITE_REQUIRED === 'true';
  const fakeDoorEnabled = data.FAKE_DOOR_ENABLED === 'true';
  let betaSessionSecret = data.BETA_SESSION_SECRET.trim();

  if (betaInviteRequired && !isDevelopment && betaSessionSecret.length < 16) {
    throw new Error(
      'Invalid server environment configuration: BETA_INVITE_REQUIRED=true in production requires BETA_SESSION_SECRET (>= 16 chars).'
    );
  }

  if (betaInvitesEnabled && !isDevelopment && betaSessionSecret.length < 16) {
    throw new Error(
      'Invalid server environment configuration: BETA_INVITES_ENABLED=true in production requires BETA_SESSION_SECRET (>= 16 chars).'
    );
  }

  if (fakeDoorEnabled && !isDevelopment && betaSessionSecret.length < 16) {
    throw new Error(
      'Invalid server environment configuration: FAKE_DOOR_ENABLED=true in production requires BETA_SESSION_SECRET (>= 16 chars).'
    );
  }

  if (
    (betaInvitesEnabled || betaInviteRequired || fakeDoorEnabled) &&
    isDevelopment &&
    !betaSessionSecret
  ) {
    betaSessionSecret = 'dev-only-beta-session-secret-change-me';
  }

  const resendApiKey = data.RESEND_API_KEY.trim();
  const brevoApiKey = data.BREVO_API_KEY.trim();
  const emailProvider: EmailProviderId =
    data.EMAIL_PROVIDER === 'resend' ||
    data.EMAIL_PROVIDER === 'brevo' ||
    data.EMAIL_PROVIDER === 'none'
      ? data.EMAIL_PROVIDER
      : resendApiKey
        ? 'resend'
        : brevoApiKey
          ? 'brevo'
          : 'none';
  const promptEvalStoreMode: PromptEvalStoreMode =
    data.PROMPT_EVAL_STORE === 'memory' ? 'memory' : 'firestore';
  const dailyQuotaStoreMode: DailyQuotaStoreMode =
    data.DAILY_QUOTA_STORE === 'firestore'
      ? 'firestore'
      : data.DAILY_QUOTA_STORE === 'memory'
        ? 'memory'
        : isDevelopment
          ? 'memory'
          : 'firestore';
  const feedbackStoreMode: FeedbackStoreMode =
    data.FEEDBACK_STORE === 'firestore'
      ? 'firestore'
      : data.FEEDBACK_STORE === 'memory'
        ? 'memory'
        : isDevelopment
          ? 'memory'
          : 'firestore';
  const socialPostsStoreMode: SocialPostsStoreMode =
    data.SOCIAL_POSTS_STORE === 'firestore'
      ? 'firestore'
      : data.SOCIAL_POSTS_STORE === 'memory'
        ? 'memory'
        : isDevelopment
          ? 'memory'
          : 'firestore';
  const fakeDoorStoreMode: FakeDoorStoreMode =
    data.FAKE_DOOR_STORE === 'firestore'
      ? 'firestore'
      : data.FAKE_DOOR_STORE === 'memory'
        ? 'memory'
        : isDevelopment
          ? 'memory'
          : 'firestore';

  return {
    port: data.PORT,
    isDevelopment,
    defaultProvider: data.AI_PROVIDER,
    promptVersion: data.PROMPT_VERSION.trim(),
    adminEmails: parseAdminEmails(data.ADMIN_EMAILS),
    geminiApiKey: data.GEMINI_API_KEY.trim(),
    geminiModel: data.GEMINI_MODEL.trim() || 'gemini-nano-banana-2.1',
    openaiApiKey: data.OPENAI_API_KEY.trim(),
    openaiModel: data.OPENAI_MODEL.trim() || 'gpt-image-1',
    turnstileSecretKey,
    appCheckEnabled,
    botProtectionRequired,
    betaInvitesEnabled,
    betaInviteRequired,
    betaSessionSecret,
    maxDailyGenerations: data.MAX_DAILY_GENERATIONS,
    dailyQuotaStoreMode,
    feedbackStoreMode,
    socialPostsStoreMode,
    fakeDoorEnabled,
    fakeDoorStoreMode,
    fakeDoorTrialCooldownDays: data.FAKE_DOOR_TRIAL_COOLDOWN_DAYS,
    fakeDoorMaxTrialsPerIp: data.FAKE_DOOR_MAX_TRIALS_PER_IP,
    emailProvider,
    resendApiKey,
    brevoApiKey,
    emailFrom: data.EMAIL_FROM.trim(),
    appBaseUrl: data.APP_BASE_URL.trim(),
    promptEvalCronSecret: data.PROMPT_EVAL_CRON_SECRET.trim(),
    promptEvalStoreMode,
  };
}
