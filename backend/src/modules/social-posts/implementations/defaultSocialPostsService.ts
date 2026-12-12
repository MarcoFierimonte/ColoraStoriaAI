import crypto from 'node:crypto';
import sharp from 'sharp';
import {
  PINTEREST_SEO_BOARDS,
  SOCIAL_BOARD_MAX_LENGTH,
  SOCIAL_NOTES_MAX_LENGTH,
  SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH,
  SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
  SOCIAL_SEO_TITLE_MAX_LENGTH,
  SOCIAL_URL_MAX_LENGTH,
  isSocialPostChannel,
  isSocialPostKind,
  isSocialPostSourceKind,
  isSocialPostStatus,
} from '../../../../../shared/config/index.ts';
import type {
  AdminSocialSourcesResponse,
  ColoringStyleMode,
  GenerateSocialCopyResponse,
  LandingExampleCategory,
  RegenerateSocialCopyRequest,
  SocialPostDetailDto,
  SocialPostKind,
  SocialPostSourceItem,
  SocialPostStatus,
  SocialPostSummaryDto,
  ThemeId,
  UpdateSocialPostRequest,
} from '../../../../../shared/types/index.ts';
import type { FreeBooksService } from '../../free-books/index.ts';
import type { ServerMediaValidator } from '../../media-validation/index.ts';
import {
  SocialPostsError,
  type CreateSocialPostServiceInput,
  type ExportedSocialPinImageResult,
  type SocialCopyGenerator,
  type SocialPinComposer,
  type SocialPostStore,
  type SocialPostsService,
  type StoredSocialPostRecord,
} from '../socialPosts.interface.ts';

const DEFAULT_PUBLIC_BASE_URL = 'https://coloraricordi.it';
const DEFAULT_BRAND_DOMAIN = 'coloraricordi.it';
const MAX_SOURCE_ASSET_DATA_URL_CHARS = 580_000;

function normalizeBaseUrl(raw?: string): string {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return DEFAULT_PUBLIC_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed.replace(/\/+$/, '');
    }
  } catch {
    // Fallback to canonical domain when APP_BASE_URL is invalid.
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

function deriveBrandDomain(baseUrl: string): string {
  try {
    const host = new URL(baseUrl).hostname.toLowerCase().replace(/^www\./, '');
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app')
    ) {
      return DEFAULT_BRAND_DOMAIN;
    }
    return host;
  } catch {
    return DEFAULT_BRAND_DOMAIN;
  }
}

function buildDestinationUrl(baseUrl: string, kind: SocialPostKind): string {
  return kind === 'before_after'
    ? `${baseUrl}/?utm_source=pinterest&utm_medium=social&utm_campaign=prima-dopo#crea`
    : `${baseUrl}/?utm_source=pinterest&utm_medium=social&utm_campaign=disegni-gratis#libri-gratuiti`;
}

function hasPersonHint(title: string, category?: LandingExampleCategory): boolean {
  if (category === 'Persone') return true;
  return /\b(bimbo|bimb[oa]|bambin[oa]|toddler|persona|ritratto)\b/i.test(title);
}

function decodeDataUrl(dataUrl: string): Buffer | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  const buf = Buffer.from(match[2], 'base64');
  return buf.length > 0 ? buf : null;
}

function slugifyFilenamePart(raw: string): string {
  const slug = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'coloraricordi-pin';
}

