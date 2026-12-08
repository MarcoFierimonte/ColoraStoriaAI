import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { PromptEvalService } from '../../../../../packages/prompt-eval-backend/src/index.ts';
import {
  DEFAULT_AGE_GROUP,
  DEFAULT_FREE_BOOK_TARGET_PAGES,
  MAX_FREE_BOOK_PAGES,
  MAX_LANDING_EXAMPLES,
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFreeBookAccentTone,
  isLandingExampleCategory,
  type ColoringAgeGroup,
  type ColoringStyleMode,
  type FreeBookAccentTone,
  type LandingExampleCategory,
  type PrintPdfLayout,
  type ProviderId,
  type ThemeId,
} from '../../../../../shared/config/index.ts';
import type {
  AdminFreeBookSourceItem,
  AdminFreeBookSourcesResponse,
  AdminTransformPhotoPreviewResponse,
  CreateFreeBookRequest,
  FreeBookAdminDto,
  FreeBookPageSummary,
  FreeBookPublicDto,
  LandingExampleAdminDto,
  LandingExamplePublicDto,
  LandingExampleSlot,
  UpdateFreeBookPageRequest,
  UpdateFreeBookRequest,
} from '../../../../../shared/types/index.ts';
import type { AiProviderRegistry } from '../../ai-providers/index.ts';
import type {
  ServerMediaValidator,
  VerifiedImageMime,
} from '../../media-validation/index.ts';
import type {
  GeneratedBookPrintPdfResult,
  GeneratedPrintPdfResult,
  PrintPdfGenerator,
} from '../../print-pdf/index.ts';
import type { AdminGenerationTelemetryService } from '../../prompt-eval/index.ts';
import type { PromptRepository } from '../../prompts/index.ts';
import {
  FreeBooksError,
  type AdminAddFreeBookPageInput,
  type AdminCreateLandingExampleInput,
  type AdminTransformPhotoInput,
  type AdminUpdateLandingExampleInput,
  type ExportedExampleAssetResult,
  type ExportedFreePagePngResult,
  type FreeBookStore,
  type FreeBooksService,
  type StoredFreeBookRecord,
  type StoredLandingExampleRecord,
} from '../freeBooks.interface.ts';

const PUBLIC_CACHE_TTL_MS = 60_000;
const MAX_STORED_DATA_URL_CHARS = 620_000;
const MAX_STORED_PHOTO_DATA_URL_CHARS = 580_000;
const MAX_BOOK_PDF_CACHE_ENTRIES = 8;
const MAX_EXAMPLE_ASSET_CACHE_ENTRIES = 36;

interface BundledExampleDef {
  id: string;
  label: string;
  category: LandingExampleCategory;
  themeId: ThemeId;
  photoFilename: string;
  faithfulFilename: string;
  creativeFilename: string;
}

const BUNDLED_EXAMPLES: readonly BundledExampleDef[] = [
  {
    id: 'cute-cat',
    label: 'Gattino',
    category: 'Animali',
    themeId: 'unicorni',
    photoFilename: 'cute-cat-photo.jpg',
    faithfulFilename: 'cute-cat-faithful.webp',
    creativeFilename: 'cute-cat-creative.webp',
  },
  {
    id: 'cute-dog',
    label: 'Cagnolino',
    category: 'Animali',
    themeId: 'pirati',
    photoFilename: 'cute-dog-photo.jpg',
    faithfulFilename: 'cute-dog-faithful.webp',
    creativeFilename: 'cute-dog-creative.webp',
  },
  {
    id: 'toy-boy',
    label: 'Giocattolo',
    category: 'Giocattoli',
    themeId: 'spazio',
    photoFilename: 'toy-boy-photo.jpg',
    faithfulFilename: 'toy-boy-faithful.webp',
    creativeFilename: 'toy-boy-creative.webp',
  },
  {
    id: 'doll-girl',
    label: 'Bambola',
    category: 'Giocattoli',
    themeId: 'principessa',
    photoFilename: 'doll-girl-photo.jpg',
    faithfulFilename: 'doll-girl-faithful.webp',
    creativeFilename: 'doll-girl-creative.webp',
  },
  {
    id: 'mountain-landscape',
    label: 'Montagna con alberi',
    category: 'Paesaggi',
    themeId: 'draghi',
    photoFilename: 'mountain-landscape-photo.jpg',
    faithfulFilename: 'mountain-landscape-faithful.webp',
    creativeFilename: 'mountain-landscape-creative.webp',
  },
  {
    id: 'toddler-playing',
    label: 'Bimbo di 2 anni che gioca',
    category: 'Persone',
    themeId: 'dinosauri',
    photoFilename: 'toddler-playing-photo.jpg',
    faithfulFilename: 'toddler-playing-faithful.webp',
    creativeFilename: 'toddler-playing-creative.webp',
  },
];

interface SeedPageSpec {
  id: string;
  title: string;
  filename: string;
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
}

const DEFAULT_SEED_PAGES: readonly SeedPageSpec[] = [
  {
    id: 'page_misto_01_gattino',
    title: 'Gattino e unicorno',
    filename: 'cute-cat-creative.webp',
    mode: 'creativa',
    themeId: 'unicorni',
    ageGroup: '3-4',
  },
  {
    id: 'page_misto_02_trenino',
    title: 'Trenino nello spazio',
    filename: 'toy-boy-creative.webp',
    mode: 'creativa',
    themeId: 'spazio',
    ageGroup: '3-4',
  },
  {
    id: 'page_misto_03_bambola',
    title: 'Bambola nel castello',
    filename: 'doll-girl-creative.webp',
    mode: 'creativa',
    themeId: 'principessa',
    ageGroup: '3-4',
  },
  {
    id: 'page_misto_04_cagnolino',
    title: 'Cagnolino tra i fiori',
    filename: 'cute-dog-faithful.webp',
    mode: 'fedele',
  },
];

function slugifyTitle(raw: string): string {
  const normalized = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return normalized || 'libro-da-colorare';
}

function decodeRasterDataUrl(dataUrl: string): Buffer | null {
  const match = /^data:image\/(?:png|jpeg|jpg|webp|avif);base64,(.+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const buf = Buffer.from(match[1], 'base64');
  return buf.length > 0 ? buf : null;
}

function pickCoverPreview(record: StoredFreeBookRecord): string | null {
  if (record.pages.length === 0) return null;
  if (record.coverPageId) {
    const match = record.pages.find((page) => page.id === record.coverPageId);
    if (match) return match.previewDataUrl;
  }
  return record.pages[0]?.previewDataUrl ?? null;
}

function toPublicDto(record: StoredFreeBookRecord): FreeBookPublicDto {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    description: record.description,
    accentTone: record.accentTone,
    targetPages: record.targetPages,
    coverPageId: record.coverPageId,
    coverPreviewDataUrl: pickCoverPreview(record),
    pages: record.pages.map((p, idx) => ({ ...p, sortOrder: idx })),
    updatedAtMs: record.updatedAtMs,
  };
}

function toAdminDto(record: StoredFreeBookRecord): FreeBookAdminDto {
  return {
    ...toPublicDto(record),
    published: record.published,
    sortOrder: record.sortOrder,
    createdAtMs: record.createdAtMs,
    createdByEmail: record.createdByEmail,
  };
}

function toPublicExampleDto(
  record: StoredLandingExampleRecord
): LandingExamplePublicDto {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    categoryLabel: record.categoryLabel,
    ...(record.creativeThemeId ? { creativeThemeId: record.creativeThemeId } : {}),
    hasFaithful: record.hasFaithful,
    hasCreative: record.hasCreative,
    bundledPhotoSlug: record.bundledPhotoSlug,
    bundledFaithfulSlug: record.bundledFaithfulSlug,
    bundledCreativeSlug: record.bundledCreativeSlug,
    sortOrder: record.sortOrder,
    updatedAtMs: record.updatedAtMs,
  };
}

function toAdminExampleDto(
  record: StoredLandingExampleRecord
): LandingExampleAdminDto {
  return {
    ...toPublicExampleDto(record),
    published: record.published,
    photoPreviewDataUrl: record.photoPreviewDataUrl,
    faithfulPreviewDataUrl: record.faithfulPreviewDataUrl,
    creativePreviewDataUrl: record.creativePreviewDataUrl,
    createdAtMs: record.createdAtMs,
    createdByEmail: record.createdByEmail,
  };
}

function filenameStemKey(rawName: string): string {
  return path
    .basename(rawName)
    .replace(/\.[^.]+$/, '')
    .trim()
    .toLowerCase();
}

