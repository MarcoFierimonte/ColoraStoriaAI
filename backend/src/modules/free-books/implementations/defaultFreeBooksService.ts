import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { PromptEvalService } from '../../../../../packages/prompt-eval-backend/src/index.ts';
import {
  DEFAULT_AGE_GROUP,
  DEFAULT_FREE_BOOK_TARGET_PAGES,
  MAX_FREE_BOOK_PAGES,
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFreeBookAccentTone,
  type ColoringAgeGroup,
  type ColoringStyleMode,
  type FreeBookAccentTone,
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
  UpdateFreeBookPageRequest,
  UpdateFreeBookRequest,
} from '../../../../../shared/types/index.ts';
import type { AiProviderRegistry } from '../../ai-providers/index.ts';
import type { ServerMediaValidator } from '../../media-validation/index.ts';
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
  type AdminTransformPhotoInput,
  type ExportedFreePagePngResult,
  type FreeBookStore,
  type FreeBooksService,
  type StoredFreeBookRecord,
} from '../freeBooks.interface.ts';

const PUBLIC_CACHE_TTL_MS = 60_000;
const MAX_STORED_DATA_URL_CHARS = 620_000;
const MAX_BOOK_PDF_CACHE_ENTRIES = 8;

interface BundledExampleDef {
  id: string;
  label: string;
  themeId: ThemeId;
  photoFilename: string;
  faithfulFilename: string;
  creativeFilename: string;
}

