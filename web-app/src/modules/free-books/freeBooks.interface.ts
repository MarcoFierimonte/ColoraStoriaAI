import type {
  AddFreeBookPageRequest,
  AdminFreeBookSourceItem,
  AdminFreeBookSourceKind,
  AdminFreeBookSourcesResponse,
  AdminFreeBooksListResponse,
  AdminLandingExamplesListResponse,
  AdminTransformPhotoPreviewResponse,
  ColoringAgeGroup,
  ColoringStyleMode,
  CreateFreeBookRequest,
  CreateLandingExampleRequest,
  FreeBookAccentTone,
  FreeBookAdminDto,
  FreeBookPageSummary,
  FreeBookPublicDto,
  LandingExampleAdminDto,
  LandingExampleCategory,
  LandingExamplePublicDto,
  LandingExampleSlot,
  PrintPdfLayout,
  ProviderId,
  PublicFreeBooksListResponse,
  PublicLandingExamplesListResponse,
  ThemeId,
  UpdateFreeBookPageRequest,
  UpdateFreeBookRequest,
  UpdateLandingExampleRequest,
} from '../../../../shared/types/index.ts';

export type {
  AddFreeBookPageRequest,
  AdminFreeBookSourceItem,
  AdminFreeBookSourceKind,
  AdminFreeBookSourcesResponse,
  AdminFreeBooksListResponse,
  AdminLandingExamplesListResponse,
  AdminTransformPhotoPreviewResponse,
  ColoringAgeGroup,
  ColoringStyleMode,
  CreateFreeBookRequest,
  CreateLandingExampleRequest,
  FreeBookAccentTone,
  FreeBookAdminDto,
  FreeBookPageSummary,
  FreeBookPublicDto,
  LandingExampleAdminDto,
  LandingExampleCategory,
  LandingExamplePublicDto,
  LandingExampleSlot,
  PrintPdfLayout,
  ProviderId,
  PublicFreeBooksListResponse,
  PublicLandingExamplesListResponse,
  ThemeId,
  UpdateFreeBookPageRequest,
  UpdateFreeBookRequest,
  UpdateLandingExampleRequest,
};

export class FreeBooksApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'FreeBooksApiError';
    this.statusCode = statusCode;
  }
}

export interface TransformFreeBookPhotoClientInput {
  file?: File;
  sourceId?: string;
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
  providerId?: ProviderId;
  promptVersion?: string;
}

export interface AddFreeBookPageClientInput extends AddFreeBookPageRequest {
  drawingFile?: File;
}

export interface CreateLandingExampleClientInput
  extends CreateLandingExampleRequest {
  photoFile?: File;
  faithfulFile?: File;
  creativeFile?: File;
}

export interface UpdateLandingExampleClientInput
  extends UpdateLandingExampleRequest {
  photoFile?: File;
  faithfulFile?: File;
  creativeFile?: File;
}

export interface FreeBooksApiClient {
  listPublicBooks(): Promise<FreeBookPublicDto[]>;
  getBookPdfUrl(bookId: string): string;
  getPagePdfUrl(bookId: string, pageId: string, layout: PrintPdfLayout): string;
  getPagePngUrl(bookId: string, pageId: string): string;
  downloadFile(url: string, fallbackFilename: string): Promise<void>;
  listAdminBooks(idToken: string | null): Promise<FreeBookAdminDto[]>;
  listAdminSources(
    idToken: string | null
  ): Promise<AdminFreeBookSourcesResponse>;
  createBook(
    input: CreateFreeBookRequest,
    idToken: string | null
  ): Promise<FreeBookAdminDto>;
  updateBook(
    bookId: string,
    patch: UpdateFreeBookRequest,
    idToken: string | null
  ): Promise<FreeBookAdminDto>;
  deleteBook(bookId: string, idToken: string | null): Promise<void>;
  transformPhoto(
    input: TransformFreeBookPhotoClientInput,
    idToken: string | null
  ): Promise<AdminTransformPhotoPreviewResponse>;
  addPageToBook(
    bookId: string,
    input: AddFreeBookPageClientInput,
    idToken: string | null
  ): Promise<FreeBookAdminDto>;
  updatePage(
    bookId: string,
    pageId: string,
    patch: UpdateFreeBookPageRequest,
    idToken: string | null
  ): Promise<FreeBookAdminDto>;
  deletePage(
    bookId: string,
    pageId: string,
    idToken: string | null
  ): Promise<FreeBookAdminDto>;

  listPublicLandingExamples(): Promise<LandingExamplePublicDto[]>;
  getLandingExampleAssetUrl(
    exampleId: string,
    slot: LandingExampleSlot,
    version?: number
  ): string;
  listAdminLandingExamples(
    idToken: string | null
  ): Promise<LandingExampleAdminDto[]>;
  createLandingExample(
    input: CreateLandingExampleClientInput,
    idToken: string | null
  ): Promise<LandingExampleAdminDto>;
  updateLandingExample(
    exampleId: string,
    patch: UpdateLandingExampleClientInput,
    idToken: string | null
  ): Promise<LandingExampleAdminDto>;
  deleteLandingExample(exampleId: string, idToken: string | null): Promise<void>;
}
