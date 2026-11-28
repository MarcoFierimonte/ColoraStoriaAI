import type {
  ColoringAgeGroup,
  ColoringStyleMode,
  FreeBookAccentTone,
  LandingExampleCategory,
  ProviderId,
  ThemeId,
} from '../config/limits.ts';

export type { FreeBookAccentTone, LandingExampleCategory };

export interface FreeBookPageSummary {
  id: string;
  title: string;
  sortOrder: number;
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
  previewDataUrl: string;
}

export interface FreeBookPublicDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  accentTone: FreeBookAccentTone;
  targetPages: number;
  coverPageId: string | null;
  coverPreviewDataUrl: string | null;
  pages: FreeBookPageSummary[];
  updatedAtMs: number;
}

export interface FreeBookAdminDto extends FreeBookPublicDto {
  published: boolean;
  sortOrder: number;
  createdAtMs: number;
  createdByEmail: string;
}

export interface PublicFreeBooksListResponse {
  books: FreeBookPublicDto[];
}

export interface AdminFreeBooksListResponse {
  books: FreeBookAdminDto[];
}

export interface CreateFreeBookRequest {
  title: string;
  description?: string;
  accentTone?: FreeBookAccentTone;
  published?: boolean;
}

export interface UpdateFreeBookRequest {
  title?: string;
  description?: string;
  accentTone?: FreeBookAccentTone;
  published?: boolean;
  sortOrder?: number;
  coverPageId?: string | null;
  pageOrderIds?: string[];
}

export interface UpdateFreeBookPageRequest {
  title: string;
}

export type AdminFreeBookSourceKind =
  | 'example_drawing'
  | 'eval_output'
  | 'example_photo'
  | 'dataset_photo'
  | 'eval_input';

export interface AdminFreeBookSourceItem {
  sourceKind: AdminFreeBookSourceKind;
  sourceId: string;
  label: string;
  groupLabel: string;
  previewDataUrl?: string;
  suggestedMode?: ColoringStyleMode;
  suggestedThemeId?: ThemeId;
  suggestedAgeGroup?: ColoringAgeGroup;
  suggestedCategory?: LandingExampleCategory;
  pairedPhotoSourceId?: string;
  pairedPhotoPreviewDataUrl?: string;
}

export interface AdminFreeBookSourcesResponse {
  readyDrawings: AdminFreeBookSourceItem[];
  transformablePhotos: AdminFreeBookSourceItem[];
}

export interface AdminTransformPhotoPreviewResponse {
  drawingDataUrl: string;
  previewDataUrl: string;
  preparedPhotoDataUrl: string;
  photoPreviewDataUrl: string;
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
  promptVersion: string;
  provider: ProviderId;
  model: string;
  estimatedCostUsd: number;
}

export interface AddFreeBookPageRequest {
  /** Optional; defaults to "Disegno da colorare" server-side. */
  title?: string;
  sourceId?: string;
  drawingDataUrl?: string;
  mode?: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
  setAsCover?: boolean;
}

export type LandingExampleSlot = 'photo' | 'faithful' | 'creative';

export interface LandingExamplePublicDto {
  id: string;
  slug: string;
  title: string;
  categoryLabel: LandingExampleCategory;
  creativeThemeId?: ThemeId;
  hasFaithful: boolean;
  hasCreative: boolean;
  bundledPhotoSlug: string | null;
  bundledFaithfulSlug: string | null;
  bundledCreativeSlug: string | null;
  sortOrder: number;
  updatedAtMs: number;
}

export interface LandingExampleAdminDto extends LandingExamplePublicDto {
  published: boolean;
  photoPreviewDataUrl: string | null;
  faithfulPreviewDataUrl: string | null;
  creativePreviewDataUrl: string | null;
  createdAtMs: number;
  createdByEmail: string;
}

export interface PublicLandingExamplesListResponse {
  examples: LandingExamplePublicDto[];
}

export interface AdminLandingExamplesListResponse {
  examples: LandingExampleAdminDto[];
}

export interface CreateLandingExampleRequest {
  /** Optional; defaults to "Esempio" server-side (not shown on the landing). */
  title?: string;
  /** Optional; defaults to "Animali" server-side. */
  categoryLabel?: LandingExampleCategory;
  published?: boolean;
  creativeThemeId?: ThemeId;
  photoSourceId?: string;
  photoDataUrl?: string;
  faithfulSourceId?: string;
  faithfulDataUrl?: string;
  creativeSourceId?: string;
  creativeDataUrl?: string;
}

export interface UpdateLandingExampleRequest {
  title?: string;
  categoryLabel?: LandingExampleCategory;
  published?: boolean;
  sortOrder?: number;
  creativeThemeId?: ThemeId | null;
  photoSourceId?: string;
  photoDataUrl?: string;
  faithfulSourceId?: string;
  faithfulDataUrl?: string;
  clearFaithful?: boolean;
  creativeSourceId?: string;
  creativeDataUrl?: string;
  clearCreative?: boolean;
}