const BUNDLED_EXAMPLES: readonly BundledExampleDef[] = [
  {
    id: 'cute-cat',
    label: 'Gattino',
    themeId: 'unicorni',
    photoFilename: 'cute-cat-photo.jpg',
    faithfulFilename: 'cute-cat-faithful.webp',
    creativeFilename: 'cute-cat-creative.webp',
  },
  {
    id: 'cute-dog',
    label: 'Cagnolino',
    themeId: 'pirati',
    photoFilename: 'cute-dog-photo.jpg',
    faithfulFilename: 'cute-dog-faithful.webp',
    creativeFilename: 'cute-dog-creative.webp',
  },
  {
    id: 'toy-boy',
    label: 'Giocattolo trenino',
    themeId: 'spazio',
    photoFilename: 'toy-boy-photo.jpg',
    faithfulFilename: 'toy-boy-faithful.webp',
    creativeFilename: 'toy-boy-creative.webp',
  },
  {
    id: 'doll-girl',
    label: 'Bambola',
    themeId: 'principessa',
    photoFilename: 'doll-girl-photo.jpg',
    faithfulFilename: 'doll-girl-faithful.webp',
    creativeFilename: 'doll-girl-creative.webp',
  },
  {
    id: 'mountain-landscape',
    label: 'Montagna con alberi',
    themeId: 'draghi',
    photoFilename: 'mountain-landscape-photo.jpg',
    faithfulFilename: 'mountain-landscape-faithful.webp',
    creativeFilename: 'mountain-landscape-creative.webp',
  },
  {
    id: 'toddler-playing',
    label: 'Bimbo che gioca',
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
  private publicCache: { expiresAt: number; books: FreeBookPublicDto[] } | null =
    null;
  private readonly bookPdfCache = new Map<string, GeneratedBookPrintPdfResult>();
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
      filename: `colorastoria-${book.slug}-pagina-${pageIndex + 1}-${layout}.pdf`,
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
      filename: `colorastoria-${book.slug}-pagina-${pageIndex + 1}.png`,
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

    if (this.examplesDir && fs.existsSync(this.examplesDir)) {
      for (const ex of BUNDLED_EXAMPLES) {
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
          });
        }

        const photoPath = path.join(this.examplesDir, ex.photoFilename);
        if (fs.existsSync(photoPath)) {
          const sourceId = `example_photo::${ex.photoFilename}`;
          let previewDataUrl = this.sourceThumbCache.get(sourceId);
          if (!previewDataUrl) {
            previewDataUrl = await this.makeCompactThumbnail(
              fs.readFileSync(photoPath),
              'jpeg'
            );
            this.sourceThumbCache.set(sourceId, previewDataUrl);
          }
          transformablePhotos.push({
            sourceKind: 'example_photo',
            sourceId,
            label: ex.label,
            groupLabel: 'Foto esempi dell’app',
            previewDataUrl,
            suggestedMode: 'creativa',
            suggestedThemeId: ex.themeId,
            suggestedAgeGroup: '3-4',
          });
        }
      }
    }

    if (this.promptEvalService) {
      try {
        const runs = await this.promptEvalService.listRuns(10);
        const usableRuns = runs
          .filter((r) => r.modality === 'image' && r.completedItems > 0)
          .slice(0, 5);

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
            readyDrawings.push({
              sourceKind: 'eval_output',
              sourceId,
              label: item.inputName.replace(/\.[^.]+$/, ''),
              groupLabel: `Prompt Lab · ${detail.title}`,
              previewDataUrl,
              suggestedMode: meta.mode,
              ...(meta.themeId ? { suggestedThemeId: meta.themeId } : {}),
              ...(meta.ageGroup ? { suggestedAgeGroup: meta.ageGroup } : {}),
            });
          }
        }
      } catch (err) {
        console.warn('[FREE_BOOKS] Failed loading Prompt Lab runs:', err);
      }

      try {
        const datasets = await this.promptEvalService.listDatasets();
        for (const dsSummary of datasets) {
          const dsDetail = await this.promptEvalService
            .getDataset(dsSummary.id)
            .catch(() => null);
          if (!dsDetail) continue;
          for (const item of dsDetail.items) {
            let previewDataUrl = item.thumbnailDataUrl;
            if (!previewDataUrl) {
              const sourceKey = `dataset_photo::${dsDetail.id}::${item.id}`;
              previewDataUrl = this.sourceThumbCache.get(sourceKey);
              if (!previewDataUrl) {
                const loaded = await this.promptEvalService
                  .loadDatasetItemBytes(dsDetail.id, item.id)
                  .catch(() => null);
                if (loaded) {
                  previewDataUrl = await this.makeCompactThumbnail(
                    Buffer.from(loaded.bytes),
                    'jpeg'
                  );
                  this.sourceThumbCache.set(sourceKey, previewDataUrl);
                }
              }
            }
            transformablePhotos.push({
              sourceKind: 'dataset_photo',
              sourceId: `dataset_photo::${dsDetail.id}::${item.id}`,
              label: item.name,
              groupLabel: `Dataset · ${dsDetail.name}`,
              previewDataUrl,
            });
          }
        }
      } catch (err) {
        console.warn('[FREE_BOOKS] Failed loading datasets:', err);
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

    let rawBytes: Buffer;
    let declaredMime = input.photoMimeType ?? 'image/jpeg';

    if (input.photoBuffer && input.photoBuffer.length > 0) {
      rawBytes = input.photoBuffer;
    } else if (input.sourceId?.startsWith('example_photo::')) {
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
      rawBytes = fs.readFileSync(fullPath);
      declaredMime = 'image/jpeg';
    } else if (input.sourceId?.startsWith('dataset_photo::')) {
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
      rawBytes = Buffer.from(loaded.bytes);
      declaredMime = loaded.mimeType;
    } else {
      throw new FreeBooksError(
        'Carica una foto o seleziona una sorgente da trasformare.',
        400,
        'missing_photo'
      );
    }

    const verified = this.mediaValidator.validate(rawBytes, declaredMime);
    const prepared = await this.mediaValidator.prepareForAi(
      rawBytes,
      verified.mimeType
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

    const normalized = await this.prepareStoredDrawing(rawOutBuf);

    return {
      drawingDataUrl: normalized.drawingDataUrl,
      previewDataUrl: normalized.previewDataUrl,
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

    const title = String(input.title ?? '').trim().slice(0, 80);
    if (!title) {
      throw new FreeBooksError(
        'Inserisci un titolo per la pagina.',
        400,
        'invalid_page_title'
      );
    }

    let rawDrawingBuf: Buffer;
    let inferredMode: ColoringStyleMode =
      input.mode && isColoringStyleMode(input.mode) ? input.mode : 'fedele';
    let inferredTheme: ThemeId | undefined =
      inferredMode === 'creativa' &&
      input.themeId &&
      isAllowedThemeId(input.themeId)
        ? input.themeId
        : undefined;
    let inferredAge: ColoringAgeGroup | undefined =
      inferredMode === 'creativa' &&
      input.ageGroup &&
      isColoringAgeGroup(input.ageGroup)
        ? input.ageGroup
        : undefined;

    if (input.uploadedDrawingBuffer && input.uploadedDrawingBuffer.length > 0) {
      const verified = this.mediaValidator.validate(
        input.uploadedDrawingBuffer,
        input.uploadedDrawingMimeType
      );
      void verified;
      rawDrawingBuf = input.uploadedDrawingBuffer;
    } else if (input.drawingDataUrl) {
      const decoded = decodeRasterDataUrl(input.drawingDataUrl);
      if (!decoded) {
        throw new FreeBooksError(
          'Disegno da salvare non valido.',
          400,
          'invalid_drawing_data_url'
        );
      }
      rawDrawingBuf = decoded;
    } else if (input.sourceId?.startsWith('example_drawing::')) {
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
      rawDrawingBuf = fs.readFileSync(fullPath);
      if (matchExample.creativeFilename === filename) {
        inferredMode = 'creativa';
        inferredTheme = inferredTheme ?? matchExample.themeId;
        inferredAge = inferredAge ?? '3-4';
      } else {
        inferredMode = 'fedele';
        inferredTheme = undefined;
        inferredAge = undefined;
      }
    } else if (input.sourceId?.startsWith('eval_output::')) {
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
      rawDrawingBuf = decoded;
      const evalMeta = parseEvalMetadata(runDetail?.promptParams);
      if (!input.mode) {
        inferredMode = evalMeta.mode;
        inferredTheme = evalMeta.themeId;
        inferredAge = evalMeta.ageGroup;
      }
    } else {
      throw new FreeBooksError(
        'Seleziona o genera un disegno prima di salvare la pagina.',
        400,
        'missing_drawing'
      );
    }

    const { drawingDataUrl, previewDataUrl } =
      await this.prepareStoredDrawing(rawDrawingBuf);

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
      mode: inferredMode,
      ...(inferredMode === 'creativa' && inferredTheme
        ? { themeId: inferredTheme }
        : {}),
      ...(inferredMode === 'creativa' && inferredAge
        ? { ageGroup: inferredAge }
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
}