function parseEvalMetadata(
  params: Record<string, string> | undefined
): {
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
} {
  const rawMode = params?.mode ?? 'fedele';
  const mode: ColoringStyleMode = isColoringStyleMode(rawMode)
    ? rawMode
    : 'fedele';
  if (mode !== 'creativa') {
    return { mode: 'fedele' };
  }
  const rawTheme = params?.themeId ?? '';
  const rawAge = params?.ageGroup ?? '';
  return {
    mode: 'creativa',
    ...(isAllowedThemeId(rawTheme) ? { themeId: rawTheme } : {}),
    ...(isColoringAgeGroup(rawAge) ? { ageGroup: rawAge } : {}),
  };
}

export interface DefaultFreeBooksServiceOptions {
  store: FreeBookStore;
  printPdf: PrintPdfGenerator;
  mediaValidator: ServerMediaValidator;
  providers: AiProviderRegistry;
  prompts: PromptRepository;
  promptEvalService?: PromptEvalService;
  telemetryService?: AdminGenerationTelemetryService;
  examplesDir?: string;
  now?: () => number;
}

export class DefaultFreeBooksService implements FreeBooksService {
  private readonly store: FreeBookStore;
  private readonly printPdf: PrintPdfGenerator;
  private readonly mediaValidator: ServerMediaValidator;
  private readonly providers: AiProviderRegistry;
  private readonly prompts: PromptRepository;
  private readonly promptEvalService?: PromptEvalService;
  private readonly telemetryService?: AdminGenerationTelemetryService;
  private readonly examplesDir?: string;
  private readonly now: () => number;

  private seedPromise: Promise<void> | null = null;
  private examplesSeedPromise: Promise<void> | null = null;
  private publicCache: { expiresAt: number; books: FreeBookPublicDto[] } | null =
    null;
  private publicExamplesCache: {
    expiresAt: number;
    examples: LandingExamplePublicDto[];
  } | null = null;
  private readonly bookPdfCache = new Map<string, GeneratedBookPrintPdfResult>();
  private readonly exampleAssetCache = new Map<string, Buffer>();
  private readonly sourceThumbCache = new Map<string, string>();

  constructor(options: DefaultFreeBooksServiceOptions) {
    this.store = options.store;
    this.printPdf = options.printPdf;
    this.mediaValidator = options.mediaValidator;
    this.providers = options.providers;
    this.prompts = options.prompts;
    this.promptEvalService = options.promptEvalService;
    this.telemetryService = options.telemetryService;
    this.examplesDir = options.examplesDir;
    this.now = options.now ?? (() => Date.now());
  }

  private invalidateCaches(bookId?: string) {
    this.publicCache = null;
    if (bookId) {
      const prefix = `${bookId}:`;
      for (const key of this.bookPdfCache.keys()) {
        if (key.startsWith(prefix)) {
          this.bookPdfCache.delete(key);
        }
      }
    } else {
      this.bookPdfCache.clear();
    }
  }

  private invalidateExamplesCaches(exampleId?: string) {
    this.publicExamplesCache = null;
    if (exampleId) {
      const prefix = `${exampleId}:`;
      for (const key of this.exampleAssetCache.keys()) {
        if (key.startsWith(prefix)) {
          this.exampleAssetCache.delete(key);
        }
      }
    } else {
      this.exampleAssetCache.clear();
    }
  }

  private async prepareStoredColorPhoto(
    rawBuffer: Buffer
  ): Promise<{ photoDataUrl: string; previewDataUrl: string }> {
    const basePipeline = sharp(rawBuffer).rotate();

    const previewBuf = await basePipeline
      .clone()
      .resize({
        width: 240,
        height: 180,
        fit: 'cover',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 72 })
      .toBuffer();

    const passes: Array<{ width: number; height: number; quality: number }> = [
      { width: 960, height: 720, quality: 82 },
      { width: 800, height: 600, quality: 74 },
      { width: 640, height: 480, quality: 66 },
    ];

    let photoDataUrl = '';
    for (const pass of passes) {
      const outBuf = await basePipeline
        .clone()
        .resize({
          width: pass.width,
          height: pass.height,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: pass.quality })
        .toBuffer();
      photoDataUrl = `data:image/webp;base64,${outBuf.toString('base64')}`;
      if (photoDataUrl.length <= MAX_STORED_PHOTO_DATA_URL_CHARS) {
        break;
      }
    }

    return {
      photoDataUrl,
      previewDataUrl: `data:image/jpeg;base64,${previewBuf.toString('base64')}`,
    };
  }

  private async prepareStoredDrawing(
    rawBuffer: Buffer
  ): Promise<{ drawingDataUrl: string; previewDataUrl: string }> {
    const basePipeline = sharp(rawBuffer)
      .flatten({ background: '#ffffff' })
      .grayscale();

    const previewBuf = await basePipeline
      .clone()
      .resize({
        width: 420,
        height: 560,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 74 })
      .toBuffer();

    const passes: Array<{ width: number; height: number; quality: number }> = [
      { width: 1400, height: 1860, quality: 84 },
      { width: 1080, height: 1440, quality: 76 },
      { width: 840, height: 1120, quality: 68 },
    ];

    let drawingDataUrl = '';
    for (const pass of passes) {
      const outBuf = await basePipeline
        .clone()
        .resize({
          width: pass.width,
          height: pass.height,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: pass.quality })
        .toBuffer();
      drawingDataUrl = `data:image/webp;base64,${outBuf.toString('base64')}`;
      if (drawingDataUrl.length <= MAX_STORED_DATA_URL_CHARS) {
        break;
      }
    }

    return {
      drawingDataUrl,
      previewDataUrl: `data:image/webp;base64,${previewBuf.toString('base64')}`,
    };
  }

  private async makeCompactThumbnail(
    rawBuffer: Buffer,
    format: 'webp' | 'jpeg'
  ): Promise<string> {
    const pipeline = sharp(rawBuffer).resize({
      width: 220,
      height: 280,
      fit: 'inside',
      withoutEnlargement: true,
    });
    if (format === 'webp') {
      const buf = await pipeline.flatten({ background: '#ffffff' }).webp({ quality: 70 }).toBuffer();
      return `data:image/webp;base64,${buf.toString('base64')}`;
    }
    const buf = await pipeline.jpeg({ quality: 70 }).toBuffer();
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  }

  private async ensureSeeded(): Promise<void> {
    if (this.seedPromise) {
      return this.seedPromise;
    }

    this.seedPromise = (async () => {
      try {
        const alreadyMarked = await this.store.isSeedMarked();
        if (alreadyMarked) return;

        const existing = await this.store.listBooks();
        if (
          existing.length === 0 &&
          this.examplesDir &&
          fs.existsSync(this.examplesDir)
        ) {
          const seedPages: FreeBookPageSummary[] = [];
          const nowMs = this.now();
          const bookId = 'book_tema_misto';

          for (let i = 0; i < DEFAULT_SEED_PAGES.length; i++) {
            const spec = DEFAULT_SEED_PAGES[i];
            const fullPath = path.join(this.examplesDir, spec.filename);
            if (!fs.existsSync(fullPath)) continue;
            const rawBytes = fs.readFileSync(fullPath);
            const { drawingDataUrl, previewDataUrl } =
              await this.prepareStoredDrawing(rawBytes);
            await this.store.savePageDrawingDataUrl(
              bookId,
              spec.id,
              drawingDataUrl,
              nowMs
            );
            seedPages.push({
              id: spec.id,
              title: spec.title,
              sortOrder: seedPages.length,
              mode: spec.mode,
              ...(spec.themeId ? { themeId: spec.themeId } : {}),
              ...(spec.ageGroup ? { ageGroup: spec.ageGroup } : {}),
              previewDataUrl,
            });
          }

          if (seedPages.length > 0) {
            await this.store.saveBook({
              id: bookId,
              slug: 'disegni-free-a-tema-misto',
              title: 'Disegni free a tema misto',
              description:
                '4 disegni da colorare scelti tra animali, giochi e avventure, pronti da scaricare e stampare gratis in A4.',
              accentTone: 'yellow',
              targetPages: DEFAULT_FREE_BOOK_TARGET_PAGES,
              published: true,
              sortOrder: 0,
              coverPageId: seedPages[0].id,
              pages: seedPages,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
              createdByEmail: 'system@colorastoria',
            });
          }
        }

        await this.store.markSeedDone(this.now());
      } catch (err) {
        this.seedPromise = null;
        throw err;
      }
    })();

    return this.seedPromise;
  }

