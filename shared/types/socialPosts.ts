import {
  PINTEREST_CREATE_PIN_URL,
  PINTEREST_PIN_HEIGHT,
  PINTEREST_PIN_WIDTH,
  PINTEREST_SEO_BOARDS,
  SOCIAL_POST_CHANNELS,
  SOCIAL_POST_KINDS,
  SOCIAL_POST_SOURCE_KINDS,
  SOCIAL_POST_STATUSES,
  isSocialPostChannel,
  isSocialPostKind,
  isSocialPostSourceKind,
  isSocialPostStatus,
  type ColoringStyleMode,
  type LandingExampleCategory,
  type SocialPostChannel,
  type SocialPostKind,
  type SocialPostSourceKind,
  type SocialPostStatus,
  type ThemeId,
} from '../config/limits.ts';

export {
  PINTEREST_CREATE_PIN_URL,
  PINTEREST_PIN_HEIGHT,
  PINTEREST_PIN_WIDTH,
  PINTEREST_SEO_BOARDS,
  SOCIAL_POST_CHANNELS,
  SOCIAL_POST_KINDS,
  SOCIAL_POST_SOURCE_KINDS,
  SOCIAL_POST_STATUSES,
  isSocialPostChannel,
  isSocialPostKind,
  isSocialPostSourceKind,
  isSocialPostStatus,
  type SocialPostChannel,
  type SocialPostKind,
  type SocialPostSourceKind,
  type SocialPostStatus,
};

export type SocialCopySource = 'gemini' | 'fallback';

export interface SocialPostSourceItem {
  sourceKind: Exclude<SocialPostSourceKind, 'custom_upload'>;
  sourceId: string;
  label: string;
  groupLabel: string;
  supportedKinds: SocialPostKind[];
  drawingPreviewDataUrl: string | null;
  photoPreviewDataUrl?: string | null;
  categoryLabel?: LandingExampleCategory;
  mode?: ColoringStyleMode;
  themeId?: ThemeId;
  bookId?: string;
  bookTitle?: string;
  pageId?: string;
  exampleId?: string;
  exampleSlot?: 'faithful' | 'creative';
  pairedPhotoSourceId?: string;
  containsPersonWarning?: boolean;
}

export interface AdminSocialSourcesResponse {
  landingExamples: SocialPostSourceItem[];
  freeBookPages: SocialPostSourceItem[];
  readyDrawings: SocialPostSourceItem[];
  suggestedBoards: readonly string[];
  defaultBaseUrl: string;
}

export interface SocialPostSummaryDto {
  id: string;
  channel: SocialPostChannel;
  kind: SocialPostKind;
  status: SocialPostStatus;
  sourceKind: SocialPostSourceKind;
  sourceId: string | null;
  sourceLabel: string;
  overlayHeadline: string;
  seoTitle: string;
  seoDescription: string;
  suggestedBoard: string;
  keywords: string[];
  destinationUrl: string;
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

export interface SocialPostDetailDto extends SocialPostSummaryDto {
  previewDataUrl: string | null;
  pinImageEndpoint: string;
}

export interface AdminSocialPostsListResponse {
  posts: SocialPostSummaryDto[];
}

export interface AdminSocialPostDetailResponse {
  post: SocialPostDetailDto;
}

export interface CreateSocialPostRequest {
  channel?: SocialPostChannel;
  kind: SocialPostKind;
  sourceKind: SocialPostSourceKind;
  sourceId?: string;
  subjectTitle?: string;
  overlayHeadline?: string;
  customNotes?: string;
  privacyConfirmed: boolean;
}

export interface UpdateSocialPostRequest {
  overlayHeadline?: string;
  seoTitle?: string;
  seoDescription?: string;
  suggestedBoard?: string;
  keywords?: string[];
  destinationUrl?: string;
  status?: SocialPostStatus;
  publishedUrl?: string | null;
  recomposePin?: boolean;
}

export interface RegenerateSocialCopyRequest {
  customNotes?: string;
  updateOverlay?: boolean;
}

export interface GenerateSocialCopyResponse {
  post: SocialPostDetailDto;
  overlayHeadline: string;
  seoTitle: string;
  seoDescription: string;
  suggestedBoard: string;
  keywords: string[];
  copySource: SocialCopySource;
  model: string | null;
}