function validateHttpUrl(
  raw: string,
  fieldLabel: string
): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > SOCIAL_URL_MAX_LENGTH) {
    throw new SocialPostsError(
      `${fieldLabel} non valido (max ${SOCIAL_URL_MAX_LENGTH} caratteri).`,
      400,
      'invalid_url'
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SocialPostsError(
      `${fieldLabel} deve iniziare con http:// o https://.`,
      400,
      'invalid_url'
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SocialPostsError(
      `${fieldLabel} deve usare protocollo http o https.`,
      400,
      'invalid_url'
    );
  }
  return trimmed;
}

function toSummaryDto(record: StoredSocialPostRecord): SocialPostSummaryDto {
  return {
    id: record.id,
    channel: record.channel,
    kind: record.kind,
    status: record.status,
    sourceKind: record.sourceKind,
    sourceId: record.sourceId,
    sourceLabel: record.sourceLabel,
    overlayHeadline: record.overlayHeadline,
    seoTitle: record.seoTitle,
    seoDescription: record.seoDescription,
    suggestedBoard: record.suggestedBoard,
    keywords: [...record.keywords],
    destinationUrl: record.destinationUrl,
    privacyConfirmed: record.privacyConfirmed,
    copySource: record.copySource,
    copyModel: record.copyModel,
    pinWidth: record.pinWidth,
    pinHeight: record.pinHeight,
    pinMimeType: record.pinMimeType,
    thumbnailDataUrl: record.thumbnailDataUrl,
    publishedUrl: record.publishedUrl,
    publishedAtMs: record.publishedAtMs,
    createdAtMs: record.createdAtMs,
    updatedAtMs: record.updatedAtMs,
    createdByEmail: record.createdByEmail,
  };
}

function toDetailDto(
  record: StoredSocialPostRecord,
  previewDataUrl: string | null
): SocialPostDetailDto {
  return {
    ...toSummaryDto(record),
    previewDataUrl: previewDataUrl ?? record.thumbnailDataUrl,
    pinImageEndpoint: `/api/admin/social-posts/${encodeURIComponent(record.id)}/pin-image`,
  };
}

export interface DefaultSocialPostsServiceOptions {
  store: SocialPostStore;
  composer: SocialPinComposer;
  copyGenerator: SocialCopyGenerator;
  freeBooks: FreeBooksService;
  mediaValidator: ServerMediaValidator;
  appBaseUrl?: string;
  now?: () => number;
}

export class DefaultSocialPostsService implements SocialPostsService {
  private readonly store: SocialPostStore;
  private readonly composer: SocialPinComposer;
  private readonly copyGenerator: SocialCopyGenerator;
  private readonly freeBooks: FreeBooksService;
  private readonly mediaValidator: ServerMediaValidator;
  private readonly appBaseUrl: string;
  private readonly brandDomain: string;
  private readonly now: () => number;

  constructor(options: DefaultSocialPostsServiceOptions) {
    this.store = options.store;
    this.composer = options.composer;
    this.copyGenerator = options.copyGenerator;
    this.freeBooks = options.freeBooks;
    this.mediaValidator = options.mediaValidator;
    this.appBaseUrl = normalizeBaseUrl(options.appBaseUrl);
    this.brandDomain = deriveBrandDomain(this.appBaseUrl);
    this.now = options.now ?? (() => Date.now());
  }

  private async prepareCompactSourceAsset(
    buffer: Buffer,
    isDrawing: boolean
  ): Promise<string> {
    const base = isDrawing
      ? sharp(buffer).flatten({ background: '#ffffff' }).grayscale()
      : sharp(buffer).rotate();
    const passes = [
      { width: 960, height: 1200, quality: 80 },
      { width: 760, height: 960, quality: 72 },
    ];
    let dataUrl = '';
    for (const pass of passes) {
      const out = await base
        .clone()
        .resize({
          width: pass.width,
          height: pass.height,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: pass.quality })
        .toBuffer();
      dataUrl = `data:image/webp;base64,${out.toString('base64')}`;
      if (dataUrl.length <= MAX_SOURCE_ASSET_DATA_URL_CHARS) {
        break;
      }
    }
    return dataUrl;
  }

  async listSources(): Promise<AdminSocialSourcesResponse> {
    const [examples, books, freeBookSources] = await Promise.all([
      this.freeBooks.listAdminLandingExamples(),
      this.freeBooks.listAdminBooks(),
      this.freeBooks.listAdminSources(),
    ]);

    const landingExamples: SocialPostSourceItem[] = [];
    for (const ex of examples) {
      const personWarn = hasPersonHint(ex.title, ex.categoryLabel);
      if (ex.hasCreative) {
        landingExamples.push({
          sourceKind: 'landing_example',
          sourceId: `landing_example::${ex.id}::creative`,
          label: `${ex.title} (Creativa)`,
          groupLabel: `Esempi Landing · ${ex.categoryLabel}`,
          supportedKinds: ['before_after', 'free_drawing'],
          drawingPreviewDataUrl: ex.creativePreviewDataUrl,
          photoPreviewDataUrl: ex.photoPreviewDataUrl,
          categoryLabel: ex.categoryLabel,
          mode: 'creativa',
          ...(ex.creativeThemeId ? { themeId: ex.creativeThemeId } : {}),
          exampleId: ex.id,
          exampleSlot: 'creative',
          ...(personWarn ? { containsPersonWarning: true } : {}),
        });
      }
      if (ex.hasFaithful) {
        landingExamples.push({
          sourceKind: 'landing_example',
          sourceId: `landing_example::${ex.id}::faithful`,
          label: `${ex.title} (Fedele)`,
          groupLabel: `Esempi Landing · ${ex.categoryLabel}`,
          supportedKinds: ['before_after', 'free_drawing'],
          drawingPreviewDataUrl: ex.faithfulPreviewDataUrl,
          photoPreviewDataUrl: ex.photoPreviewDataUrl,
          categoryLabel: ex.categoryLabel,
          mode: 'fedele',
          exampleId: ex.id,
          exampleSlot: 'faithful',
          ...(personWarn ? { containsPersonWarning: true } : {}),
        });
      }
    }

    const freeBookPages: SocialPostSourceItem[] = [];
    for (const book of books) {
      for (const page of book.pages) {
        freeBookPages.push({
          sourceKind: 'free_book_page',
          sourceId: `free_book_page::${book.id}::${page.id}`,
          label: page.title,
          groupLabel: book.title,
          supportedKinds: ['free_drawing'],
          drawingPreviewDataUrl: page.previewDataUrl,
          mode: page.mode,
          ...(page.themeId ? { themeId: page.themeId } : {}),
          bookId: book.id,
          bookTitle: book.title,
          pageId: page.id,
        });
      }
    }

    const readyDrawings: SocialPostSourceItem[] = freeBookSources.readyDrawings.map(
      (item) => {
        const hasPhoto = Boolean(item.pairedPhotoSourceId);
        const personWarn = hasPersonHint(item.label, item.suggestedCategory);
        return {
          sourceKind: 'ready_drawing',
          sourceId: item.sourceId,
          label: item.label,
          groupLabel: item.groupLabel,
          supportedKinds: hasPhoto
            ? ['before_after', 'free_drawing']
            : ['free_drawing'],
          drawingPreviewDataUrl: item.previewDataUrl ?? null,
          ...(item.pairedPhotoPreviewDataUrl
            ? { photoPreviewDataUrl: item.pairedPhotoPreviewDataUrl }
            : {}),
          ...(item.suggestedCategory
            ? { categoryLabel: item.suggestedCategory }
            : {}),
          ...(item.suggestedMode ? { mode: item.suggestedMode } : {}),
          ...(item.suggestedThemeId ? { themeId: item.suggestedThemeId } : {}),
          ...(item.pairedPhotoSourceId
            ? { pairedPhotoSourceId: item.pairedPhotoSourceId }
            : {}),
          ...(personWarn ? { containsPersonWarning: true } : {}),
        };
      }
    );

    return {
      landingExamples,
      freeBookPages,
      readyDrawings,
      suggestedBoards: PINTEREST_SEO_BOARDS,
      defaultBaseUrl: this.appBaseUrl,
    };
  }

  async listPosts(status?: SocialPostStatus): Promise<SocialPostSummaryDto[]> {
    const records = await this.store.listPosts(status);
    return records.map(toSummaryDto);
  }

  async getPost(postId: string): Promise<SocialPostDetailDto> {
    const post = await this.store.getPost(postId);
    if (!post) {
      throw new SocialPostsError('Post social non trovato.', 404, 'post_not_found');
    }
    const previewAsset = await this.store.getAsset(post.id, 'preview');
    return toDetailDto(post, previewAsset?.dataUrl ?? null);
  }

  private async resolveSourceMedia(input: CreateSocialPostServiceInput): Promise<{
    sourceId: string | null;
    sourceLabel: string;
    subjectTitle: string;
    categoryLabel?: LandingExampleCategory;
    themeId?: ThemeId;
    mode?: ColoringStyleMode;
    bookTitle?: string;
    drawingBuffer: Buffer;
    photoBuffer?: Buffer;
  }> {
    let photoBuffer: Buffer | undefined;
    if (input.photoFileBuffer && input.photoFileBuffer.length > 0) {
      this.mediaValidator.validate(
        input.photoFileBuffer,
        input.photoFileMimeType
      );
      photoBuffer = input.photoFileBuffer;
    }

    if (input.sourceKind === 'custom_upload') {
      if (!input.drawingFileBuffer || input.drawingFileBuffer.length === 0) {
        throw new SocialPostsError(
          'Carica il disegno in bianco e nero per creare il Pin.',
          400,
          'missing_drawing'
        );
      }
      this.mediaValidator.validate(
        input.drawingFileBuffer,
        input.drawingFileMimeType
      );
      if (input.kind === 'before_after' && !photoBuffer) {
        throw new SocialPostsError(
          'Per il formato "Prima → Dopo" carica anche la foto originale.',
          400,
          'missing_photo'
        );
      }
      const subjectTitle =
        input.subjectTitle?.trim().slice(0, 80) || 'Disegno da colorare';
      return {
        sourceId: null,
        sourceLabel: subjectTitle,
        subjectTitle,
        drawingBuffer: input.drawingFileBuffer,
        ...(photoBuffer ? { photoBuffer } : {}),
      };
    }

    const sourceId = input.sourceId?.trim() ?? '';
    if (!sourceId) {
      throw new SocialPostsError(
        'Seleziona una sorgente valida prima di generare il Pin.',
        400,
        'missing_source'
      );
    }

    if (input.sourceKind === 'landing_example') {
      const parts = sourceId.split('::');
      const exampleId = parts[1];
      const slot = parts[2];
      if (
        parts[0] !== 'landing_example' ||
        !exampleId ||
        (slot !== 'faithful' && slot !== 'creative')
      ) {
        throw new SocialPostsError(
          'Identificativo esempio landing non valido.',
          400,
          'invalid_source_id'
        );
      }

      const examples = await this.freeBooks.listAdminLandingExamples();
      const ex = examples.find((item) => item.id === exampleId);
      if (!ex) {
        throw new SocialPostsError(
          'Esempio landing non trovato.',
          404,
          'source_not_found'
        );
      }

      const drawingBuffer =
        await this.freeBooks.getAdminLandingExampleAssetBuffer(exampleId, slot);
      if (input.kind === 'before_after' && !photoBuffer) {
        photoBuffer = await this.freeBooks.getAdminLandingExampleAssetBuffer(
          exampleId,
          'photo'
        );
      }

      const subjectTitle = input.subjectTitle?.trim().slice(0, 80) || ex.title;
      return {
        sourceId,
        sourceLabel: `${ex.title} (${slot === 'creative' ? 'Creativa' : 'Fedele'})`,
        subjectTitle,
        categoryLabel: ex.categoryLabel,
        mode: slot === 'creative' ? 'creativa' : 'fedele',
        ...(slot === 'creative' && ex.creativeThemeId
          ? { themeId: ex.creativeThemeId }
          : {}),
        drawingBuffer,
        ...(photoBuffer ? { photoBuffer } : {}),
      };
    }

    if (input.sourceKind === 'free_book_page') {
      if (input.kind === 'before_after' && !photoBuffer) {
        throw new SocialPostsError(
          'Le pagine dei Libri Gratuiti usano il formato "Disegno Gratuito" (oppure allega una foto originale).',
          400,
          'photo_required_for_before_after'
        );
      }
      const parts = sourceId.split('::');
      const bookId = parts[1];
      const pageId = parts[2];
      if (parts[0] !== 'free_book_page' || !bookId || !pageId) {
        throw new SocialPostsError(
          'Identificativo pagina libro gratuito non valido.',
          400,
          'invalid_source_id'
        );
      }

      const books = await this.freeBooks.listAdminBooks();
      const book = books.find((b) => b.id === bookId);
      const page = book?.pages.find((p) => p.id === pageId);
      if (!book || !page) {
        throw new SocialPostsError(
          'Pagina del libro gratuito non trovata.',
          404,
          'source_not_found'
        );
      }

      const drawingBuffer = await this.freeBooks.getAdminBookPageAssetBuffer(
        bookId,
        pageId
      );
      const subjectTitle =
        input.subjectTitle?.trim().slice(0, 80) || page.title;
      return {
        sourceId,
        sourceLabel: `${book.title} · ${page.title}`,
        subjectTitle,
        mode: page.mode,
        ...(page.themeId ? { themeId: page.themeId } : {}),
        bookTitle: book.title,
        drawingBuffer,
        ...(photoBuffer ? { photoBuffer } : {}),
      };
    }

    // ready_drawing
    const sources = await this.freeBooks.listAdminSources();
    const item = sources.readyDrawings.find((entry) => entry.sourceId === sourceId);
    if (!item) {
      throw new SocialPostsError(
        'Immagine disponibile non trovata.',
        404,
        'source_not_found'
      );
    }

    const drawingBuffer = await this.freeBooks.loadAdminSourceImageBuffer(sourceId);
    if (input.kind === 'before_after' && !photoBuffer) {
      if (!item.pairedPhotoSourceId) {
        throw new SocialPostsError(
          'Questo disegno non ha una foto originale abbinata: scegli "Disegno Gratuito" oppure carica la foto.',
          400,
          'missing_paired_photo'
        );
      }
      photoBuffer = await this.freeBooks.loadAdminSourceImageBuffer(
        item.pairedPhotoSourceId
      );
    }

    const subjectTitle =
      input.subjectTitle?.trim().slice(0, 80) ||
      item.label.replace(/\s+\([^)]+\)$/, '').trim() ||
      item.label;

    return {
      sourceId,
      sourceLabel: item.label,
      subjectTitle,
      ...(item.suggestedCategory ? { categoryLabel: item.suggestedCategory } : {}),
      ...(item.suggestedMode ? { mode: item.suggestedMode } : {}),
      ...(item.suggestedThemeId ? { themeId: item.suggestedThemeId } : {}),
      drawingBuffer,
      ...(photoBuffer ? { photoBuffer } : {}),
    };
  }

  async createPost(
    input: CreateSocialPostServiceInput,
    actorEmail: string
  ): Promise<SocialPostDetailDto> {
    if (input.privacyConfirmed !== true) {
      throw new SocialPostsError(
        'Conferma la regola sulla privacy prima di generare il Pin social.',
        400,
        'privacy_confirmation_required'
      );
    }

    const channel = input.channel ?? 'pinterest';
    if (!isSocialPostChannel(channel)) {
      throw new SocialPostsError(
        'Canale social non supportato nello Scenario #1.',
        400,
        'unsupported_channel'
      );
    }

    if (!isSocialPostKind(input.kind)) {
      throw new SocialPostsError(
        'Tipo di Pin non valido (before_after o free_drawing).',
        400,
        'invalid_kind'
      );
    }

    if (!isSocialPostSourceKind(input.sourceKind)) {
      throw new SocialPostsError(
        'Origine immagine non valida.',
        400,
        'invalid_source_kind'
      );
    }

    const resolved = await this.resolveSourceMedia(input);
    const destinationUrl = buildDestinationUrl(this.appBaseUrl, input.kind);
    const customNotes = input.customNotes
      ?.trim()
      .slice(0, SOCIAL_NOTES_MAX_LENGTH);

    const generatedCopy = await this.copyGenerator.generatePinterestCopy({
      kind: input.kind,
      subjectTitle: resolved.subjectTitle,
      destinationUrl,
      categoryLabel: resolved.categoryLabel,
      themeId: resolved.themeId,
      mode: resolved.mode,
      bookTitle: resolved.bookTitle,
      customNotes,
    });

    const explicitOverlay = input.overlayHeadline
      ?.trim()
      .slice(0, SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH);
    const overlayHeadline = explicitOverlay || generatedCopy.overlayHeadline;

    const composed = await this.composer.composePinterestPin({
      kind: input.kind,
      overlayHeadline,
      drawingBuffer: resolved.drawingBuffer,
      photoBuffer: resolved.photoBuffer,
      brandDomain: this.brandDomain,
    });

    const nowMs = this.now();
    const postId = `pin_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const [sourceDrawingDataUrl, sourcePhotoDataUrl] = await Promise.all([
      this.prepareCompactSourceAsset(resolved.drawingBuffer, true),
      resolved.photoBuffer
        ? this.prepareCompactSourceAsset(resolved.photoBuffer, false)
        : Promise.resolve(null),
    ]);

    await this.store.saveAsset(postId, {
      assetId: 'pin',
      mimeType: composed.pinMimeType,
      dataUrl: composed.pinDataUrl,
      width: composed.pinWidth,
      height: composed.pinHeight,
      updatedAtMs: nowMs,
    });
    await this.store.saveAsset(postId, {
      assetId: 'preview',
      mimeType: 'image/webp',
      dataUrl: composed.previewDataUrl,
      width: 500,
      height: 750,
      updatedAtMs: nowMs,
    });
    await this.store.saveAsset(postId, {
      assetId: 'source_drawing',
      mimeType: 'image/webp',
      dataUrl: sourceDrawingDataUrl,
      updatedAtMs: nowMs,
    });
    if (sourcePhotoDataUrl) {
      await this.store.saveAsset(postId, {
        assetId: 'source_photo',
        mimeType: 'image/webp',
        dataUrl: sourcePhotoDataUrl,
        updatedAtMs: nowMs,
      });
    }

    const record: StoredSocialPostRecord = {
      id: postId,
      channel,
      kind: input.kind,
      status: 'ready',
      sourceKind: input.sourceKind,
      sourceId: resolved.sourceId,
      sourceLabel: resolved.sourceLabel,
      subjectTitle: resolved.subjectTitle,
      ...(resolved.categoryLabel ? { categoryLabel: resolved.categoryLabel } : {}),
      ...(resolved.themeId ? { themeId: resolved.themeId } : {}),
      ...(resolved.mode ? { mode: resolved.mode } : {}),
      ...(resolved.bookTitle ? { bookTitle: resolved.bookTitle } : {}),
      overlayHeadline,
      seoTitle: generatedCopy.seoTitle,
      seoDescription: generatedCopy.seoDescription,
      suggestedBoard: generatedCopy.suggestedBoard,
      keywords: generatedCopy.keywords,
      destinationUrl,
      brandDomain: this.brandDomain,
      privacyConfirmed: true,
      copySource: generatedCopy.copySource,
      copyModel: generatedCopy.model,
      pinWidth: composed.pinWidth,
      pinHeight: composed.pinHeight,
      pinMimeType: composed.pinMimeType,
      thumbnailDataUrl: composed.thumbnailDataUrl,
      publishedUrl: null,
      publishedAtMs: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      createdByEmail: actorEmail,
    };

    await this.store.savePost(record);
    return toDetailDto(record, composed.previewDataUrl);
  }

  private async recomposePostPin(
    post: StoredSocialPostRecord,
    overlayHeadline: string,
    nowMs: number
  ): Promise<{
    previewDataUrl: string;
    thumbnailDataUrl: string;
    pinWidth: number;
    pinHeight: number;
    pinMimeType: string;
  }> {
    const drawingAsset = await this.store.getAsset(post.id, 'source_drawing');
    const drawingBuffer = drawingAsset
      ? decodeDataUrl(drawingAsset.dataUrl)
      : null;
    if (!drawingBuffer) {
      throw new SocialPostsError(
        'Impossibile ricomporre il Pin: disegno sorgente mancante.',
        400,
        'missing_source_asset'
      );
    }

    let photoBuffer: Buffer | undefined;
    if (post.kind === 'before_after') {
      const photoAsset = await this.store.getAsset(post.id, 'source_photo');
      const decodedPhoto = photoAsset ? decodeDataUrl(photoAsset.dataUrl) : null;
      if (!decodedPhoto) {
        throw new SocialPostsError(
          'Impossibile ricomporre il Pin: foto sorgente mancante.',
          400,
          'missing_source_asset'
        );
      }
      photoBuffer = decodedPhoto;
    }

    const composed = await this.composer.composePinterestPin({
      kind: post.kind,
      overlayHeadline,
      drawingBuffer,
      photoBuffer,
      brandDomain: post.brandDomain || this.brandDomain,
    });

    await this.store.saveAsset(post.id, {
      assetId: 'pin',
      mimeType: composed.pinMimeType,
      dataUrl: composed.pinDataUrl,
      width: composed.pinWidth,
      height: composed.pinHeight,
      updatedAtMs: nowMs,
    });
    await this.store.saveAsset(post.id, {
      assetId: 'preview',
      mimeType: 'image/webp',
      dataUrl: composed.previewDataUrl,
      width: 500,
      height: 750,
      updatedAtMs: nowMs,
    });

    return {
      previewDataUrl: composed.previewDataUrl,
      thumbnailDataUrl: composed.thumbnailDataUrl,
      pinWidth: composed.pinWidth,
      pinHeight: composed.pinHeight,
      pinMimeType: composed.pinMimeType,
    };
  }

  async updatePost(
    postId: string,
    patch: UpdateSocialPostRequest
  ): Promise<SocialPostDetailDto> {
    const existing = await this.store.getPost(postId);
    if (!existing) {
      throw new SocialPostsError('Post social non trovato.', 404, 'post_not_found');
    }

    const nowMs = this.now();
    const next: StoredSocialPostRecord = {
      ...existing,
      keywords: [...existing.keywords],
      updatedAtMs: nowMs,
    };

    if (patch.seoTitle !== undefined) {
      const title = patch.seoTitle.trim();
      if (!title || title.length > SOCIAL_SEO_TITLE_MAX_LENGTH) {
        throw new SocialPostsError(
          `Il titolo SEO deve avere tra 1 e ${SOCIAL_SEO_TITLE_MAX_LENGTH} caratteri.`,
          400,
          'invalid_seo_title'
        );
      }
      next.seoTitle = title;
    }

    if (patch.seoDescription !== undefined) {
      const desc = patch.seoDescription.trim();
      if (!desc || desc.length > SOCIAL_SEO_DESCRIPTION_MAX_LENGTH) {
        throw new SocialPostsError(
          `La descrizione SEO deve avere tra 1 e ${SOCIAL_SEO_DESCRIPTION_MAX_LENGTH} caratteri.`,
          400,
          'invalid_seo_description'
        );
      }
      next.seoDescription = desc;
    }

    if (patch.suggestedBoard !== undefined) {
      const board = patch.suggestedBoard.trim();
      if (!board || board.length > SOCIAL_BOARD_MAX_LENGTH) {
        throw new SocialPostsError(
          `Il nome della bacheca deve avere tra 1 e ${SOCIAL_BOARD_MAX_LENGTH} caratteri.`,
          400,
          'invalid_board'
        );
      }
      next.suggestedBoard = board;
    }

    if (patch.keywords !== undefined) {
      next.keywords = patch.keywords
        .map((entry) => entry.replace(/#/g, '').trim().toLowerCase())
        .filter((entry) => entry.length >= 2 && entry.length <= 40)
        .slice(0, 10);
    }

    if (patch.destinationUrl !== undefined) {
      next.destinationUrl = validateHttpUrl(
        patch.destinationUrl,
        'Link di destinazione'
      );
    }

    if (patch.publishedUrl !== undefined) {
      if (patch.publishedUrl === null || patch.publishedUrl.trim() === '') {
        next.publishedUrl = null;
      } else {
        next.publishedUrl = validateHttpUrl(
          patch.publishedUrl,
          'Link del Pin pubblicato'
        );
      }
    }

    if (patch.status !== undefined) {
      if (!isSocialPostStatus(patch.status)) {
        throw new SocialPostsError(
          'Stato del post non valido (draft, ready o published).',
          400,
          'invalid_status'
        );
      }
      next.status = patch.status;
      if (patch.status === 'published') {
        next.publishedAtMs = existing.publishedAtMs ?? nowMs;
      } else {
        next.publishedAtMs = null;
      }
    }

    let overlayChanged = false;
    if (patch.overlayHeadline !== undefined) {
      const headline = patch.overlayHeadline.trim();
      if (!headline || headline.length > SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH) {
        throw new SocialPostsError(
          `Il testo sull’immagine Pin deve avere tra 1 e ${SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH} caratteri.`,
          400,
          'invalid_overlay_headline'
        );
      }
      overlayChanged = headline !== existing.overlayHeadline;
      next.overlayHeadline = headline;
    }

    let previewDataUrl: string | null = null;
    if (overlayChanged || patch.recomposePin) {
      const recomposed = await this.recomposePostPin(
        existing,
        next.overlayHeadline,
        nowMs
      );
      next.thumbnailDataUrl = recomposed.thumbnailDataUrl;
      next.pinWidth = recomposed.pinWidth;
      next.pinHeight = recomposed.pinHeight;
      next.pinMimeType = recomposed.pinMimeType;
      previewDataUrl = recomposed.previewDataUrl;
    } else {
      previewDataUrl =
        (await this.store.getAsset(existing.id, 'preview'))?.dataUrl ?? null;
    }

    await this.store.savePost(next);
    return toDetailDto(next, previewDataUrl);
  }

  async regenerateCopy(
    postId: string,
    input?: RegenerateSocialCopyRequest
  ): Promise<GenerateSocialCopyResponse> {
    const existing = await this.store.getPost(postId);
    if (!existing) {
      throw new SocialPostsError('Post social non trovato.', 404, 'post_not_found');
    }

    const customNotes = input?.customNotes
      ?.trim()
      .slice(0, SOCIAL_NOTES_MAX_LENGTH);

    const generated = await this.copyGenerator.generatePinterestCopy({
      kind: existing.kind,
      subjectTitle: existing.subjectTitle,
      destinationUrl: existing.destinationUrl,
      categoryLabel: existing.categoryLabel,
      themeId: existing.themeId,
      mode: existing.mode,
      bookTitle: existing.bookTitle,
      customNotes,
    });

    const nowMs = this.now();
    const shouldUpdateOverlay = Boolean(input?.updateOverlay);
    const nextOverlayHeadline = shouldUpdateOverlay
      ? generated.overlayHeadline
      : existing.overlayHeadline;

    const next: StoredSocialPostRecord = {
      ...existing,
      overlayHeadline: nextOverlayHeadline,
      seoTitle: generated.seoTitle,
      seoDescription: generated.seoDescription,
      suggestedBoard: generated.suggestedBoard,
      keywords: generated.keywords,
      copySource: generated.copySource,
      copyModel: generated.model,
      updatedAtMs: nowMs,
    };

    let previewDataUrl: string | null = null;
    if (shouldUpdateOverlay && nextOverlayHeadline !== existing.overlayHeadline) {
      const recomposed = await this.recomposePostPin(
        existing,
        nextOverlayHeadline,
        nowMs
      );
      next.thumbnailDataUrl = recomposed.thumbnailDataUrl;
      previewDataUrl = recomposed.previewDataUrl;
    } else {
      previewDataUrl =
        (await this.store.getAsset(existing.id, 'preview'))?.dataUrl ?? null;
    }

    await this.store.savePost(next);
    return {
      post: toDetailDto(next, previewDataUrl),
      overlayHeadline: generated.overlayHeadline,
      seoTitle: generated.seoTitle,
      seoDescription: generated.seoDescription,
      suggestedBoard: generated.suggestedBoard,
      keywords: generated.keywords,
      copySource: generated.copySource,
      model: generated.model,
    };
  }

  async getPinImage(postId: string): Promise<ExportedSocialPinImageResult> {
    const post = await this.store.getPost(postId);
    if (!post) {
      throw new SocialPostsError('Post social non trovato.', 404, 'post_not_found');
    }
    const pinAsset = await this.store.getAsset(post.id, 'pin');
    const buffer = pinAsset ? decodeDataUrl(pinAsset.dataUrl) : null;
    if (!buffer) {
      throw new SocialPostsError(
        'Immagine Pin non disponibile.',
        404,
        'pin_image_missing'
      );
    }

    const ext = pinAsset?.mimeType === 'image/png' ? 'png' : 'jpg';
    const slug = slugifyFilenamePart(post.subjectTitle || post.sourceLabel);
    return {
      buffer,
      mimeType: pinAsset?.mimeType ?? 'image/jpeg',
      filename: `coloraricordi-pinterest-${slug}-${post.id}.${ext}`,
    };
  }

  async deletePost(postId: string): Promise<void> {
    const deleted = await this.store.deletePost(postId);
    if (!deleted) {
      throw new SocialPostsError('Post social non trovato.', 404, 'post_not_found');
    }
  }
}
