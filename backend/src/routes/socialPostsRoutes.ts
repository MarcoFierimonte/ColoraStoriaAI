import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import multer from 'multer';
import {
  ACCEPTED_IMAGE_EXTENSIONS_LABEL,
  ACCEPTED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_FILE_SIZE_MB,
  isSocialPostStatus,
} from '../../../shared/config/index.ts';
import type {
  AdminSocialPostDetailResponse,
  AdminSocialPostsListResponse,
  RegenerateSocialCopyRequest,
  SocialPostChannel,
  SocialPostKind,
  SocialPostSourceKind,
  SocialPostStatus,
  UpdateSocialPostRequest,
} from '../../../shared/types/index.ts';
import {
  authTokenVerifier,
  type AdminAuthContext,
  type AuthTokenVerifier,
} from '../modules/auth/index.ts';
import { FreeBooksError } from '../modules/free-books/index.ts';
import { ImageValidationError } from '../modules/media-validation/index.ts';
import {
  SocialPostsError,
  socialPostsService,
  type SocialPostsService,
} from '../modules/social-posts/index.ts';

const ALLOWED_MIME_TYPES = new Set<string>(ACCEPTED_IMAGE_MIME_TYPES);

const socialUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_FILE_BYTES,
    files: 2,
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

interface RequestWithAdmin extends Request {
  adminCtx?: AdminAuthContext;
}

function readParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return (raw ?? '').trim();
}

function readOptionalTrimmed(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function readBool(value: unknown): boolean {
  return value === true || value === 'true';
}

function readUploadedField(
  req: Request,
  field: 'photo' | 'drawing'
): Express.Multer.File | undefined {
  const files = req.files as
    | Record<string, Express.Multer.File[]>
    | undefined;
  return files?.[field]?.[0];
}

function handleMulterUploadResult(
  res: Response,
  next: NextFunction,
  err: unknown
) {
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

function optionalSocialPinUpload() {
  const middleware = socialUpload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'drawing', maxCount: 1 },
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

function handleRouteError(res: Response, error: unknown, fallbackMsg: string) {
  if (
    error instanceof SocialPostsError ||
    error instanceof FreeBooksError ||
    error instanceof ImageValidationError
  ) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error('[SOCIAL_POSTS_ROUTE_ERROR]', error);
  res.status(500).json({ error: fallbackMsg });
}

export function createAdminSocialPostsRouter(deps?: {
  socialPosts?: SocialPostsService;
  auth?: AuthTokenVerifier;
}): Router {
  const service = deps?.socialPosts ?? socialPostsService;
  const auth = deps?.auth ?? authTokenVerifier;
  const router = Router();

  router.use(async (req: RequestWithAdmin, res: Response, next: NextFunction) => {
    try {
      const ctx = await auth.verifyOptionalRequest(req);
      if (!ctx.authenticated) {
        res
          .status(401)
          .json({ error: 'Autenticazione amministratore richiesta.' });
        return;
      }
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

  router.get('/sources', async (_req: Request, res: Response) => {
    try {
      const sources = await service.listSources();
      res.setHeader('Cache-Control', 'no-store');
      res.json(sources);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare le sorgenti disponibili per i Pin social.'
      );
    }
  });

  router.get('/', async (req: Request, res: Response) => {
    try {
      const rawStatus =
        typeof req.query.status === 'string'
          ? req.query.status.trim()
          : undefined;
      let statusFilter: SocialPostStatus | undefined;
      if (rawStatus) {
        if (!isSocialPostStatus(rawStatus)) {
          res.status(400).json({
            error: 'Filtro stato non valido (usa draft, ready o published).',
          });
          return;
        }
        statusFilter = rawStatus;
      }

      const posts = await service.listPosts(statusFilter);
      const payload: AdminSocialPostsListResponse = { posts };
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare lo storico dei post social.'
      );
    }
  });

  router.get('/:postId', async (req: Request, res: Response) => {
    try {
      const post = await service.getPost(readParam(req.params.postId));
      const payload: AdminSocialPostDetailResponse = { post };
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile caricare i dettagli del post social.'
      );
    }
  });

  router.post(
    '/',
    optionalSocialPinUpload(),
    async (req: RequestWithAdmin, res: Response) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const photoFile = readUploadedField(req, 'photo');
        const drawingFile = readUploadedField(req, 'drawing');

        const post = await service.createPost(
          {
            channel: readOptionalTrimmed(body.channel) as
              | SocialPostChannel
              | undefined,
            kind: String(body.kind ?? '').trim() as SocialPostKind,
            sourceKind: String(body.sourceKind ?? '').trim() as SocialPostSourceKind,
            sourceId: readOptionalTrimmed(body.sourceId),
            subjectTitle: readOptionalTrimmed(body.subjectTitle),
            overlayHeadline: readOptionalTrimmed(body.overlayHeadline),
            customNotes: readOptionalTrimmed(body.customNotes),
            privacyConfirmed: readBool(body.privacyConfirmed),
            photoFileBuffer: photoFile?.buffer,
            photoFileMimeType: photoFile?.mimetype,
            drawingFileBuffer: drawingFile?.buffer,
            drawingFileMimeType: drawingFile?.mimetype,
          },
          req.adminCtx?.email ?? 'admin'
        );

        const payload: AdminSocialPostDetailResponse = { post };
        res.setHeader('Cache-Control', 'no-store');
        res.status(201).json(payload);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile creare il kit Pin Pinterest.'
        );
      }
    }
  );

  router.patch('/:postId', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as UpdateSocialPostRequest;
      const post = await service.updatePost(
        readParam(req.params.postId),
        body
      );
      const payload: AdminSocialPostDetailResponse = { post };
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile aggiornare il post social.'
      );
    }
  });

  router.post(
    '/:postId/regenerate-copy',
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as RegenerateSocialCopyRequest;
        const result = await service.regenerateCopy(
          readParam(req.params.postId),
          body
        );
        res.setHeader('Cache-Control', 'no-store');
        res.json(result);
      } catch (error) {
        handleRouteError(
          res,
          error,
          'Impossibile rigenerare i testi SEO del Pin.'
        );
      }
    }
  );

  router.get('/:postId/pin-image', async (req: Request, res: Response) => {
    try {
      const result = await service.getPinImage(readParam(req.params.postId));
      const safeFilename = result.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFilename}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(result.buffer);
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile scaricare l’immagine Pin.'
      );
    }
  });

  router.delete('/:postId', async (req: Request, res: Response) => {
    try {
      await service.deletePost(readParam(req.params.postId));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(
        res,
        error,
        'Impossibile eliminare il post social.'
      );
    }
  });

  return router;
}
