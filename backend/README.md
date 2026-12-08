# ColoraRicordi Backend

Express 5 + TypeScript API server organized into self-contained modules with separated interfaces (`*.interface.ts`) and implementations (`implementations/`).

## Structure
- `server.ts` — Express server entry point (`helmet` CSP + `same-origin-allow-popups`, `trust proxy`, global JSON error handler, background Batch API poller, listen error handling + `SIGTERM`/`SIGINT` graceful shutdown; mounts `/api/admin/prompt-eval`, `/api/admin/free-books`, `/api/free-books` and `/api/*`; serves Vite middleware strictly when `NODE_ENV === 'development'`, otherwise static `dist/`).
- `src/routes/coloringRoutes.ts` — `createColoringRouter(deps)` exposing health, beta invite session/redeem/logout, admin invite management, rate-limited `POST /api/coloring/generate`, and `POST /api/coloring/export-pdf`.
- `src/routes/freeBooksRoutes.ts` — `createPublicFreeBooksRouter()` (public book shelf, landing examples, single-page and full-book downloads) and `createAdminFreeBooksRouter()` (Admin curation of books, page assets and landing examples, including AI transformation from app examples / Prompt Lab / datasets / local uploads).
- `src/modules/config/` — Zod-validated `serverConfig` module (`envConfig.ts`) failing fast on invalid startup env vars and normalizing placeholder Turnstile `"none"` values.
- `src/modules/auth/` — `AuthTokenVerifier` interface + `FirebaseAdminTokenVerifier` verifying Firebase ID tokens (`admin` custom claim or `ADMIN_EMAILS`).
- `src/modules/beta-access/` — `BetaAccessService` & `BetaInviteStore` interfaces + `DefaultBetaAccessService`, `FirestoreBetaInviteStore`, and `InMemoryBetaInviteStore` handling HMAC-signed `HttpOnly` invite session cookies (`cs_invite`), atomic generation quota reservations/refunds, expiration, revocation, and Admin CRUD.
- `src/modules/bot-protection/` — `BotProtectionVerifier` interface + `DefaultBotProtectionVerifier` (Cloudflare Turnstile & Firebase App Check).
- `src/modules/media-validation/` — `ServerMediaValidator` interface + `BufferImageValidator` (JPG/PNG/WebP/AVIF magic-bytes validation + `sharp` EXIF stripping & `<=1280px` resize before AI calls).
- `src/modules/print-pdf/` — `PrintPdfGenerator` interface + `SharpPdfLibGenerator` (`sharp` B&W print mastering at 300 DPI grayscale + `pdf-lib` A4 `1-up`/`2-up`/`4-up` layout and multi-page `generateBookPdf` for the free books shelf).
- `src/modules/free-books/` — `FreeBooksService` & `FreeBookStore` interfaces + `DefaultFreeBooksService` (seed data, in-RAM cache, landing example slots, AI transformation pipeline, PDF/WebP exports), `FirestoreFreeBookStore` (`free_books` + `landing_examples` with their `page_assets`/`assets` subcollections), and `InMemoryFreeBookStore` for tests/local runs.
- `src/modules/ai-providers/` — `ColoringProvider` & `AiProviderRegistry` interfaces + `GeminiColoringProvider` (maps errors via numeric `error.status`), `OpenAIColoringProvider`, and `DefaultAiProviderRegistry`.
- `src/modules/prompts/` — `PromptRepository` interface + `FilesystemPromptRepository` loading versioned prompts (`v4` active with 5 scene variants/theme + age-gated details, plus `v3`/`v2`/`v1` baselines) from `prompts/`.
- `src/modules/prompt-eval/` — Host-app adapter for the reusable `packages/prompt-eval-backend/` package (`ColoraStoriaPromptCatalogResolver` exposing all repository prompt versions (`v1`–`v4`) + `fedele`/`creativa` combinations, `SharpPromptEvalMediaPreparer` for magic-bytes validation/thumbnails/Firestore-safe output compression, free-tier Firestore/Resend/Brevo wiring, and `createColoraStoriaPromptEvalRouter()`).
- `src/modules/cost-estimation/` — `calculateGenerationCost` (`rateCardCostEstimator.ts`) computing token/image costs and logging a warning for unmapped models.

