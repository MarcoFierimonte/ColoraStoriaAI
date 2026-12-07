import { FetchSocialPostsClient } from './implementations/fetchSocialPostsClient';
import type { SocialPostsApiClient } from './socialPosts.interface';

export {
  SocialPostsApiError,
  type AdminSocialPostDetailResponse,
  type AdminSocialPostsListResponse,
  type AdminSocialSourcesResponse,
  type CreateSocialPostClientInput,
  type CreateSocialPostRequest,
  type GenerateSocialCopyResponse,
  type RegenerateSocialCopyRequest,
  type SocialCopySource,
  type SocialPostChannel,
  type SocialPostDetailDto,
  type SocialPostKind,
  type SocialPostSourceItem,
  type SocialPostSourceKind,
  type SocialPostStatus,
  type SocialPostSummaryDto,
  type SocialPostsApiClient,
  type UpdateSocialPostRequest,
} from './socialPosts.interface';
export { FetchSocialPostsClient } from './implementations/fetchSocialPostsClient';

export const socialPostsApiClient: SocialPostsApiClient =
  new FetchSocialPostsClient('/api');
