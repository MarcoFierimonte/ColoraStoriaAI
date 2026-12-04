import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import rateLimit from 'express-rate-limit';
import type {
  SubmitFeedbackRequest,
  SubmitFeedbackResponse,
} from '../../../shared/types/index.ts';
import {
  authTokenVerifier,
  type AuthTokenVerifier,
} from '../modules/auth/index.ts';
import {
  FeedbackError,
  feedbackService,
  type FeedbackService,
} from '../modules/feedback/index.ts';

const publicFeedbackRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error:
        'Hai inviato troppi feedback in poco tempo. Riprova tra qualche minuto.',
    });
  },
});

function readParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return (raw ?? '').trim();
}

function handleFeedbackError(
  res: Response,
  error: unknown,
  fallbackMessage: string
) {
  if (error instanceof FeedbackError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error('[FEEDBACK_ROUTE_ERROR]', error);
  res.status(500).json({ error: fallbackMessage });
}

export function createPublicFeedbackRouter(deps?: {
  feedback?: FeedbackService;
}): Router {
  const service = deps?.feedback ?? feedbackService;
  const router = Router();

  router.post(
    '/',
    publicFeedbackRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const rawBody = (req.body ?? {}) as Partial<SubmitFeedbackRequest>;
        if (
          typeof rawBody.website === 'string' &&
          rawBody.website.trim() !== ''
        ) {
          const honeypotAck: SubmitFeedbackResponse = {
            ok: true,
            id: 'accepted',
            createdAtMs: Date.now(),
          };
          res.setHeader('Cache-Control', 'no-store');
          res.status(201).json(honeypotAck);
          return;
        }

        const created = await service.submitFeedback(
          rawBody as SubmitFeedbackRequest
        );
        const payload: SubmitFeedbackResponse = {
          ok: true,
          id: created.id,
          createdAtMs: created.createdAtMs,
        };
        res.setHeader('Cache-Control', 'no-store');
        res.status(201).json(payload);
      } catch (error) {
        handleFeedbackError(
          res,
          error,
          'Impossibile salvare il feedback in questo momento. Riprova.'
        );
      }
    }
  );

  return router;
}

export function createAdminFeedbackRouter(deps?: {
  feedback?: FeedbackService;
  auth?: AuthTokenVerifier;
}): Router {
  const service = deps?.feedback ?? feedbackService;
  const auth = deps?.auth ?? authTokenVerifier;
  const router = Router();

  router.use(async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await auth.verifyOptionalRequest(req);
      if (!ctx.isAdmin) {
        res
          .status(403)
          .json({ error: 'Accesso riservato agli amministratori.' });
        return;
      }
      next();
    } catch (error) {
      handleFeedbackError(
        res,
        error,
        'Errore verifica sessione amministratore.'
      );
    }
  });

  router.get('/', async (req: Request, res: Response) => {
    try {
      const rawLimit =
        typeof req.query.limit === 'string'
          ? Number(req.query.limit)
          : undefined;
      const response = await service.listFeedbackForAdmin(rawLimit);
      res.setHeader('Cache-Control', 'no-store');
      res.json(response);
    } catch (error) {
      handleFeedbackError(
        res,
        error,
        'Impossibile caricare i feedback degli utenti.'
      );
    }
  });

  router.delete('/:feedbackId', async (req: Request, res: Response) => {
    try {
      const feedbackId = readParam(req.params.feedbackId);
      await service.deleteFeedback(feedbackId);
      res.json({ ok: true });
    } catch (error) {
      handleFeedbackError(res, error, 'Impossibile eliminare il feedback.');
    }
  });

  return router;
}
