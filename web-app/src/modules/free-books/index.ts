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
  type AdminLandingExamplesListResponse,
  type AdminTransformPhotoPreviewResponse,
  type ColoringAgeGroup,
  type ColoringStyleMode,
  type CreateFreeBookRequest,
  type CreateLandingExampleClientInput,
  type CreateLandingExampleRequest,
  type FreeBookAccentTone,
  type FreeBookAdminDto,
  type FreeBookPageSummary,
  type FreeBookPublicDto,
  type FreeBooksApiClient,
  type LandingExampleAdminDto,
  type LandingExampleCategory,
  type LandingExamplePublicDto,
  type LandingExampleSlot,
  type PrintPdfLayout,
  type ProviderId,
  type PublicFreeBooksListResponse,
  type PublicLandingExamplesListResponse,
  type ThemeId,
  type TransformFreeBookPhotoClientInput,
  type UpdateFreeBookPageRequest,
  type UpdateFreeBookRequest,
  type UpdateLandingExampleClientInput,
  type UpdateLandingExampleRequest,
} from './freeBooks.interface';
export { FetchFreeBooksClient } from './implementations/fetchFreeBooksClient';

export const freeBooksClient: FreeBooksApiClient = new FetchFreeBooksClient(
  '/api'
);
