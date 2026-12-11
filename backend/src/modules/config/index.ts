import { resolveCanonicalWwwRedirectUrl } from './canonicalRedirect.ts';
import {
  parseServerConfig,
  type DailyQuotaStoreMode,
  type EmailProviderId,
  type FakeDoorStoreMode,
  type FeedbackStoreMode,
  type PromptEvalStoreMode,
  type ServerConfig,
  type SocialPostsStoreMode,
  type SupportedProviderId,
} from './envConfig.ts';

export {
  parseServerConfig,
  resolveCanonicalWwwRedirectUrl,
  type DailyQuotaStoreMode,
  type EmailProviderId,
  type FakeDoorStoreMode,
  type FeedbackStoreMode,
  type PromptEvalStoreMode,
  type ServerConfig,
  type SocialPostsStoreMode,
  type SupportedProviderId,
};

export const serverConfig: ServerConfig = parseServerConfig();

export function getServerConfig(): ServerConfig {
  return serverConfig;
}