  private async ensureExamplesSeeded(): Promise<void> {
    if (this.examplesSeedPromise) {
      return this.examplesSeedPromise;
    }

    this.examplesSeedPromise = (async () => {
      try {
        const alreadyMarked = await this.store.isExamplesSeedMarked();
        if (alreadyMarked) return;

        const existing = await this.store.listLandingExamples();
        if (
          existing.length === 0 &&
          this.examplesDir &&
          fs.existsSync(this.examplesDir)
        ) {
          const nowMs = this.now();
          for (let i = 0; i < BUNDLED_EXAMPLES.length; i++) {
            const ex = BUNDLED_EXAMPLES[i];
            const photoPath = path.join(this.examplesDir, ex.photoFilename);
            const faithfulPath = path.join(this.examplesDir, ex.faithfulFilename);
            const creativePath = path.join(this.examplesDir, ex.creativeFilename);
            if (
              !fs.existsSync(photoPath) ||
              (!fs.existsSync(faithfulPath) && !fs.existsSync(creativePath))
            ) {
              continue;
            }

            const exampleId = `example_${ex.id.replace(/-/g, '_')}`;
            const { photoDataUrl, previewDataUrl: photoPreviewDataUrl } =
              await this.prepareStoredColorPhoto(fs.readFileSync(photoPath));
            await this.store.saveLandingExampleAssetDataUrl(
              exampleId,
              'photo',
              photoDataUrl,
              nowMs
            );

            let hasFaithful = false;
            let faithfulPreviewDataUrl: string | null = null;
            if (fs.existsSync(faithfulPath)) {
              const prep = await this.prepareStoredDrawing(
                fs.readFileSync(faithfulPath)
              );
              await this.store.saveLandingExampleAssetDataUrl(
                exampleId,
                'faithful',
                prep.drawingDataUrl,
                nowMs
              );
              hasFaithful = true;
              faithfulPreviewDataUrl = prep.previewDataUrl;
            }

            let hasCreative = false;
            let creativePreviewDataUrl: string | null = null;
            if (fs.existsSync(creativePath)) {
              const prep = await this.prepareStoredDrawing(
                fs.readFileSync(creativePath)
              );
              await this.store.saveLandingExampleAssetDataUrl(
                exampleId,
                'creative',
                prep.drawingDataUrl,
                nowMs
              );
              hasCreative = true;
              creativePreviewDataUrl = prep.previewDataUrl;
            }

            await this.store.saveLandingExample({
              id: exampleId,
              slug: ex.id,
              title: ex.label,
              categoryLabel: ex.category,
              creativeThemeId: ex.themeId,
              hasFaithful,
              hasCreative,
              bundledPhotoSlug: ex.id,
              bundledFaithfulSlug: hasFaithful ? ex.id : null,
              bundledCreativeSlug: hasCreative ? ex.id : null,
              published: true,
              sortOrder: i,
              photoPreviewDataUrl,
              faithfulPreviewDataUrl,
              creativePreviewDataUrl,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
              createdByEmail: 'system@colorastoria',
            });
          }
        }

        await this.store.markExamplesSeedDone(this.now());
      } catch (err) {
        this.examplesSeedPromise = null;
        throw err;
      }
    })();

    return this.examplesSeedPromise;
  }

  private resolveExampleFilePath(filename: string): string {
    if (!this.examplesDir) {
      throw new FreeBooksError(
        'Cartella esempi dell’app non configurata.',
        404,
        'examples_unavailable'
      );
    }
    const base = path.basename(filename);
    const full = path.join(this.examplesDir, base);
    if (!fs.existsSync(full)) {
      throw new FreeBooksError(
        `File di esempio "${base}" non trovato.`,
        404,
        'example_not_found'
      );
    }
    return full;
  }

  async listPublicBooks(): Promise<FreeBookPublicDto[]> {
    await this.ensureSeeded();
    const nowMs = this.now();
    if (this.publicCache && this.publicCache.expiresAt > nowMs) {
      return this.publicCache.books;
    }

    const all = await this.store.listBooks();
    const published = all
      .filter((book) => book.published && book.pages.length > 0)
      .map(toPublicDto);

    this.publicCache = {
      expiresAt: nowMs + PUBLIC_CACHE_TTL_MS,
      books: published,
    };
    return published;
  }

  private async loadPublishedBookAndPages(bookId: string): Promise<{
    book: StoredFreeBookRecord;
  }> {
    await this.ensureSeeded();
    const book = await this.store.getBook(bookId);
    if (!book || !book.published || book.pages.length === 0) {
      throw new FreeBooksError(
        'Libro gratuito non trovato o non pubblicato.',
        404,
        'book_not_found'
      );
    }
    return { book };
  }

  async exportPublicBookPdf(
    bookId: string
  ): Promise<GeneratedBookPrintPdfResult> {
    const { book } = await this.loadPublishedBookAndPages(bookId);
    const cacheKey = `${book.id}:${book.updatedAtMs}`;
    const cached = this.bookPdfCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const pagesDataUrls: string[] = [];
    for (const page of book.pages) {
      const dataUrl = await this.store.getPageDrawingDataUrl(book.id, page.id);
      if (!dataUrl) {
        throw new FreeBooksError(
          `Disegno della pagina "${page.title}" non disponibile.`,
          404,
          'page_asset_missing'
        );
      }
      pagesDataUrls.push(dataUrl);
    }

    const result = await this.printPdf.generateBookPdf({
      pagesDataUrls,
      bookTitle: book.title,
      filenameSlug: book.slug,
    });

    if (this.bookPdfCache.size >= MAX_BOOK_PDF_CACHE_ENTRIES) {
      const oldestKey = this.bookPdfCache.keys().next().value;
      if (oldestKey) this.bookPdfCache.delete(oldestKey);
    }
    this.bookPdfCache.set(cacheKey, result);
    return result;
  }

  async exportPublicPagePdf(
    bookId: string,
    pageId: string,
    layout: PrintPdfLayout
  ): Promise<GeneratedPrintPdfResult> {
    const { book } = await this.loadPublishedBookAndPages(bookId);
    const pageIndex = book.pages.findIndex((p) => p.id === pageId);
    if (pageIndex === -1) {
      throw new FreeBooksError('Pagina non trovata.', 404, 'page_not_found');
    }
    const dataUrl = await this.store.getPageDrawingDataUrl(book.id, pageId);
    if (!dataUrl) {
      throw new FreeBooksError(
        'Disegno della pagina non disponibile.',
        404,
        'page_asset_missing'
      );
    }
    const generated = await this.printPdf.generatePdf({
      imageDataUrl: dataUrl,
      layout,
    });
    return {
      ...generated,
      filename: `coloraricordi-${book.slug}-pagina-${pageIndex + 1}-${layout}.pdf`,
    };
  }

  async exportPublicPagePng(
    bookId: string,
    pageId: string
  ): Promise<ExportedFreePagePngResult> {
    const { book } = await this.loadPublishedBookAndPages(bookId);
    const pageIndex = book.pages.findIndex((p) => p.id === pageId);
    if (pageIndex === -1) {
      throw new FreeBooksError('Pagina non trovata.', 404, 'page_not_found');
    }
    const dataUrl = await this.store.getPageDrawingDataUrl(book.id, pageId);
    if (!dataUrl) {
      throw new FreeBooksError(
        'Disegno della pagina non disponibile.',
        404,
        'page_asset_missing'
      );
    }
    const rawBuf = decodeRasterDataUrl(dataUrl);
    if (!rawBuf) {
      throw new FreeBooksError(
        'Formato immagine pagina non valido.',
        500,
        'invalid_stored_asset'
      );
    }

    const pngBuffer = await sharp(rawBuf)
      .flatten({ background: '#ffffff' })
      .grayscale()
      .png({ compressionLevel: 9 })
      .toBuffer();

    return {
      pngBuffer,
      filename: `coloraricordi-${book.slug}-pagina-${pageIndex + 1}.png`,
    };
  }

  async listAdminBooks(): Promise<FreeBookAdminDto[]> {
    await this.ensureSeeded();
    const all = await this.store.listBooks();
    return all.map(toAdminDto);
  }