## Endpoints
- `GET /api/health` — Returns `{ ok: true }`.
- `GET /api/access/session` — Returns `{ inviteRequired, hasAccess, accessSource, invite }` based on Admin Bearer token or live Firestore state of the `cs_invite` cookie.
- `POST /api/access/redeem` — Validates a beta invite code and sets the signed `HttpOnly` `cs_invite` cookie.
- `POST /api/access/logout` — Clears the `cs_invite` cookie.
- `GET /api/admin/session` — Verifies optional Bearer token and returns admin capabilities (`promptVersions`, `providers`) only when `isAdmin === true`.
- `GET /api/admin/invites` / `POST /api/admin/invites` / `PATCH /api/admin/invites/:code` / `DELETE /api/admin/invites/:code` — Admin-only endpoints to list, create, update quota/status, and delete beta invites.
- `GET /api/free-books` — Public free books shelf with book metadata and page lists.
- `GET /api/free-books/examples` — Public landing examples (bundled defaults merged with Admin-published overrides).
- `GET /api/free-books/examples/:exampleId/assets/:slot` — Public WebP asset (`photo`, `faithful`, `creative`) for a curated landing example.
- `GET /api/free-books/:bookId/pdf` — Public full-book A4 PDF built with `SharpPdfLibGenerator.generateBookPdf`.
- `GET /api/free-books/:bookId/pages/:pageId/pdf?layout=1-up|2-up|4-up` and `/png` — Public single-page downloads.
- `GET / POST / PATCH / DELETE /api/admin/free-books` — Admin-only curation of free books, page assets and landing examples (sources from app examples, Prompt Lab runs, datasets or local uploads, with AI transformation).
- `GET /api/admin/prompt-eval/config` — Admin-only configuration for Prompt & Batch Lab (providers/models, catalog definitions, email free-tier status, upload limits).
- `POST /api/admin/prompt-eval/catalog/resolve` — Admin-only full prompt preview resolver for selected app combinations (any repository version, `fedele`/`creativa`, theme, age, format).
- `GET / POST /api/admin/prompt-eval/runs` — Admin-only list of saved runs and creation of multi-image (`multipart/form-data`, in-memory) or text runs in `standard` or `batch` (`-50%`) mode.
- `GET / DELETE /api/admin/prompt-eval/runs/:runId` — Admin-only run detail (including per-item outputs/notes) and deletion.
- `POST /api/admin/prompt-eval/runs/:runId/refresh`, `/cancel`, `/notify` — Admin-only async Batch status poll, cancellation, and manual/re-send free-tier email delivery with ZIP attachment.
- `PATCH /api/admin/prompt-eval/runs/:runId/evaluation` & `/runs/:runId/items/:itemId/evaluation` — Admin-only persistence of run-level and per-item ratings, verdicts, tags, and notes.
- `POST /api/admin/prompt-eval/poll-pending` — Rate-limited (`60 / 15 min` per IP) endpoint authorized by Admin Bearer token OR timing-safe `X-Cron-Secret` header for free-tier Cloud Scheduler batch polling & email dispatch.
- `POST /api/coloring/generate` — Beta-invite gated, IP rate-limited & optional anti-bot protected `multipart/form-data` (`photo`, `mode`, creative-only `theme` & `ageGroup`, optional admin `provider` & `promptVersion`). In `fedele` mode, any `theme` or `ageGroup` is stripped so fantasy themes never leak. Reserves invite quota atomically and refunds on AI failure. Photos stay strictly in RAM (`multer.memoryStorage()`).
- `POST /api/coloring/export-pdf` — Invite-gated & rate-limited (`imageDataUrl`, `layout`: `1-up` | `2-up` | `4-up`) returning a 300 DPI grayscale A4 PDF (permitted even at `0` remaining credits if the invite is active and unexpired).

## Extending Modules (Template Pattern)
See root `AGENTS.md` and `docs/REQUIREMENTS.md`:
1. Define the contract in `src/modules/<name>/<name>.interface.ts` (zero vendor imports).
2. Add the concrete adapter in `src/modules/<name>/implementations/`.
3. Export types and default wired instances in `src/modules/<name>/index.ts`.
4. Inject via `ColoringRouterDeps` in `src/routes/coloringRoutes.ts`.
