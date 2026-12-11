import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import rateLimit from 'express-rate-limit';
import type {
  RecordFakeDoorIntentRequest,
  SubscribeWaitlistRequest,
} from '../../../shared/types/index.ts';
import {
  authTokenVerifier,
  type AdminAuthContext,
  type AuthTokenVerifier,
} from '../modules/auth/index.ts';
import {
  FakeDoorError,
  fakeDoorService,
  type FakeDoorService,
} from '../modules/fake-door/index.ts';

interface RequestWithAdmin extends Request {
  adminCtx?: AdminAuthContext;
}

const fakeDoorIntentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Troppi tentativi ravvicinati. Riprova tra qualche minuto.',
  },
});

const fakeDoorWaitlistLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Troppi invii ravvicinati alla lista di attesa. Riprova tra poco.',
  },
});

function readParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return (raw ?? '').trim();
}

function handleFakeDoorRouteError(
  res: Response,
  error: unknown,
  fallbackMessage: string
) {
  if (error instanceof FakeDoorError) {
    res.status(error.statusCode).json({
      error: error.message,
      reason: error.reason,
    });
    return;
  }
  console.error('[FAKE_DOOR_ROUTE_ERROR]', error);
  res.status(500).json({ error: fallbackMessage });
}

export interface FakeDoorRouterDeps {
  fakeDoor?: FakeDoorService;
  auth?: AuthTokenVerifier;
}

export function createPublicFakeDoorRouter(
  deps: FakeDoorRouterDeps = {}
): Router {
  const service = deps.fakeDoor ?? fakeDoorService;
  const router = Router();

  router.post(
    '/intent',
    fakeDoorIntentLimiter,
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as RecordFakeDoorIntentRequest;
        if (typeof body.website === 'string' && body.website.trim().length > 0) {
          res.setHeader('Cache-Control', 'no-store');
          res.json({
            ok: true,
            trialGranted: false,
            alreadyClaimed: true,
            status: 'exhausted',
            trial: null,
            session: {
              inviteRequired: true,
              hasAccess: false,
              accessSource: 'none',
              invite: null,
              fakeDoorEnabled: service.isEnabled(),
              fakeDoorTrial: null,
            },
            message:
              'La prova gratuita della beta è già stata utilizzata da questa sessione.',
          });
          return;
        }

        const result = await service.recordIntentAndGrantTrial(req, body);
        if (result.setCookieHeader) {
          res.setHeader('Set-Cookie', result.setCookieHeader);
        }
        res.setHeader('Cache-Control', 'no-store');
        res.json(result.response);
      } catch (error) {
        handleFakeDoorRouteError(
          res,
          error,
          'Impossibile attivare la prova gratuita beta in questo momento.'
        );
      }
    }
  );

  router.post(
    '/waitlist',
    fakeDoorWaitlistLimiter,
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as SubscribeWaitlistRequest;
        if (typeof body.website === 'string' && body.website.trim().length > 0) {
          res.setHeader('Cache-Control', 'no-store');
          res.status(201).json({
            ok: true,
            id: 'accepted',
            alreadySubscribed: false,
            createdAtMs: Date.now(),
          });
          return;
        }

        const result = await service.subscribeWaitlist(body);
        res.setHeader('Cache-Control', 'no-store');
        res.status(result.alreadySubscribed ? 200 : 201).json(result);
      } catch (error) {
        handleFakeDoorRouteError(
          res,
          error,
          'Impossibile salvare la tua email nella lista di attesa.'
        );
      }
    }
  );

  return router;
}

export function createAdminFakeDoorRouter(
  deps: FakeDoorRouterDeps = {}
): Router {
  const service = deps.fakeDoor ?? fakeDoorService;
  const auth = deps.auth ?? authTokenVerifier;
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
      handleFakeDoorRouteError(
        res,
        error,
        'Errore verifica sessione amministratore.'
      );
    }
  });

  router.get('/summary', async (req: Request, res: Response) => {
    try {
      const rawLimit = req.query.limit;
      const parsedLimit =
        typeof rawLimit === 'string' && rawLimit.trim().length > 0
          ? Number(rawLimit)
          : undefined;
      const summary = await service.getAdminSummary(
        parsedLimit !== undefined && Number.isFinite(parsedLimit)
          ? parsedLimit
          : undefined
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(summary);
    } catch (error) {
      handleFakeDoorRouteError(
        res,
        error,
        'Impossibile caricare il riepilogo fake door.'
      );
    }
  });

  router.delete('/waitlist/:entryId', async (req: Request, res: Response) => {
    try {
      await service.deleteWaitlistEntry(readParam(req.params.entryId));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true });
    } catch (error) {
      handleFakeDoorRouteError(
        res,
        error,
        'Impossibile eliminare l’iscrizione dalla waitlist.'
      );
    }
  });

  router.delete('/intents/:intentId', async (req: Request, res: Response) => {
    try {
      await service.deleteIntent(readParam(req.params.intentId));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true });
    } catch (error) {
      handleFakeDoorRouteError(
        res,
        error,
        'Impossibile eliminare l’evento di intento.'
      );
    }
  });

  return router;
}