  async listAdminSources(): Promise<AdminFreeBookSourcesResponse> {
    const readyDrawings: AdminFreeBookSourceItem[] = [];
    const transformablePhotos: AdminFreeBookSourceItem[] = [];
    const photoIndex = new Map<
      string,
      {
        sourceId: string;
        previewDataUrl?: string;
        suggestedCategory?: LandingExampleCategory;
      }
    >();

    if (this.examplesDir && fs.existsSync(this.examplesDir)) {
      for (const ex of BUNDLED_EXAMPLES) {
        let pairedPhotoSourceId: string | undefined;
        let pairedPhotoPreviewDataUrl: string | undefined;

        const photoPath = path.join(this.examplesDir, ex.photoFilename);
        if (fs.existsSync(photoPath)) {
          const photoSourceId = `example_photo::${ex.photoFilename}`;
          let photoThumb = this.sourceThumbCache.get(photoSourceId);
          if (!photoThumb) {
            photoThumb = await this.makeCompactThumbnail(
              fs.readFileSync(photoPath),
              'jpeg'
            );
            this.sourceThumbCache.set(photoSourceId, photoThumb);
          }
          pairedPhotoSourceId = photoSourceId;
          pairedPhotoPreviewDataUrl = photoThumb;

          const entry = {
            sourceId: photoSourceId,
            previewDataUrl: photoThumb,
            suggestedCategory: ex.category,
          };
          photoIndex.set(ex.photoFilename.toLowerCase(), entry);
          photoIndex.set(filenameStemKey(ex.photoFilename), entry);
          photoIndex.set(ex.id.toLowerCase(), entry);

          transformablePhotos.push({
            sourceKind: 'example_photo',
            sourceId: photoSourceId,
            label: ex.label,
            groupLabel: 'Foto esempi dell’app',
            previewDataUrl: photoThumb,
            suggestedMode: 'creativa',
            suggestedThemeId: ex.themeId,
            suggestedAgeGroup: '3-4',
            suggestedCategory: ex.category,
          });
        }

        const faithfulPath = path.join(this.examplesDir, ex.faithfulFilename);
        if (fs.existsSync(faithfulPath)) {
          const sourceId = `example_drawing::${ex.faithfulFilename}`;
          let previewDataUrl = this.sourceThumbCache.get(sourceId);
          if (!previewDataUrl) {
            previewDataUrl = await this.makeCompactThumbnail(
              fs.readFileSync(faithfulPath),
              'webp'
            );
            this.sourceThumbCache.set(sourceId, previewDataUrl);
          }
          readyDrawings.push({
            sourceKind: 'example_drawing',
            sourceId,
            label: `${ex.label} (Fedele)`,
            groupLabel: 'Esempi dell’app',
            previewDataUrl,
            suggestedMode: 'fedele',
            suggestedCategory: ex.category,
            ...(pairedPhotoSourceId ? { pairedPhotoSourceId } : {}),
            ...(pairedPhotoPreviewDataUrl
              ? { pairedPhotoPreviewDataUrl }
              : {}),
          });
        }

        const creativePath = path.join(this.examplesDir, ex.creativeFilename);
        if (fs.existsSync(creativePath)) {
          const sourceId = `example_drawing::${ex.creativeFilename}`;
          let previewDataUrl = this.sourceThumbCache.get(sourceId);
          if (!previewDataUrl) {
            previewDataUrl = await this.makeCompactThumbnail(
              fs.readFileSync(creativePath),
              'webp'
            );
            this.sourceThumbCache.set(sourceId, previewDataUrl);
          }
          readyDrawings.push({
            sourceKind: 'example_drawing',
            sourceId,
            label: `${ex.label} (Creativa · ${ex.themeId})`,
            groupLabel: 'Esempi dell’app',
            previewDataUrl,
            suggestedMode: 'creativa',
            suggestedThemeId: ex.themeId,
            suggestedAgeGroup: '3-4',
            suggestedCategory: ex.category,
            ...(pairedPhotoSourceId ? { pairedPhotoSourceId } : {}),
            ...(pairedPhotoPreviewDataUrl
              ? { pairedPhotoPreviewDataUrl }
              : {}),
          });
        }
      }
    }

    if (this.promptEvalService) {
      try {
        const datasets = await this.promptEvalService.listDatasets();
        for (const dsSummary of datasets) {
          const dsDetail = await this.promptEvalService
            .getDataset(dsSummary.id)
            .catch(() => null);
          if (!dsDetail) continue;
          for (const item of dsDetail.items) {
            const sourceId = `dataset_photo::${dsDetail.id}::${item.id}`;
            let previewDataUrl = item.thumbnailDataUrl;
            if (!previewDataUrl) {
              previewDataUrl = this.sourceThumbCache.get(sourceId);
              if (!previewDataUrl) {
                const loaded = await this.promptEvalService
                  .loadDatasetItemBytes(dsDetail.id, item.id)
                  .catch(() => null);
                if (loaded) {
                  previewDataUrl = await this.makeCompactThumbnail(
                    Buffer.from(loaded.bytes),
                    'jpeg'
                  );
                  this.sourceThumbCache.set(sourceId, previewDataUrl);
                }
              }
            }
            const dsEntry = { sourceId, previewDataUrl };
            const lowerName = item.name.trim().toLowerCase();
            if (!photoIndex.has(lowerName)) {
              photoIndex.set(lowerName, dsEntry);
            }
            const stem = filenameStemKey(item.name);
            if (stem && !photoIndex.has(stem)) {
              photoIndex.set(stem, dsEntry);
            }

            transformablePhotos.push({
              sourceKind: 'dataset_photo',
              sourceId,
              label: item.name,
              groupLabel: `Dataset · ${dsDetail.name}`,
              previewDataUrl,
            });
          }
        }
      } catch (err) {
        console.warn('[FREE_BOOKS] Failed loading datasets:', err);
      }

      try {
        const runs = await this.promptEvalService.listRuns(12);
        const usableRuns = runs
          .filter((r) => r.modality === 'image' && r.completedItems > 0)
          .slice(0, 6);

        for (const summary of usableRuns) {
          const detail = await this.promptEvalService
            .getRun(summary.id)
            .catch(() => null);
          if (!detail) continue;
          const meta = parseEvalMetadata(detail.promptParams);
          for (const item of detail.items) {
            if (
              item.status !== 'completed' ||
              item.outputFormat !== 'raster' ||
              !item.outputImageDataUrl
            ) {
              continue;
            }
            const sourceId = `eval_output::${detail.id}::${item.id}`;
            let previewDataUrl = this.sourceThumbCache.get(sourceId);
            if (!previewDataUrl) {
              const rawBuf = decodeRasterDataUrl(item.outputImageDataUrl);
              if (!rawBuf) continue;
              previewDataUrl = await this.makeCompactThumbnail(rawBuf, 'webp');
              this.sourceThumbCache.set(sourceId, previewDataUrl);
            }

            const matchedPhoto =
              photoIndex.get(item.inputName.trim().toLowerCase()) ??
              photoIndex.get(filenameStemKey(item.inputName));
            const fallbackPhotoId = item.inputThumbnailDataUrl
              ? `eval_input::${detail.id}::${item.id}`
              : undefined;

            readyDrawings.push({
              sourceKind: 'eval_output',
              sourceId,
              label: item.inputName.replace(/\.[^.]+$/, ''),
              groupLabel: `Prompt Lab · ${detail.title}`,
              previewDataUrl,
              suggestedMode: meta.mode,
              ...(meta.themeId ? { suggestedThemeId: meta.themeId } : {}),
              ...(meta.ageGroup ? { suggestedAgeGroup: meta.ageGroup } : {}),
              ...(matchedPhoto?.suggestedCategory
                ? { suggestedCategory: matchedPhoto.suggestedCategory }
                : {}),
              ...(matchedPhoto
                ? {
                    pairedPhotoSourceId: matchedPhoto.sourceId,
                    ...(matchedPhoto.previewDataUrl
                      ? {
                          pairedPhotoPreviewDataUrl:
                            matchedPhoto.previewDataUrl,
                        }
                      : {}),
                  }
                : fallbackPhotoId
                  ? {
                      pairedPhotoSourceId: fallbackPhotoId,
                      pairedPhotoPreviewDataUrl: item.inputThumbnailDataUrl,
                    }
                  : {}),
            });
          }
        }
      } catch (err) {
        console.warn('[FREE_BOOKS] Failed loading Prompt Lab runs:', err);
      }
    }

    return {
      readyDrawings,
      transformablePhotos,
    };
  }

