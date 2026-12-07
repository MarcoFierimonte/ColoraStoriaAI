import type {
  AdminSocialPostDetailResponse,
  AdminSocialPostsListResponse,
  AdminSocialSourcesResponse,
  CreateSocialPostRequest,
  GenerateSocialCopyResponse,
  RegenerateSocialCopyRequest,
  SocialCopySource,
  SocialPostChannel,
  SocialPostDetailDto,
  SocialPostKind,
  SocialPostSourceItem,
  SocialPostSourceKind,
  SocialPostStatus,
  SocialPostSummaryDto,
  UpdateSocialPostRequest,
} from '../../../../shared/types/index.ts';

export type {
  AdminSocialPostDetailResponse,
  AdminSocialPostsListResponse,
  AdminSocialSourcesResponse,
  CreateSocialPostRequest,
  GenerateSocialCopyResponse,
  RegenerateSocialCopyRequest,
  SocialCopySource,
  SocialPostChannel,
  SocialPostDetailDto,
  SocialPostKind,
  SocialPostSourceItem,
  SocialPostSourceKind,
  SocialPostStatus,
  SocialPostSummaryDto,
  UpdateSocialPostRequest,
};

export class SocialPostsApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'SocialPostsApiError';
    this.statusCode = statusCode;
  }
}

export interface CreateSocialPostClientInput extends CreateSocialPostRequest {
  photoFile?: File;
  drawingFile?: File;
}

export interface SocialPostsApiClient {
  listSources(idToken: string | null): Promise<AdminSocialSourcesResponse>;
  listPosts(
    idToken: string | null,
    status?: SocialPostStatus
  ): Promise<SocialPostSummaryDto[]>;
  getPost(
    postId: string,
    idToken: string | null
  ): Promise<SocialPostDetailDto>;
  createPost(
    input: CreateSocialPostClientInput,
    idToken: string | null
  ): Promise<SocialPostDetailDto>;
  updatePost(
    postId: string,
    patch: UpdateSocialPostRequest,
    idToken: string | null
  ): Promise<SocialPostDetailDto>;
  regenerateCopy(
    postId: string,
    input: RegenerateSocialCopyRequest | undefined,
    idToken: string | null
  ): Promise<GenerateSocialCopyResponse>;
  fetchPinImageBlob(
    postId: string,
    idToken: string | null
  ): Promise<{ blob: Blob; filename: string }>;
  downloadPinImage(
    postId: string,
    idToken: string | null,
    fallbackFilename?: string
  ): Promise<void>;
  deletePost(postId: string, idToken: string | null): Promise<void>;
}
