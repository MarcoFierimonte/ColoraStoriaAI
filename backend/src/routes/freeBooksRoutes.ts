import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import {
  ACCEPTED_IMAGE_EXTENSIONS_LABEL,
  ACCEPTED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_FILE_SIZE_MB,
  isAllowedThemeId,
  isLandingExampleCategory,
} from '../../../shared/config/index.ts';
import {
  isColoringAgeGroup,
  isColoringStyleMode,
  isPrintPdfLayout,
  type AdminFreeBooksListResponse,
  type AdminLandingExamplesListResponse,
  type CreateFreeBookRequest,
  type LandingExampleCategory,
  type LandingExampleSlot,
  type PrintPdfLayout,
  type ProviderId,
  type PublicFreeBooksListResponse,
  type PublicLandingExamplesListResponse,
  type ThemeId,
  type UpdateFreeBookPageRequest,
  type UpdateFreeBookRequest,
} from '../../../shared/types/index.ts';
import {
  ProviderConfigurationError,
  ProviderExecutionError,
} from '../modules/ai-providers/index.ts';
import {
  authTokenVerifier,
  type AdminAuthContext,
  type AuthTokenVerifier,
} from '../modules/auth/index.ts';
import {
  FreeBooksError,
  freeBooksService,
  type FreeBooksService,
} from '../modules/free-books/index.ts';
import { ImageValidationError } from '../modules/media-validation/index.ts';
import { PrintPdfError } from '../modules/print-pdf/index.ts';

const ALLOWED_MIME_TYPES = new Set<string>(ACCEPTED_IMAGE_MIME_TYPES);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_FILE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        new Error(
          `Formato non supportato. Carica un file ${ACCEPTED_IMAGE_EXTENSIONS_LABEL}.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

const exampleUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_FILE_BYTES,
    files: 3,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        new Error(
          `Formato non supportato. Carica un file ${ACCEPTED_IMAGE_EXTENSIONS_LABEL}.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

const publicBookPdfRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 45,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Hai scaricato troppi libri PDF in poco tempo. Riprova tra qualche minuto.',
  },
});

const publicPageExportRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Hai scaricato troppe pagine in poco tempo. Riprova tra qualche minuto.',
  },
});

const publicExampleAssetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Troppe richieste di immagini. Riprova tra poco.',
  },
});

interface RequestWithAdmin extends Request {
  adminCtx?: AdminAuthContext;
}

const VALID_EXAMPLE_SLOTS = new Set<LandingExampleSlot>([
  'photo',
  'faithful',
  'creative',
]);

function readParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return (raw ?? '').trim();
}

function handleMulterUploadResult(res: Response, next: NextFunction, err: unknown) {
  if (!err) {
    next();
    return;
  }
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({
      error: `Il file supera il limite massimo di ${MAX_UPLOAD_FILE_SIZE_MB} MB.`,
    });
    return;
  }
  const message =
    err instanceof Error ? err.message : 'Impossibile leggere il file caricato.';
  res.status(400).json({ error: message });
}

function optionalSingleUpload(fieldName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers['content-type'] ?? '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      next();
      return;
    }
    upload.single(fieldName)(req, res, (err: unknown) =>
      handleMulterUploadResult(res, next, err)
    );
  };
}

function optionalExampleMultiUpload() {
  const middleware = exampleUpload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'faithful', maxCount: 1 },
    { name: 'creative', maxCount: 1 },
  ]);
  return (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers['content-type'] ?? '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      next();
      return;
    }
    middleware(req, res, (err: unknown) =>
      handleMulterUploadResult(res, next, err)
    );
  };
}

function readUploadedField(
  req: Request,
  field: 'photo' | 'faithful' | 'creative'
): Express.Multer.File | undefined {
  const files = req.files as
    | Record<string, Express.Multer.File[]>
    | undefined;
  return files?.[field]?.[0];
}