  async createBook(
    input: CreateFreeBookRequest,
    actorEmail: string
  ): Promise<FreeBookAdminDto> {
    await this.ensureSeeded();
    const title = String(input.title ?? '').trim();
    if (!title || title.length > 80) {
      throw new FreeBooksError(
        'Inserisci un titolo valido per il libro (max 80 caratteri).',
        400,
        'invalid_title'
      );
    }

    const description = String(input.description ?? '').trim().slice(0, 240);
    const accentTone: FreeBookAccentTone =
      input.accentTone && isFreeBookAccentTone(input.accentTone)
        ? input.accentTone
        : 'mint';

    const existing = await this.store.listBooks();
    const maxSort = existing.reduce(
      (max, item) => Math.max(max, item.sortOrder),
      -1
    );

    const nowMs = this.now();
    const id = `book_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const record: StoredFreeBookRecord = {
      id,
      slug: slugifyTitle(title),
      title,
      description,
      accentTone,
      targetPages: DEFAULT_FREE_BOOK_TARGET_PAGES,
      published: Boolean(input.published),
      sortOrder: maxSort + 1,
      coverPageId: null,
      pages: [],
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      createdByEmail: actorEmail,
    };

    await this.store.saveBook(record);
    this.invalidateCaches(id);
    return toAdminDto(record);
  }

  async updateBook(
    bookId: string,
    patch: UpdateFreeBookRequest
  ): Promise<FreeBookAdminDto> {
    await this.ensureSeeded();
    const book = await this.store.getBook(bookId);
    if (!book) {
      throw new FreeBooksError('Libro non trovato.', 404, 'book_not_found');
    }

    const next: StoredFreeBookRecord = {
      ...book,
      pages: book.pages.map((p) => ({ ...p })),
      updatedAtMs: this.now(),
    };

    if (patch.title !== undefined) {
      const title = patch.title.trim();
      if (!title || title.length > 80) {
        throw new FreeBooksError(
          'Il titolo deve avere tra 1 e 80 caratteri.',
          400,
          'invalid_title'
        );
      }
      next.title = title;
      next.slug = slugifyTitle(title);
    }

    if (patch.description !== undefined) {
      next.description = patch.description.trim().slice(0, 240);
    }

    if (patch.accentTone !== undefined) {
      if (!isFreeBookAccentTone(patch.accentTone)) {
        throw new FreeBooksError('Colore tema non valido.', 400, 'invalid_tone');
      }
      next.accentTone = patch.accentTone;
    }

    if (patch.published !== undefined) {
      if (patch.published && next.pages.length === 0) {
        throw new FreeBooksError(
          'Aggiungi almeno una pagina da colorare prima di pubblicare il libro.',
          400,
          'cannot_publish_empty_book'
        );
      }
      next.published = Boolean(patch.published);
    }

    if (patch.sortOrder !== undefined && Number.isFinite(patch.sortOrder)) {
      next.sortOrder = Math.trunc(patch.sortOrder);
    }

    if (Array.isArray(patch.pageOrderIds)) {
      const byId = new Map(next.pages.map((p) => [p.id, p]));
      const reordered: FreeBookPageSummary[] = [];
      for (const pid of patch.pageOrderIds) {
        const found = byId.get(pid);
        if (found) {
          reordered.push(found);
          byId.delete(pid);
        }
      }
      for (const leftover of byId.values()) {
        reordered.push(leftover);
      }
      next.pages = reordered.map((p, idx) => ({ ...p, sortOrder: idx }));
    }

    if (patch.coverPageId !== undefined) {
      if (patch.coverPageId === null) {
        next.coverPageId = next.pages[0]?.id ?? null;
      } else if (next.pages.some((p) => p.id === patch.coverPageId)) {
        next.coverPageId = patch.coverPageId;
      } else {
        throw new FreeBooksError(
          'La pagina selezionata come copertina non esiste in questo libro.',
          400,
          'invalid_cover_page'
        );
      }
    }

    await this.store.saveBook(next);
    this.invalidateCaches(bookId);
    return toAdminDto(next);
  }

  async deleteBook(bookId: string): Promise<void> {
    await this.ensureSeeded();
    const deleted = await this.store.deleteBook(bookId);
    if (!deleted) {
      throw new FreeBooksError('Libro non trovato.', 404, 'book_not_found');
    }
    this.invalidateCaches(bookId);
  }

  private async resolvePhotoInputBuffer(input: {
    fileBuffer?: Buffer;
    fileMimeType?: string;
    dataUrl?: string;
    sourceId?: string;
    requireMediaValidator?: boolean;
  }): Promise<{
    rawBytes: Buffer;
    declaredMime: VerifiedImageMime;
    suggestedCategory?: LandingExampleCategory;
  }> {
    if (input.fileBuffer && input.fileBuffer.length > 0) {
      const verified = this.mediaValidator.validate(
        input.fileBuffer,
        input.fileMimeType
      );
      return { rawBytes: input.fileBuffer, declaredMime: verified.mimeType };
    }

    if (input.dataUrl) {
      const decoded = decodeRasterDataUrl(input.dataUrl);
      if (!decoded) {
        throw new FreeBooksError(
          'Foto originale non valida.',
          400,
          'invalid_photo_data_url'
        );
      }
      if (input.requireMediaValidator) {
        const verified = this.mediaValidator.validate(decoded);
        return { rawBytes: decoded, declaredMime: verified.mimeType };
      }
      const meta = await sharp(decoded).metadata().catch(() => null);
      if (!meta?.width || !meta?.height || meta.width < 64 || meta.height < 64) {
        throw new FreeBooksError(
          'Immagine originale troppo piccola o danneggiata.',
          400,
          'invalid_photo_data_url'
        );
      }
      const normalizedMime: VerifiedImageMime =
        meta.format === 'png'
          ? 'image/png'
          : meta.format === 'jpeg'
            ? 'image/jpeg'
            : meta.format === 'heif'
              ? 'image/avif'
              : 'image/webp';
      return {
        rawBytes: decoded,
        declaredMime: normalizedMime,
      };
    }

    if (input.sourceId?.startsWith('example_photo::')) {
      const filename = input.sourceId.slice('example_photo::'.length);
      const validExample = BUNDLED_EXAMPLES.find(
        (ex) => ex.photoFilename === path.basename(filename)
      );
      if (!validExample) {
        throw new FreeBooksError(
          'Foto di esempio non trovata.',
          404,
          'source_not_found'
        );
      }
      const fullPath = this.resolveExampleFilePath(validExample.photoFilename);
      const rawBytes = fs.readFileSync(fullPath);
      const verified = this.mediaValidator.validate(rawBytes, 'image/jpeg');
      return {
        rawBytes,
        declaredMime: verified.mimeType,
        suggestedCategory: validExample.category,
      };
    }

    if (input.sourceId?.startsWith('dataset_photo::')) {
      const parts = input.sourceId.split('::');
      const datasetId = parts[1];
      const itemId = parts[2];
      if (!datasetId || !itemId || !this.promptEvalService) {
        throw new FreeBooksError(
          'Elemento dataset non trovato.',
          404,
          'source_not_found'
        );
      }
      const loaded = await this.promptEvalService.loadDatasetItemBytes(
        datasetId,
        itemId
      );
      if (!loaded) {
        throw new FreeBooksError(
          'Immagine dataset non trovata.',
          404,
          'source_not_found'
        );
      }
      const rawBytes = Buffer.from(loaded.bytes);
      const verified = this.mediaValidator.validate(rawBytes, loaded.mimeType);
      return { rawBytes, declaredMime: verified.mimeType };
    }

    if (input.sourceId?.startsWith('eval_input::')) {
      const parts = input.sourceId.split('::');
      const runId = parts[1];
      const itemId = parts[2];
      if (!runId || !itemId || !this.promptEvalService) {
        throw new FreeBooksError(
          'Foto di input del Prompt Lab non trovata.',
          404,
          'source_not_found'
        );
      }
      const runDetail = await this.promptEvalService
        .getRun(runId)
        .catch(() => null);
      const item = runDetail?.items.find((entry) => entry.id === itemId);
      if (!item?.inputThumbnailDataUrl) {
        throw new FreeBooksError(
          'Anteprima foto del Prompt Lab non disponibile.',
          404,
          'source_not_found'
        );
      }
      const decoded = decodeRasterDataUrl(item.inputThumbnailDataUrl);
      if (!decoded) {
        throw new FreeBooksError(
          'Anteprima foto del Prompt Lab non valida.',
          400,
          'invalid_source_image'
        );
      }
      return { rawBytes: decoded, declaredMime: 'image/jpeg' };
    }

    throw new FreeBooksError(
      'Carica una foto o seleziona una sorgente valida.',
      400,
      'missing_photo'
    );
  }

  private async resolveDrawingInputBuffer(input: {
    fileBuffer?: Buffer;
    fileMimeType?: string;
    dataUrl?: string;
    sourceId?: string;
    explicitMode?: ColoringStyleMode;
    explicitThemeId?: ThemeId;
    explicitAgeGroup?: ColoringAgeGroup;
  }): Promise<{
    rawBytes: Buffer;
    mode: ColoringStyleMode;
    themeId?: ThemeId;
    ageGroup?: ColoringAgeGroup;
  }> {
    let inferredMode: ColoringStyleMode =
      input.explicitMode && isColoringStyleMode(input.explicitMode)
        ? input.explicitMode
        : 'fedele';
    let inferredTheme: ThemeId | undefined =
      inferredMode === 'creativa' &&
      input.explicitThemeId &&
      isAllowedThemeId(input.explicitThemeId)
        ? input.explicitThemeId
        : undefined;
    let inferredAge: ColoringAgeGroup | undefined =
      inferredMode === 'creativa' &&
      input.explicitAgeGroup &&
      isColoringAgeGroup(input.explicitAgeGroup)
        ? input.explicitAgeGroup
        : undefined;

    if (input.fileBuffer && input.fileBuffer.length > 0) {
      this.mediaValidator.validate(input.fileBuffer, input.fileMimeType);
      return {
        rawBytes: input.fileBuffer,
        mode: inferredMode,
        themeId: inferredTheme,
        ageGroup: inferredAge,
      };
    }

    if (input.dataUrl) {
      const decoded = decodeRasterDataUrl(input.dataUrl);
      if (!decoded) {
        throw new FreeBooksError(
          'Disegno da salvare non valido.',
          400,
          'invalid_drawing_data_url'
        );
      }
      return {
        rawBytes: decoded,
        mode: inferredMode,
        themeId: inferredTheme,
        ageGroup: inferredAge,
      };
    }

    if (input.sourceId?.startsWith('example_drawing::')) {
      const filename = path.basename(
        input.sourceId.slice('example_drawing::'.length)
      );
      const matchExample = BUNDLED_EXAMPLES.find(
        (ex) =>
          ex.faithfulFilename === filename || ex.creativeFilename === filename
      );
      if (!matchExample) {
        throw new FreeBooksError(
          'Disegno di esempio non trovato.',
          404,
          'source_not_found'
        );
      }
      const fullPath = this.resolveExampleFilePath(filename);
      const rawBytes = fs.readFileSync(fullPath);
      if (matchExample.creativeFilename === filename) {
        inferredMode = 'creativa';
        inferredTheme = inferredTheme ?? matchExample.themeId;
        inferredAge = inferredAge ?? '3-4';
      } else {
        inferredMode = 'fedele';
        inferredTheme = undefined;
        inferredAge = undefined;
      }
      return {
        rawBytes,
        mode: inferredMode,
        themeId: inferredTheme,
        ageGroup: inferredAge,
      };
    }

    if (input.sourceId?.startsWith('eval_output::')) {
      const [, runId, itemId] = input.sourceId.split('::');
      if (!runId || !itemId || !this.promptEvalService) {
        throw new FreeBooksError(
          'Risultato Prompt Lab non trovato.',
          404,
          'source_not_found'
        );
      }
      const runDetail = await this.promptEvalService
        .getRun(runId)
        .catch(() => null);
      const item = runDetail?.items.find((entry) => entry.id === itemId);
      if (!item?.outputImageDataUrl) {
        throw new FreeBooksError(
          'Disegno generato nel Prompt Lab non disponibile.',
          404,
          'source_not_found'
        );
      }
      const decoded = decodeRasterDataUrl(item.outputImageDataUrl);
      if (!decoded) {
        throw new FreeBooksError(
          'Disegno generato nel Prompt Lab non valido.',
          400,
          'invalid_source_image'
        );
      }
      const evalMeta = parseEvalMetadata(runDetail?.promptParams);
      if (!input.explicitMode) {
        inferredMode = evalMeta.mode;
        inferredTheme = evalMeta.themeId;
        inferredAge = evalMeta.ageGroup;
      }
      return {
        rawBytes: decoded,
        mode: inferredMode,
        themeId: inferredTheme,
        ageGroup: inferredAge,
      };
    }

    throw new FreeBooksError(
      'Seleziona o genera un disegno prima di salvare.',
      400,
      'missing_drawing'
    );
  }

  async transformPhotoForAdmin(
    input: AdminTransformPhotoInput
  ): Promise<AdminTransformPhotoPreviewResponse> {
    if (!isColoringStyleMode(input.mode)) {
      throw new FreeBooksError('Modalità non valida.', 400, 'invalid_mode');
    }

    let themeId: ThemeId | undefined;
    let ageGroup: ColoringAgeGroup | undefined;
    if (input.mode === 'creativa') {
      if (!input.themeId || !isAllowedThemeId(input.themeId)) {
        throw new FreeBooksError(
          'Seleziona un tema valido per la modalità creativa.',
          400,
          'invalid_theme'
        );
      }
      themeId = input.themeId;
      ageGroup =
        input.ageGroup && isColoringAgeGroup(input.ageGroup)
          ? input.ageGroup
          : DEFAULT_AGE_GROUP;
    }

    const { rawBytes, declaredMime } = await this.resolvePhotoInputBuffer({
      fileBuffer: input.photoBuffer,
      fileMimeType: input.photoMimeType,
      sourceId: input.sourceId,
      requireMediaValidator: true,
    });

    const prepared = await this.mediaValidator.prepareForAi(
      rawBytes,
      declaredMime
    );

    const provider = this.providers.getProvider(input.providerId);
    const result = await provider.generateColoringPage({
      imageBuffer: prepared.buffer,
      mimeType: prepared.mimeType,
      mode: input.mode,
      themeId,
      ageGroup,
      promptVersionOverride: input.promptVersion || undefined,
    });

    if (input.actorUid && this.telemetryService) {
      void this.telemetryService
        .recordCreatorGeneration({
          adminUid: input.actorUid,
          themeId:
            input.mode === 'creativa' && themeId ? themeId : 'fedele',
          telemetry: {
            provider: result.provider,
            model: result.model,
            promptVersion: result.promptVersion,
            outputFormat: result.outputFormat,
            latencyMs: result.latencyMs,
            ...result.usage,
          },
        })
        .catch((err) => {
          console.warn('[FREE_BOOKS] Telemetry write failed:', err);
        });
    }

    const rawOutBuf = decodeRasterDataUrl(result.imageDataUrl);
    if (!rawOutBuf) {
      throw new FreeBooksError(
        'Il modello non ha restituito un disegno raster valido.',
        502,
        'invalid_ai_output'
      );
    }

    const [normalized, preparedPhoto] = await Promise.all([
      this.prepareStoredDrawing(rawOutBuf),
      this.prepareStoredColorPhoto(prepared.buffer),
    ]);

    return {
      drawingDataUrl: normalized.drawingDataUrl,
      previewDataUrl: normalized.previewDataUrl,
      preparedPhotoDataUrl: preparedPhoto.photoDataUrl,
      photoPreviewDataUrl: preparedPhoto.previewDataUrl,
      mode: input.mode,
      ...(themeId ? { themeId } : {}),
      ...(ageGroup ? { ageGroup } : {}),
      promptVersion: result.promptVersion,
      provider: result.provider as ProviderId,
      model: result.model,
      estimatedCostUsd: result.usage.estimatedCostUsd,
    };
  }

  async addPageToBook(
    bookId: string,
    input: AdminAddFreeBookPageInput
  ): Promise<FreeBookAdminDto> {
    await this.ensureSeeded();
    const book = await this.store.getBook(bookId);
    if (!book) {
      throw new FreeBooksError('Libro non trovato.', 404, 'book_not_found');
    }

    if (book.pages.length >= MAX_FREE_BOOK_PAGES) {
      throw new FreeBooksError(
        `Ogni libro gratuito può contenere al massimo ${MAX_FREE_BOOK_PAGES} pagine.`,
        400,
        'max_pages_reached'
      );
    }

    const title =
      String(input.title ?? '').trim().slice(0, 80) || 'Disegno da colorare';

    const resolved = await this.resolveDrawingInputBuffer({
      fileBuffer: input.uploadedDrawingBuffer,
      fileMimeType: input.uploadedDrawingMimeType,
      dataUrl: input.drawingDataUrl,
      sourceId: input.sourceId,
      explicitMode: input.mode,
      explicitThemeId: input.themeId,
      explicitAgeGroup: input.ageGroup,
    });

    const { drawingDataUrl, previewDataUrl } = await this.prepareStoredDrawing(
      resolved.rawBytes
    );

    const nowMs = this.now();
    const pageId = `page_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    await this.store.savePageDrawingDataUrl(
      book.id,
      pageId,
      drawingDataUrl,
      nowMs
    );

    const newPage: FreeBookPageSummary = {
      id: pageId,
      title,
      sortOrder: book.pages.length,
      mode: resolved.mode,
      ...(resolved.mode === 'creativa' && resolved.themeId
        ? { themeId: resolved.themeId }
        : {}),
      ...(resolved.mode === 'creativa' && resolved.ageGroup
        ? { ageGroup: resolved.ageGroup }
        : {}),
      previewDataUrl,
    };

    const nextBook: StoredFreeBookRecord = {
      ...book,
      pages: [...book.pages, newPage],
      coverPageId:
        input.setAsCover || !book.coverPageId ? pageId : book.coverPageId,
      updatedAtMs: nowMs,
    };

    await this.store.saveBook(nextBook);
    this.invalidateCaches(bookId);
    return toAdminDto(nextBook);
  }

