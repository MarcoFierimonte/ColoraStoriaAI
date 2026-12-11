import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import helmet from 'helmet';
import { botProtectionVerifier } from './src/modules/bot-protection/index.ts';
import {
  getServerConfig,
  resolveCanonicalWwwRedirectUrl,
} from './src/modules/config/index.ts';
import {
  createColoraStoriaPromptEvalRouter,
  promptEvalService,
} from './src/modules/prompt-eval/index.ts';
import { createColoringRouter } from './src/routes/coloringRoutes.ts';
import {
  createAdminFeedbackRouter,
  createPublicFeedbackRouter,
} from './src/routes/feedbackRoutes.ts';
import {
  createAdminFreeBooksRouter,
  createPublicFreeBooksRouter,
} from './src/routes/freeBooksRoutes.ts';
import {
  createAdminFakeDoorRouter,
  createPublicFakeDoorRouter,
} from './src/routes/fakeDoorRoutes.ts';
import { createAdminSocialPostsRouter } from './src/routes/socialPostsRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_APP_DIR = path.resolve(ROOT_DIR, 'web-app');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

export async function startServer() {
  const config = getServerConfig();
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api/health') {
      next();
      return;
    }
    const redirectUrl = resolveCanonicalWwwRedirectUrl(
      req.hostname || req.get('host'),
      req.originalUrl,
      config.appBaseUrl
    );
    if (redirectUrl) {
      const status = req.method === 'GET' || req.method === 'HEAD' ? 301 : 308;
      res.redirect(status, redirectUrl);
      return;
    }
    next();
  });

  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      crossOriginEmbedderPolicy: false,
      xFrameOptions: false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: config.isDevelopment
            ? [
                "'self'",
                "'unsafe-inline'",
                'https://challenges.cloudflare.com',
                'https://apis.google.com',
                'https://www.gstatic.com',
              ]
            : [
                "'self'",
                'https://challenges.cloudflare.com',
                'https://apis.google.com',
                'https://www.gstatic.com',
              ],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            'https://*.googleusercontent.com',
          ],
          connectSrc: [
            "'self'",
            'data:',
            'blob:',
            'https://identitytoolkit.googleapis.com',
            'https://securetoken.googleapis.com',
            'https://firestore.googleapis.com',
            'https://*.googleapis.com',
            'https://*.firebaseapp.com',
            'https://*.web.app',
            'https://apis.google.com',
            'https://challenges.cloudflare.com',
            'https://*.cloudflare.com',
            'https://*.cloudflarecaptcha.com',
          ],
          workerSrc: ["'self'", 'blob:'],
          manifestSrc: ["'self'"],
          childSrc: [
            "'self'",
            'blob:',
            'https://challenges.cloudflare.com',
          ],
          frameSrc: [
            "'self'",
            'https://*.firebaseapp.com',
            'https://*.web.app',
            'https://accounts.google.com',
            'https://challenges.cloudflare.com',
          ],
          frameAncestors: [
            "'self'",
            'https://aistudio.google.com',
            'https://*.aistudio.google.com',
            'https://*.google.com',
          ],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          ...(config.isDevelopment ? { upgradeInsecureRequests: null } : {}),
        },
      },
    })
  );

  app.use(express.json({ limit: '12mb' }));
  app.use('/api/admin/prompt-eval', createColoraStoriaPromptEvalRouter());
  app.use('/api/admin/free-books', createAdminFreeBooksRouter());
  app.use('/api/admin/feedback', createAdminFeedbackRouter());
  app.use('/api/admin/social-posts', createAdminSocialPostsRouter());
  app.use('/api/admin/fake-door', createAdminFakeDoorRouter());
  app.use('/api/free-books', createPublicFreeBooksRouter());
  app.use('/api/feedback', createPublicFeedbackRouter());
  app.use('/api/fake-door', createPublicFakeDoorRouter());
  app.use('/api', createColoringRouter());
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint non trovato.' });
  });

  let viteServer: { close: () => Promise<void> } | null = null;
  if (config.isDevelopment) {
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        configFile: path.resolve(WEB_APP_DIR, 'vite.config.ts'),
        root: WEB_APP_DIR,
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
        },
        appType: 'spa',
      })
    );

    vitePromise
      .then((vite) => {
        viteServer = vite;
      })
      .catch((err) => {
        console.error('[VITE INIT ERROR]', err);
        process.exit(1);
      });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(
      express.static(DIST_DIR, {
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/manifest.webmanifest')) {
            res.setHeader(
              'Content-Type',
              'application/manifest+json; charset=utf-8'
            );
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (normalized.endsWith('/sw.js')) {
            res.setHeader(
              'Cache-Control',
              'no-cache, no-store, must-revalidate'
            );
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (normalized.includes('/assets/')) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=31536000, immutable'
            );
          } else if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/offline.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use((_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(DIST_DIR, 'index.html'));
    });
  }

  // Global Express 5 error handler: never leak stack traces or internal details
  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      console.error('[EXPRESS ERROR]', err);
      if (res.headersSent) return;

      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Richiesta JSON non valida.' });
        return;
      }

      res.status(500).json({
        error: 'Errore interno del server. Riprova tra poco.',
      });
    }
  );

  if (!config.isDevelopment && !botProtectionVerifier.isEnforced()) {
    console.warn(
      '[SECURITY WARNING] Running outside development without TURNSTILE_SECRET_KEY or APP_CHECK_ENABLED=true.'
    );
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `ColoraRicordi server listening on http://0.0.0.0:${config.port} (mode: ${config.isDevelopment ? 'development' : 'production'}, default provider: ${config.defaultProvider})`
    );
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    console.error('[SERVER LISTEN ERROR]', error);
    process.exit(1);
  });

  const batchPoller =
    process.env.NODE_ENV !== 'test'
      ? promptEvalService.startBackgroundPoller(5 * 60 * 1000)
      : null;

  let isShuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[SERVER] Received ${signal}, shutting down gracefully...`);
    batchPoller?.stop();

    const forceTimer = setTimeout(() => {
      console.error('[SERVER] Forced shutdown after 10s timeout.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(async (closeErr) => {
      if (closeErr) {
        console.error('[SERVER] Error closing HTTP server:', closeErr);
        process.exit(1);
      }
      if (viteServer) {
        await viteServer.close().catch(() => undefined);
      }
      clearTimeout(forceTimer);
      console.log('[SERVER] Shutdown complete.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  void startServer();
}