function readOptionalBool(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

function readOptionalTrimmed(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function handleRouteError(res: Response, error: unknown, fallbackMsg: string) {
  if (error instanceof FreeBooksError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (error instanceof ImageValidationError || error instanceof PrintPdfError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (
    error instanceof ProviderConfigurationError ||
    error instanceof ProviderExecutionError
  ) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error('[FREE_BOOKS_ROUTE_ERROR]', error);
  res.status(500).json({ error: fallbackMsg });
}

export function createPublicFreeBooksRouter(deps?: {
  freeBooks?: FreeBooksService;
}): Router {
  const service = deps?.freeBooks ?? freeBooksService;
  const router = Router();

  router.get('/', async (_req: Request, res: Response) => {
    try {
      const books = await service.listPublicBooks();
      const payload: PublicFreeBooksListResponse = { books };
      res.setHeader('Cache-Control', 'public, max-age=30');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare i libri da colorare gratuiti.'
      );
    }
  });

  router.get('/examples', async (_req: Request, res: Response) => {
    try {
      const examples = await service.listPublicLandingExamples();
      const payload: PublicLandingExamplesListResponse = { examples };
      res.setHeader('Cache-Control', 'public, max-age=30');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare gli esempi della landing page.'
      );
    }
  });

  router.get(
    '/examples/:exampleId/assets/:slot',
    publicExampleAssetRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const exampleId = readParam(req.params.exampleId);
        const slotRaw = readParam(req.params.slot) as LandingExampleSlot;
        if (!VALID_EXAMPLE_SLOTS.has(slotRaw)) {
          res.status(400).json({ error: 'Slot immagine esempio non valido.' });
          return;
        }
        const asset = await service.getPublicLandingExampleAsset(
          exampleId,
          slotRaw
        );
        res.setHeader('Content-Type', asset.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Cache-Control',
          typeof req.query.v === 'string' && req.query.v.trim()
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=60'
        );
        res.send(asset.webpBuffer);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile caricare l’immagine dell’esempio.'
        );
      }
    }
  );

  router.get(
    '/:bookId/pdf',
    publicBookPdfRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const bookId = readParam(req.params.bookId);
        const result = await service.exportPublicBookPdf(bookId);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${result.filename}"`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.send(result.pdfBuffer);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile generare il PDF del libro gratuito.'
        );
      }
    }
  );

  router.get(
    '/:bookId/pages/:pageId/pdf',
    publicPageExportRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const bookId = readParam(req.params.bookId);
        const pageId = readParam(req.params.pageId);
        const rawLayout =
          typeof req.query.layout === 'string'
            ? req.query.layout.trim()
            : '1-up';
        if (!isPrintPdfLayout(rawLayout)) {
          res.status(400).json({ error: 'Formato layout PDF non valido.' });
          return;
        }
        const layout: PrintPdfLayout = rawLayout;
        const result = await service.exportPublicPagePdf(
          bookId,
          pageId,
          layout
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${result.filename}"`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.send(result.pdfBuffer);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile generare il PDF della pagina.'
        );
      }
    }
  );

  router.get(
    '/:bookId/pages/:pageId/png',
    publicPageExportRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const bookId = readParam(req.params.bookId);
        const pageId = readParam(req.params.pageId);
        const result = await service.exportPublicPagePng(bookId, pageId);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${result.filename}"`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.send(result.pngBuffer);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile esportare l’immagine PNG della pagina.'
        );
      }
    }
  );

  return router;
}