  async updatePage(
    bookId: string,
    pageId: string,
    patch: UpdateFreeBookPageRequest
  ): Promise<FreeBookAdminDto> {
    await this.ensureSeeded();
    const book = await this.store.getBook(bookId);
    if (!book) {
      throw new FreeBooksError('Libro non trovato.', 404, 'book_not_found');
    }
    const idx = book.pages.findIndex((p) => p.id === pageId);
    if (idx === -1) {
      throw new FreeBooksError('Pagina non trovata.', 404, 'page_not_found');
    }
    const title = String(patch.title ?? '').trim().slice(0, 80);
    if (!title) {
      throw new FreeBooksError(
        'Inserisci un titolo valido per la pagina.',
        400,
        'invalid_page_title'
      );
    }

    const nextPages = book.pages.map((p, i) => (i === idx ? { ...p, title } : p));
    const nextBook: StoredFreeBookRecord = {
      ...book,
      pages: nextPages,
      updatedAtMs: this.now(),
    };
    await this.store.saveBook(nextBook);
    this.invalidateCaches(bookId);
    return toAdminDto(nextBook);
  }

  async deletePage(bookId: string, pageId: string): Promise<FreeBookAdminDto> {
    await this.ensureSeeded();
    const book = await this.store.getBook(bookId);
    if (!book) {
      throw new FreeBooksError('Libro non trovato.', 404, 'book_not_found');
    }
    const remaining = book.pages
      .filter((p) => p.id !== pageId)
      .map((p, idx) => ({ ...p, sortOrder: idx }));
    if (remaining.length === book.pages.length) {
      throw new FreeBooksError('Pagina non trovata.', 404, 'page_not_found');
    }

    await this.store.deletePageDrawing(bookId, pageId);

    const nextCoverPageId =
      book.coverPageId === pageId ? (remaining[0]?.id ?? null) : book.coverPageId;
    const nextPublished = remaining.length === 0 ? false : book.published;

    const nextBook: StoredFreeBookRecord = {
      ...book,
      pages: remaining,
      coverPageId: nextCoverPageId,
      published: nextPublished,
      updatedAtMs: this.now(),
    };

    await this.store.saveBook(nextBook);
    this.invalidateCaches(bookId);
    return toAdminDto(nextBook);
  }

