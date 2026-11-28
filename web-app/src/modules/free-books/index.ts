import type { FreeBooksApiClient } from './freeBooks.interface';
import { FetchFreeBooksClient } from './implementations/fetchFreeBooksClient';

export {
  FreeBooksApiError,
  type AddFreeBookPageClientInput,
  type AddFreeBookPageRequest,
  type AdminFreeBookSourceItem,
  type AdminFreeBookSourceKind,
  type AdminFreeBookSourcesResponse,
  type AdminFreeBooksListResponse,
  type AdminTransformPhotoPreviewResponse,
  type ColoringAgeGroup,
  type ColoringStyleMode,
  type CreateFreeBookRequest,
  type FreeBookAccentTone,
  type FreeBookAdminDto,
  type FreeBookPageSummary,
  type FreeBookPublicDto,
  type FreeBooksApiClient,
  type PrintPdfLayout,
  type ProviderId,
  type PublicFreeBooksListResponse,
  type ThemeId,
  type TransformFreeBookPhotoClientInput,
  type UpdateFreeBookPageRequest,
  type UpdateFreeBookRequest,
} from './freeBooks.interface';
export { FetchFreeBooksClient } from './implementations/fetchFreeBooksClient';

export const freeBooksClient: FreeBooksApiClient = new FetchFreeBooksClient(
  '/api'
);