export function createAdminFreeBooksRouter(deps?: {
  freeBooks?: FreeBooksService;
  auth?: AuthTokenVerifier;
}): Router {
  const service = deps?.freeBooks ?? freeBooksService;
  const auth = deps?.auth ?? authTokenVerifier;
  const router = Router();

  router.use(async (req: RequestWithAdmin, res: Response, next: NextFunction) => {
    try {
      const ctx = await auth.verifyOptionalRequest(req);
      if (!ctx.isAdmin) {
        res
          .status(403)
          .json({ error: 'Accesso riservato agli amministratori.' });
        return;
      }
      req.adminCtx = ctx;
      next();
    } catch (error) {
      handleRouteError(res, error, 'Errore verifica sessione amministratore.');
    }
  });

  router.get('/', async (_req: Request, res: Response) => {
    try {
      const books = await service.listAdminBooks();
      const payload: AdminFreeBooksListResponse = { books };
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare la lista dei libri gratuiti.'
      );
    }
  });

  router.get('/sources', async (_req: Request, res: Response) => {
    try {
      const sources = await service.listAdminSources();
      res.setHeader('Cache-Control', 'no-store');
      res.json(sources);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare esempi e dataset disponibili.'
      );
    }
  });

  router.get('/examples', async (_req: Request, res: Response) => {
    try {
      const examples = await service.listAdminLandingExamples();
      const payload: AdminLandingExamplesListResponse = { examples };
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare gli esempi della landing page.'
      );
    }
  });

  router.post(
    '/examples',
    optionalExampleMultiUpload(),
    async (req: RequestWithAdmin, res: Response) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawCategory = String(body.categoryLabel ?? '').trim() || 'Animali';
        if (!isLandingExampleCategory(rawCategory)) {
          res.status(400).json({
            error:
              'Categoria non valida (scegli Animali, Giocattoli, Paesaggi o Persone).',
          });
          return;
        }
        const rawTheme = readOptionalTrimmed(body.creativeThemeId);
        const photoFile = readUploadedField(req, 'photo');
        const faithfulFile = readUploadedField(req, 'faithful');
        const creativeFile = readUploadedField(req, 'creative');

        const example = await service.createLandingExample(
          {
            title: String(body.title ?? '').trim() || 'Esempio',
            categoryLabel: rawCategory as LandingExampleCategory,
            published: readOptionalBool(body.published) ?? true,
            creativeThemeId:
              rawTheme && isAllowedThemeId(rawTheme) ? rawTheme : undefined,
            photoSourceId: readOptionalTrimmed(body.photoSourceId),
            photoDataUrl: readOptionalTrimmed(body.photoDataUrl),
            faithfulSourceId: readOptionalTrimmed(body.faithfulSourceId),
            faithfulDataUrl: readOptionalTrimmed(body.faithfulDataUrl),
            creativeSourceId: readOptionalTrimmed(body.creativeSourceId),
            creativeDataUrl: readOptionalTrimmed(body.creativeDataUrl),
            photoFileBuffer: photoFile?.buffer,
            photoFileMimeType: photoFile?.mimetype,
            faithfulFileBuffer: faithfulFile?.buffer,
            faithfulFileMimeType: faithfulFile?.mimetype,
            creativeFileBuffer: creativeFile?.buffer,
            creativeFileMimeType: creativeFile?.mimetype,
          },
          req.adminCtx?.email ?? 'admin'
        );
        res.status(201).json({ example });
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile creare il nuovo esempio della landing page.'
        );
      }
    }
  );

  router.patch(
    '/examples/:exampleId',
    optionalExampleMultiUpload(),
    async (req: Request, res: Response) => {
      try {
        const exampleId = readParam(req.params.exampleId);
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawTheme = body.creativeThemeId;
        const creativeThemeId =
          rawTheme === null || rawTheme === 'null'
            ? null
            : typeof rawTheme === 'string' && isAllowedThemeId(rawTheme.trim())
              ? (rawTheme.trim() as ThemeId)
              : undefined;
        const rawCategory = readOptionalTrimmed(body.categoryLabel);
        const rawSort =
          body.sortOrder !== undefined && body.sortOrder !== ''
            ? Number(body.sortOrder)
            : undefined;

        const photoFile = readUploadedField(req, 'photo');
        const faithfulFile = readUploadedField(req, 'faithful');
        const creativeFile = readUploadedField(req, 'creative');

        const example = await service.updateLandingExample(exampleId, {
          ...(body.title !== undefined ? { title: String(body.title) } : {}),
          ...(rawCategory
            ? { categoryLabel: rawCategory as LandingExampleCategory }
            : {}),
          ...(readOptionalBool(body.published) !== undefined
            ? { published: readOptionalBool(body.published) }
            : {}),
          ...(rawSort !== undefined && Number.isFinite(rawSort)
            ? { sortOrder: rawSort }
            : {}),
          ...(creativeThemeId !== undefined ? { creativeThemeId } : {}),
          photoSourceId: readOptionalTrimmed(body.photoSourceId),
          photoDataUrl: readOptionalTrimmed(body.photoDataUrl),
          faithfulSourceId: readOptionalTrimmed(body.faithfulSourceId),
          faithfulDataUrl: readOptionalTrimmed(body.faithfulDataUrl),
          clearFaithful: readOptionalBool(body.clearFaithful),
          creativeSourceId: readOptionalTrimmed(body.creativeSourceId),
          creativeDataUrl: readOptionalTrimmed(body.creativeDataUrl),
          clearCreative: readOptionalBool(body.clearCreative),
          photoFileBuffer: photoFile?.buffer,
          photoFileMimeType: photoFile?.mimetype,
          faithfulFileBuffer: faithfulFile?.buffer,
          faithfulFileMimeType: faithfulFile?.mimetype,
          creativeFileBuffer: creativeFile?.buffer,
          creativeFileMimeType: creativeFile?.mimetype,
        });
        res.json({ example });
      } catch (error) {
        handleRouteError(res, error, 'Impossibile aggiornare l’esempio.');
      }
    }
  );

  router.delete('/examples/:exampleId', async (req: Request, res: Response) => {
    try {
      const exampleId = readParam(req.params.exampleId);
      await service.deleteLandingExample(exampleId);
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Impossibile eliminare l’esempio.');
    }
  });

  router.post('/', async (req: RequestWithAdmin, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<CreateFreeBookRequest>;
      const book = await service.createBook(
        {
          title: String(body.title ?? ''),
          description:
            typeof body.description === 'string' ? body.description : undefined,
          accentTone: body.accentTone,
          published: Boolean(body.published),
        },
        req.adminCtx?.email ?? 'admin'
      );
      res.status(201).json({ book });
    } catch (error) {
      handleRouteError(res, error, 'Impossibile creare il libro.');
    }
  });

  router.patch('/:bookId', async (req: Request, res: Response) => {
    try {
      const bookId = readParam(req.params.bookId);
      const body = (req.body ?? {}) as UpdateFreeBookRequest;
      const book = await service.updateBook(bookId, body);
      res.json({ book });
    } catch (error) {
      handleRouteError(res, error, 'Impossibile aggiornare il libro.');
    }
  });

  router.delete('/:bookId', async (req: Request, res: Response) => {
    try {
      const bookId = readParam(req.params.bookId);
      await service.deleteBook(bookId);
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Impossibile eliminare il libro.');
    }
  });

  router.post(
    '/transform',
    optionalSingleUpload('photo'),
    async (req: RequestWithAdmin, res: Response) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawMode =
          typeof body.mode === 'string' ? body.mode.trim() : 'fedele';
        if (!isColoringStyleMode(rawMode)) {
          res.status(400).json({ error: 'Modalità non valida.' });
          return;
        }
        const rawTheme =
          typeof body.themeId === 'string' ? body.themeId.trim() : undefined;
        const rawAge =
          typeof body.ageGroup === 'string' ? body.ageGroup.trim() : undefined;

        const preview = await service.transformPhotoForAdmin({
          photoBuffer: req.file?.buffer,
          photoMimeType: req.file?.mimetype,
          sourceId:
            typeof body.sourceId === 'string' ? body.sourceId.trim() : undefined,
          mode: rawMode,
          themeId: rawTheme as ThemeId | undefined,
          ageGroup:
            rawAge && isColoringAgeGroup(rawAge) ? rawAge : undefined,
          providerId:
            typeof body.providerId === 'string'
              ? (body.providerId.trim() as ProviderId)
              : undefined,
          promptVersion:
            typeof body.promptVersion === 'string'
              ? body.promptVersion.trim()
              : undefined,
          actorUid: req.adminCtx?.uid ?? undefined,
          hasAdminClaim: Boolean(req.adminCtx?.hasAdminClaim),
        });
        res.json(preview);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile trasformare la foto in disegno.'
        );
      }
    }
  );

  router.post(
    '/:bookId/pages',
    optionalSingleUpload('drawing'),
    async (req: Request, res: Response) => {
      try {
        const bookId = readParam(req.params.bookId);
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawMode =
          typeof body.mode === 'string' ? body.mode.trim() : undefined;
        const rawTheme =
          typeof body.themeId === 'string' ? body.themeId.trim() : undefined;
        const rawAge =
          typeof body.ageGroup === 'string' ? body.ageGroup.trim() : undefined;

        const book = await service.addPageToBook(bookId, {
          title: String(body.title ?? ''),
          sourceId:
            typeof body.sourceId === 'string' ? body.sourceId.trim() : undefined,
          drawingDataUrl:
            typeof body.drawingDataUrl === 'string'
              ? body.drawingDataUrl
              : undefined,
          mode:
            rawMode && isColoringStyleMode(rawMode) ? rawMode : undefined,
          themeId: rawTheme as ThemeId | undefined,
          ageGroup:
            rawAge && isColoringAgeGroup(rawAge) ? rawAge : undefined,
          setAsCover:
            body.setAsCover === true || body.setAsCover === 'true',
          uploadedDrawingBuffer: req.file?.buffer,
          uploadedDrawingMimeType: req.file?.mimetype,
        });
        res.status(201).json({ book });
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile aggiungere la pagina al libro.'
        );
      }
    }
  );

  router.patch('/:bookId/pages/:pageId', async (req: Request, res: Response) => {
    try {
      const bookId = readParam(req.params.bookId);
      const pageId = readParam(req.params.pageId);
      const body = (req.body ?? {}) as Partial<UpdateFreeBookPageRequest>;
      const book = await service.updatePage(bookId, pageId, {
        title: String(body.title ?? ''),
      });
      res.json({ book });
    } catch (error) {
      handleRouteError(res, error, 'Impossibile aggiornare la pagina.');
    }
  });

  router.delete('/:bookId/pages/:pageId', async (req: Request, res: Response) => {
    try {
      const bookId = readParam(req.params.bookId);
      const pageId = readParam(req.params.pageId);
      const book = await service.deletePage(bookId, pageId);
      res.json({ book });
    } catch (error) {
      handleRouteError(res, error, 'Impossibile rimuovere la pagina.');
    }
  });

  return router;
}