  async listPublicLandingExamples(): Promise<LandingExamplePublicDto[]> {
    await this.ensureExamplesSeeded();
    const nowMs = this.now();
    if (this.publicExamplesCache && this.publicExamplesCache.expiresAt > nowMs) {
      return this.publicExamplesCache.examples;
    }

    const all = await this.store.listLandingExamples();
    const published = all
      .filter((item) => item.published && (item.hasFaithful || item.hasCreative))
      .map(toPublicExampleDto);

    this.publicExamplesCache = {
      expiresAt: nowMs + PUBLIC_CACHE_TTL_MS,
      examples: published,
    };
    return published;
  }

  async getPublicLandingExampleAsset(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<ExportedExampleAssetResult> {
    await this.ensureExamplesSeeded();
    const example = await this.store.getLandingExample(exampleId);
    if (!example || !example.published) {
      throw new FreeBooksError(
        'Esempio o immagine non disponibile.',
        404,
        'example_not_found'
      );
    }

    const cacheKey = `${example.id}:${slot}:${example.updatedAtMs}`;
    const cached = this.exampleAssetCache.get(cacheKey);
    if (cached) {
      return { webpBuffer: cached, mimeType: 'image/webp' };
    }

    const dataUrl = await this.store.getLandingExampleAssetDataUrl(
      exampleId,
      slot
    );
    if (!dataUrl) {
      throw new FreeBooksError(
        'Immagine esempio non trovata.',
        404,
        'example_asset_missing'
      );
    }

    const rawBuf = decodeRasterDataUrl(dataUrl);
    if (!rawBuf) {
      throw new FreeBooksError(
        'Formato immagine esempio non valido.',
        500,
        'invalid_stored_asset'
      );
    }

    const isWebp =
      rawBuf.length >= 12 &&
      rawBuf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      rawBuf.subarray(8, 12).toString('ascii') === 'WEBP';
    const webpBuffer = isWebp
      ? rawBuf
      : await sharp(rawBuf).webp({ quality: 84 }).toBuffer();

    if (this.exampleAssetCache.size >= MAX_EXAMPLE_ASSET_CACHE_ENTRIES) {
      const oldestKey = this.exampleAssetCache.keys().next().value;
      if (oldestKey) this.exampleAssetCache.delete(oldestKey);
    }
    this.exampleAssetCache.set(cacheKey, webpBuffer);

    return { webpBuffer, mimeType: 'image/webp' };
  }

  async listAdminLandingExamples(): Promise<LandingExampleAdminDto[]> {
    await this.ensureExamplesSeeded();
    const all = await this.store.listLandingExamples();
    return all.map(toAdminExampleDto);
  }

  async createLandingExample(
    input: AdminCreateLandingExampleInput,
    actorEmail: string
  ): Promise<LandingExampleAdminDto> {
    await this.ensureExamplesSeeded();
    const existing = await this.store.listLandingExamples();
    if (existing.length >= MAX_LANDING_EXAMPLES) {
      throw new FreeBooksError(
        `Limite massimo di ${MAX_LANDING_EXAMPLES} esempi sulla landing raggiunto.`,
        400,
        'max_examples_reached'
      );
    }

    const title = String(input.title ?? '').trim() || 'Esempio';
    if (title.length > 80) {
      throw new FreeBooksError(
        'Inserisci un titolo valido per l’esempio (max 80 caratteri).',
        400,
        'invalid_title'
      );
    }

    const categoryRaw = String(input.categoryLabel ?? '').trim() || 'Animali';
    if (!isLandingExampleCategory(categoryRaw)) {
      throw new FreeBooksError(
        'Seleziona una categoria valida (Animali, Giocattoli, Paesaggi o Persone).',
        400,
        'invalid_category'
      );
    }

    const hasFaithfulInput = Boolean(
      (input.faithfulFileBuffer && input.faithfulFileBuffer.length > 0) ||
        input.faithfulDataUrl ||
        input.faithfulSourceId
    );
    const hasCreativeInput = Boolean(
      (input.creativeFileBuffer && input.creativeFileBuffer.length > 0) ||
        input.creativeDataUrl ||
        input.creativeSourceId
    );
    if (!hasFaithfulInput && !hasCreativeInput) {
      throw new FreeBooksError(
        'Seleziona almeno un disegno da colorare (Fedele o Creativa) per l’esempio.',
        400,
        'missing_drawing'
      );
    }

    const hasPhotoInput = Boolean(
      (input.photoFileBuffer && input.photoFileBuffer.length > 0) ||
        input.photoDataUrl ||
        input.photoSourceId
    );
    if (!hasPhotoInput) {
      throw new FreeBooksError(
        'Un esempio sulla landing richiede sempre anche la foto originale.',
        400,
        'missing_photo'
      );
    }

    const photoResolved = await this.resolvePhotoInputBuffer({
      fileBuffer: input.photoFileBuffer,
      fileMimeType: input.photoFileMimeType,
      dataUrl: input.photoDataUrl,
      sourceId: input.photoSourceId,
    });
    const preparedPhoto = await this.prepareStoredColorPhoto(
      photoResolved.rawBytes
    );

    const nowMs = this.now();
    const id = `example_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    await this.store.saveLandingExampleAssetDataUrl(
      id,
      'photo',
      preparedPhoto.photoDataUrl,
      nowMs
    );

    let faithfulPreviewDataUrl: string | null = null;
    if (hasFaithfulInput) {
      const resolvedFaithful = await this.resolveDrawingInputBuffer({
        fileBuffer: input.faithfulFileBuffer,
        fileMimeType: input.faithfulFileMimeType,
        dataUrl: input.faithfulDataUrl,
        sourceId: input.faithfulSourceId,
        explicitMode: 'fedele',
      });
      const prep = await this.prepareStoredDrawing(resolvedFaithful.rawBytes);
      await this.store.saveLandingExampleAssetDataUrl(
        id,
        'faithful',
        prep.drawingDataUrl,
        nowMs
      );
      faithfulPreviewDataUrl = prep.previewDataUrl;
    }

    let creativePreviewDataUrl: string | null = null;
    let resolvedCreativeTheme: ThemeId | undefined =
      input.creativeThemeId && isAllowedThemeId(input.creativeThemeId)
        ? input.creativeThemeId
        : undefined;
    if (hasCreativeInput) {
      const resolvedCreative = await this.resolveDrawingInputBuffer({
        fileBuffer: input.creativeFileBuffer,
        fileMimeType: input.creativeFileMimeType,
        dataUrl: input.creativeDataUrl,
        sourceId: input.creativeSourceId,
        explicitMode: 'creativa',
        explicitThemeId: resolvedCreativeTheme,
      });
      const prep = await this.prepareStoredDrawing(resolvedCreative.rawBytes);
      await this.store.saveLandingExampleAssetDataUrl(
        id,
        'creative',
        prep.drawingDataUrl,
        nowMs
      );
      creativePreviewDataUrl = prep.previewDataUrl;
      resolvedCreativeTheme =
        resolvedCreativeTheme ?? resolvedCreative.themeId;
    }

    const maxSort = existing.reduce(
      (max, item) => Math.max(max, item.sortOrder),
      -1
    );

    const record: StoredLandingExampleRecord = {
      id,
      slug: slugifyTitle(title),
      title,
      categoryLabel: categoryRaw,
      ...(resolvedCreativeTheme ? { creativeThemeId: resolvedCreativeTheme } : {}),
      hasFaithful: hasFaithfulInput,
      hasCreative: hasCreativeInput,
      bundledPhotoSlug: null,
      bundledFaithfulSlug: null,
      bundledCreativeSlug: null,
      published: input.published !== false,
      sortOrder: maxSort + 1,
      photoPreviewDataUrl: preparedPhoto.previewDataUrl,
      faithfulPreviewDataUrl,
      creativePreviewDataUrl,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      createdByEmail: actorEmail,
    };

    await this.store.saveLandingExample(record);
    this.invalidateExamplesCaches(id);
    return toAdminExampleDto(record);
  }

  async updateLandingExample(
    exampleId: string,
    patch: AdminUpdateLandingExampleInput
  ): Promise<LandingExampleAdminDto> {
    await this.ensureExamplesSeeded();
    const existing = await this.store.getLandingExample(exampleId);
    if (!existing) {
      throw new FreeBooksError('Esempio non trovato.', 404, 'example_not_found');
    }

    if (patch.clearFaithful && patch.clearCreative) {
      throw new FreeBooksError(
        'Un esempio deve avere almeno un disegno da colorare (Fedele o Creativa).',
        400,
        'missing_drawing'
      );
    }

    const nowMs = this.now();
    const next: StoredLandingExampleRecord = {
      ...existing,
      updatedAtMs: nowMs,
    };

    if (patch.title !== undefined) {
      const title = patch.title.trim();
      if (!title || title.length > 80) {
        throw new FreeBooksError(
          'Il titolo deve avere tra 1 e 80 caratteri.',
          400,
          'invalid_title'
        );
      }
      next.title = title;
      next.slug = slugifyTitle(title);
    }

    if (patch.categoryLabel !== undefined) {
      if (!isLandingExampleCategory(patch.categoryLabel)) {
        throw new FreeBooksError(
          'Categoria non valida.',
          400,
          'invalid_category'
        );
      }
      next.categoryLabel = patch.categoryLabel;
    }

    if (patch.creativeThemeId !== undefined) {
      if (patch.creativeThemeId === null) {
        delete next.creativeThemeId;
      } else if (isAllowedThemeId(patch.creativeThemeId)) {
        next.creativeThemeId = patch.creativeThemeId;
      }
    }

    if (patch.sortOrder !== undefined && Number.isFinite(patch.sortOrder)) {
      next.sortOrder = Math.trunc(patch.sortOrder);
    }

    const hasPhotoUpdate = Boolean(
      (patch.photoFileBuffer && patch.photoFileBuffer.length > 0) ||
        patch.photoDataUrl ||
        patch.photoSourceId
    );
    if (hasPhotoUpdate) {
      const resolvedPhoto = await this.resolvePhotoInputBuffer({
        fileBuffer: patch.photoFileBuffer,
        fileMimeType: patch.photoFileMimeType,
        dataUrl: patch.photoDataUrl,
        sourceId: patch.photoSourceId,
      });
      const prepPhoto = await this.prepareStoredColorPhoto(
        resolvedPhoto.rawBytes
      );
      await this.store.saveLandingExampleAssetDataUrl(
        exampleId,
        'photo',
        prepPhoto.photoDataUrl,
        nowMs
      );
      next.photoPreviewDataUrl = prepPhoto.previewDataUrl;
      next.bundledPhotoSlug = null;
    }

    const hasFaithfulUpdate = Boolean(
      (patch.faithfulFileBuffer && patch.faithfulFileBuffer.length > 0) ||
        patch.faithfulDataUrl ||
        patch.faithfulSourceId
    );
    if (patch.clearFaithful && !hasFaithfulUpdate) {
      await this.store.deleteLandingExampleAsset(exampleId, 'faithful');
      next.hasFaithful = false;
      next.faithfulPreviewDataUrl = null;
      next.bundledFaithfulSlug = null;
    } else if (hasFaithfulUpdate) {
      const resolved = await this.resolveDrawingInputBuffer({
        fileBuffer: patch.faithfulFileBuffer,
        fileMimeType: patch.faithfulFileMimeType,
        dataUrl: patch.faithfulDataUrl,
        sourceId: patch.faithfulSourceId,
        explicitMode: 'fedele',
      });
      const prep = await this.prepareStoredDrawing(resolved.rawBytes);
      await this.store.saveLandingExampleAssetDataUrl(
        exampleId,
        'faithful',
        prep.drawingDataUrl,
        nowMs
      );
      next.hasFaithful = true;
      next.faithfulPreviewDataUrl = prep.previewDataUrl;
      next.bundledFaithfulSlug = null;
    }

    const hasCreativeUpdate = Boolean(
      (patch.creativeFileBuffer && patch.creativeFileBuffer.length > 0) ||
        patch.creativeDataUrl ||
        patch.creativeSourceId
    );
    if (patch.clearCreative && !hasCreativeUpdate) {
      await this.store.deleteLandingExampleAsset(exampleId, 'creative');
      next.hasCreative = false;
      next.creativePreviewDataUrl = null;
      next.bundledCreativeSlug = null;
    } else if (hasCreativeUpdate) {
      const resolved = await this.resolveDrawingInputBuffer({
        fileBuffer: patch.creativeFileBuffer,
        fileMimeType: patch.creativeFileMimeType,
        dataUrl: patch.creativeDataUrl,
        sourceId: patch.creativeSourceId,
        explicitMode: 'creativa',
        explicitThemeId: next.creativeThemeId,
      });
      const prep = await this.prepareStoredDrawing(resolved.rawBytes);
      await this.store.saveLandingExampleAssetDataUrl(
        exampleId,
        'creative',
        prep.drawingDataUrl,
        nowMs
      );
      next.hasCreative = true;
      next.creativePreviewDataUrl = prep.previewDataUrl;
      next.bundledCreativeSlug = null;
      if (!next.creativeThemeId && resolved.themeId) {
        next.creativeThemeId = resolved.themeId;
      }
    }

    if (!next.hasFaithful && !next.hasCreative) {
      throw new FreeBooksError(
        'Un esempio deve mantenere almeno un disegno da colorare (Fedele o Creativa).',
        400,
        'missing_drawing'
      );
    }

    if (patch.published !== undefined) {
      next.published = Boolean(patch.published);
    }

    await this.store.saveLandingExample(next);
    this.invalidateExamplesCaches(exampleId);
    return toAdminExampleDto(next);
  }

  async deleteLandingExample(exampleId: string): Promise<void> {
    await this.ensureExamplesSeeded();
    const deleted = await this.store.deleteLandingExample(exampleId);
    if (!deleted) {
      throw new FreeBooksError('Esempio non trovato.', 404, 'example_not_found');
    }
    this.invalidateExamplesCaches(exampleId);
  }

  async getAdminLandingExampleAssetBuffer(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<Buffer> {
    await this.ensureExamplesSeeded();
    const example = await this.store.getLandingExample(exampleId);
    if (!example) {
      throw new FreeBooksError('Esempio non trovato.', 404, 'example_not_found');
    }
    const dataUrl = await this.store.getLandingExampleAssetDataUrl(
      exampleId,
      slot
    );
    if (!dataUrl) {
      throw new FreeBooksError(
        'Immagine esempio non trovata.',
        404,
        'example_asset_missing'
      );
    }
    const rawBuf = decodeRasterDataUrl(dataUrl);
    if (!rawBuf) {
      throw new FreeBooksError(
        'Formato immagine esempio non valido.',
        500,
        'invalid_stored_asset'
      );
    }
    return rawBuf;
  }

  async getAdminBookPageAssetBuffer(
    bookId: string,
    pageId: string
  ): Promise<Buffer> {
    await this.ensureSeeded();
    const book = await this.store.getBook(bookId);
    if (!book || !book.pages.some((p) => p.id === pageId)) {
      throw new FreeBooksError(
        'Pagina del libro non trovata.',
        404,
        'page_not_found'
      );
    }
    const dataUrl = await this.store.getPageDrawingDataUrl(book.id, pageId);
    if (!dataUrl) {
      throw new FreeBooksError(
        'Disegno della pagina non disponibile.',
        404,
        'page_asset_missing'
      );
    }
    const rawBuf = decodeRasterDataUrl(dataUrl);
    if (!rawBuf) {
      throw new FreeBooksError(
        'Formato immagine pagina non valido.',
        500,
        'invalid_stored_asset'
      );
    }
    return rawBuf;
  }

  async loadAdminSourceImageBuffer(sourceId: string): Promise<Buffer> {
    if (
      sourceId.startsWith('example_photo::') ||
      sourceId.startsWith('dataset_photo::') ||
      sourceId.startsWith('eval_input::')
    ) {
      const resolved = await this.resolvePhotoInputBuffer({ sourceId });
      return resolved.rawBytes;
    }
    if (
      sourceId.startsWith('example_drawing::') ||
      sourceId.startsWith('eval_output::')
    ) {
      const resolved = await this.resolveDrawingInputBuffer({ sourceId });
      return resolved.rawBytes;
    }
    throw new FreeBooksError(
      'Sorgente immagine non trovata.',
      404,
      'source_not_found'
    );
  }
}
