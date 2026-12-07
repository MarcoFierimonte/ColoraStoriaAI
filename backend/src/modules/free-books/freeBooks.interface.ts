import type {
  AddFreeBookPageRequest,
  AdminFreeBookSourcesResponse,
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
  ThemeId,
  UpdateFreeBookPageRequest,
  UpdateFreeBookRequest,
  UpdateLandingExampleRequest,
} from '../../../../shared/types/index.ts';
import type {
  GeneratedBookPrintPdfResult,
  GeneratedPrintPdfResult,
} from '../print-pdf/printPdf.interface.ts';

export class FreeBooksError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 400, code = 'free_books_error') {
    super(message);
    this.name = 'FreeBooksError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface StoredFreeBookRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  accentTone: FreeBookAccentTone;
  targetPages: number;
  published: boolean;
  sortOrder: number;
  coverPageId: string | null;
  pages: FreeBookPageSummary[];
  createdAtMs: number;
  updatedAtMs: number;
  createdByEmail: string;
}

export interface StoredLandingExampleRecord {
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
  published: boolean;
  sortOrder: number;
  photoPreviewDataUrl: string | null;
  faithfulPreviewDataUrl: string | null;
  creativePreviewDataUrl: string | null;
  createdAtMs: number;
  updatedAtMs: number;
  createdByEmail: string;
}

export interface FreeBookStore {
  isSeedMarked(): Promise<boolean>;
  markSeedDone(seededAtMs: number): Promise<void>;
  listBooks(): Promise<StoredFreeBookRecord[]>;
  getBook(bookId: string): Promise<StoredFreeBookRecord | null>;
  saveBook(book: StoredFreeBookRecord): Promise<void>;
  deleteBook(bookId: string): Promise<boolean>;
  savePageDrawingDataUrl(
    bookId: string,
    pageId: string,
    drawingDataUrl: string,
    updatedAtMs: number
  ): Promise<void>;
  getPageDrawingDataUrl(bookId: string, pageId: string): Promise<string | null>;
  deletePageDrawing(bookId: string, pageId: string): Promise<void>;

  isExamplesSeedMarked(): Promise<boolean>;
  markExamplesSeedDone(seededAtMs: number): Promise<void>;
  listLandingExamples(): Promise<StoredLandingExampleRecord[]>;
  getLandingExample(
    exampleId: string
  ): Promise<StoredLandingExampleRecord | null>;
  saveLandingExample(example: StoredLandingExampleRecord): Promise<void>;
  deleteLandingExample(exampleId: string): Promise<boolean>;
  saveLandingExampleAssetDataUrl(
    exampleId: string,
    slot: LandingExampleSlot,
    assetDataUrl: string,
    updatedAtMs: number
  ): Promise<void>;
  getLandingExampleAssetDataUrl(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<string | null>;
  deleteLandingExampleAsset(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<void>;
}

export interface ExportedFreePagePngResult {
  pngBuffer: Buffer;
  filename: string;
}

export interface ExportedExampleAssetResult {
  webpBuffer: Buffer;
  mimeType: string;
}

export interface AdminTransformPhotoInput {
  photoBuffer?: Buffer;
  photoMimeType?: string;
  sourceId?: string;
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
  providerId?: ProviderId;
  promptVersion?: string;
  actorUid?: string;
  hasAdminClaim?: boolean;
}

export interface AdminAddFreeBookPageInput extends AddFreeBookPageRequest {
  uploadedDrawingBuffer?: Buffer;
  uploadedDrawingMimeType?: string;
}

export interface AdminCreateLandingExampleInput
  extends CreateLandingExampleRequest {
  photoFileBuffer?: Buffer;
  photoFileMimeType?: string;
  faithfulFileBuffer?: Buffer;
  faithfulFileMimeType?: string;
  creativeFileBuffer?: Buffer;
  creativeFileMimeType?: string;
}

export interface AdminUpdateLandingExampleInput
  extends UpdateLandingExampleRequest {
  photoFileBuffer?: Buffer;
  photoFileMimeType?: string;
  faithfulFileBuffer?: Buffer;
  faithfulFileMimeType?: string;
  creativeFileBuffer?: Buffer;
  creativeFileMimeType?: string;
}

export interface FreeBooksService {
  listPublicBooks(): Promise<FreeBookPublicDto[]>;
  exportPublicBookPdf(bookId: string): Promise<GeneratedBookPrintPdfResult>;
  exportPublicPagePdf(
    bookId: string,
    pageId: string,
    layout: PrintPdfLayout
  ): Promise<GeneratedPrintPdfResult>;
  exportPublicPagePng(
    bookId: string,
    pageId: string
  ): Promise<ExportedFreePagePngResult>;
  listAdminBooks(): Promise<FreeBookAdminDto[]>;
  listAdminSources(): Promise<AdminFreeBookSourcesResponse>;
  createBook(
    input: CreateFreeBookRequest,
    actorEmail: string
  ): Promise<FreeBookAdminDto>;
  updateBook(
    bookId: string,
    patch: UpdateFreeBookRequest
  ): Promise<FreeBookAdminDto>;
  deleteBook(bookId: string): Promise<void>;
  transformPhotoForAdmin(
    input: AdminTransformPhotoInput
  ): Promise<AdminTransformPhotoPreviewResponse>;
  addPageToBook(
    bookId: string,
    input: AdminAddFreeBookPageInput
  ): Promise<FreeBookAdminDto>;
  updatePage(
    bookId: string,
    pageId: string,
    patch: UpdateFreeBookPageRequest
  ): Promise<FreeBookAdminDto>;
  deletePage(bookId: string, pageId: string): Promise<FreeBookAdminDto>;

  listPublicLandingExamples(): Promise<LandingExamplePublicDto[]>;
  getPublicLandingExampleAsset(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<ExportedExampleAssetResult>;
  listAdminLandingExamples(): Promise<LandingExampleAdminDto[]>;
  createLandingExample(
    input: AdminCreateLandingExampleInput,
    actorEmail: string
  ): Promise<LandingExampleAdminDto>;
  updateLandingExample(
    exampleId: string,
    patch: AdminUpdateLandingExampleInput
  ): Promise<LandingExampleAdminDto>;
  deleteLandingExample(exampleId: string): Promise<void>;

  getAdminLandingExampleAssetBuffer(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<Buffer>;
  getAdminBookPageAssetBuffer(bookId: string, pageId: string): Promise<Buffer>;
  loadAdminSourceImageBuffer(sourceId: string): Promise<Buffer>;
}
