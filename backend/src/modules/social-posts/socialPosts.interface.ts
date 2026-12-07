import type {
  AdminSocialSourcesResponse,
  ColoringStyleMode,
  GenerateSocialCopyResponse,
  LandingExampleCategory,
  RegenerateSocialCopyRequest,
  SocialCopySource,
  SocialPostChannel,
  SocialPostDetailDto,
  SocialPostKind,
  SocialPostSourceKind,
  SocialPostStatus,
  SocialPostSummaryDto,
  ThemeId,
  UpdateSocialPostRequest,
} from '../../../../shared/types/index.ts';

export class SocialPostsError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 400, code = 'social_posts_error') {
    super(message);
    this.name = 'SocialPostsError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export type SocialPostAssetId =
  | 'pin'
  | 'preview'
  | 'source_photo'
  | 'source_drawing';

export interface StoredSocialPostRecord {
  id: string;
  channel: SocialPostChannel;
  kind: SocialPostKind;
  status: SocialPostStatus;
  sourceKind: SocialPostSourceKind;
  sourceId: string | null;
  sourceLabel: string;
  subjectTitle: string;
  categoryLabel?: LandingExampleCategory;
  themeId?: ThemeId;
  mode?: ColoringStyleMode;
  bookTitle?: string;
  overlayHeadline: string;
  seoTitle: string;
  seoDescription: string;
  suggestedBoard: string;
  keywords: string[];
  destinationUrl: string;
  brandDomain: string;
  privacyConfirmed: boolean;
  copySource: SocialCopySource;
  copyModel: string | null;
  pinWidth: number;
  pinHeight: number;
  pinMimeType: string;
  thumbnailDataUrl: string | null;
  publishedUrl: string | null;
  publishedAtMs: number | null;
  createdAtMs: number;
  updatedAtMs: number;
  createdByEmail: string;
}

export interface StoredSocialPostAsset {
  assetId: SocialPostAssetId;
  mimeType: string;
  dataUrl: string;
  width?: number;
  height?: number;
  updatedAtMs: number;
}

export interface SocialPostStore {
  listPosts(status?: SocialPostStatus): Promise<StoredSocialPostRecord[]>;
  getPost(postId: string): Promise<StoredSocialPostRecord | null>;
  savePost(post: StoredSocialPostRecord): Promise<void>;
  deletePost(postId: string): Promise<boolean>;
  saveAsset(postId: string, asset: StoredSocialPostAsset): Promise<void>;
  getAsset(
    postId: string,
    assetId: SocialPostAssetId
  ): Promise<StoredSocialPostAsset | null>;
}

export interface ComposeSocialPinInput {
  kind: SocialPostKind;
  overlayHeadline: string;
  drawingBuffer: Buffer;
  photoBuffer?: Buffer;
  brandDomain: string;
}

export interface ComposedSocialPinOutput {
  pinDataUrl: string;
  pinMimeType: string;
  pinWidth: number;
  pinHeight: number;
  previewDataUrl: string;
  thumbnailDataUrl: string;
}

export interface SocialPinComposer {
  composePinterestPin(
    input: ComposeSocialPinInput
  ): Promise<ComposedSocialPinOutput>;
}

export interface SocialCopyGenerationInput {
  kind: SocialPostKind;
  subjectTitle: string;
  destinationUrl: string;
  categoryLabel?: LandingExampleCategory;
  themeId?: ThemeId;
  mode?: ColoringStyleMode;
  bookTitle?: string;
  customNotes?: string;
}

export interface GeneratedSocialCopy {
  overlayHeadline: string;
  seoTitle: string;
  seoDescription: string;
  suggestedBoard: string;
  keywords: string[];
  copySource: SocialCopySource;
  model: string | null;
}

export interface SocialCopyGenerator {
  generatePinterestCopy(
    input: SocialCopyGenerationInput
  ): Promise<GeneratedSocialCopy>;
}

export interface CreateSocialPostServiceInput {
  channel?: SocialPostChannel;
  kind: SocialPostKind;
  sourceKind: SocialPostSourceKind;
  sourceId?: string;
  subjectTitle?: string;
  overlayHeadline?: string;
  customNotes?: string;
  privacyConfirmed: boolean;
  photoFileBuffer?: Buffer;
  photoFileMimeType?: string;
  drawingFileBuffer?: Buffer;
  drawingFileMimeType?: string;
}

export interface ExportedSocialPinImageResult {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export interface SocialPostsService {
  listSources(): Promise<AdminSocialSourcesResponse>;
  listPosts(status?: SocialPostStatus): Promise<SocialPostSummaryDto[]>;
  getPost(postId: string): Promise<SocialPostDetailDto>;
  createPost(
    input: CreateSocialPostServiceInput,
    actorEmail: string
  ): Promise<SocialPostDetailDto>;
  updatePost(
    postId: string,
    patch: UpdateSocialPostRequest
  ): Promise<SocialPostDetailDto>;
  regenerateCopy(
    postId: string,
    input?: RegenerateSocialCopyRequest
  ): Promise<GenerateSocialCopyResponse>;
  getPinImage(postId: string): Promise<ExportedSocialPinImageResult>;
  deletePost(postId: string): Promise<void>;
}
