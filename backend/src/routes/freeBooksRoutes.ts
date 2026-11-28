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
} from '../../../shared/config/index.ts';
import {
  isColoringAgeGroup,
  isColoringStyleMode,
  isPrintPdfLayout,
  type AdminFreeBooksListResponse,
  type CreateFreeBookRequest,
  type PrintPdfLayout,
  type ProviderId,
  type PublicFreeBooksListResponse,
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

interface RequestWithAdmin extends Request {
  adminCtx?: AdminAuthContext;
}

function readParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return (raw ?? '').trim();
}

function optionalSingleUpload(fieldName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers['content-type'] ?? '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      next();
      return;
    }
    upload.single(fieldName)(req, res, (err: unknown) => {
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
    });
  };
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
