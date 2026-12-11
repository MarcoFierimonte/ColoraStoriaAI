# AGENTS.md — Modular Template & Engineering Guidelines

This repository uses a **reusable, modular full-stack TypeScript template architecture** across both `backend/` and `web-app/`. Any AI coding agent or human engineer modifying this codebase MUST preserve these structural, dependency, and security conventions.

---

## 1. Core Architectural Principle: Interface vs. Implementation

Every **vendor-backed or swappable** domain capability lives in its own self-contained module under:
- `backend/src/modules/<module-name>/`
- `web-app/src/modules/<module-name>/`

### Rule: Interface Only When Needed
- **Keep `*.interface.ts` + `implementations/`** when multiple providers, external SDKs, or swappable runtime adapters exist (`ai-providers`, `auth`, `database`, `bot-protection`, `media-validation`, `prompts`, and future `payments`/`email`).
- **Keep simple direct typed modules** (no redundant interface/class ceremony) for internal configuration, pure calculation, or shared constants (`config` with Zod startup validation, `cost-estimation`, `shared/config/`).

For interface-backed modules, preserve this strict separation between **contracts** and **concrete adapters**:

```text
modules/<module-name>/
├── <moduleName>.interface.ts          # 1. Pure TS interfaces, DTOs, domain errors, constants
├── implementations/                   # 2. Concrete vendor/runtime adapters
│   └── <vendorImplementation>.ts      #    Implements the interface; uses constructor DI
└── index.ts                           # 3. Barrel export + default wired singleton instance
```

### Mandatory Rules for Modules
1. **No SDK imports in `*.interface.ts` or `shared/`**: Interface files and `shared/` contracts MUST NOT import vendor SDKs (`@google/genai`, `firebase`, `firebase-admin`, `express`, `multer`, `react`, `node:*`, etc.). They declare only pure TypeScript types, interfaces, domain constants, and domain error classes.
2. **Constructor Dependency Injection**: Concrete classes under `implementations/` accept dependencies or configuration in their constructor (with sensible defaults from module singletons when omitted) so implementations can be swapped cleanly and unit-tested offline.
3. **Import Boundary (Enforced by ESLint)**: Features, Express routes, React components, and sibling modules MUST import from `modules/<module-name>/index.ts` (or `<moduleName>.interface.ts` for types). **Do not reach directly into `implementations/`** outside module barrels/implementations. `eslint.config.mjs` enforces `no-restricted-imports` automatically on `npm run lint`.
4. **Shared Cross-Stack Contracts & Limits (`shared/`)**: Types, DTOs, and limits shared between `backend/` and `web-app/` live in `shared/types/` and `shared/config/` (single source of truth for MIME types, 12 MB upload limit, 400 px minimum dimensions, 16 projected book pages, allowed themes, and providers). Neither `backend/` nor `web-app/` may import directly from the other.
5. **Pure Domain UI**: React components (`web-app/src/components/`) and pages (`web-app/src/App.tsx`) depend on hooks/contexts and module interfaces—not directly on `firebase/*`, `fetch` URLs, or `FileReader` boilerplate.

---

## 2. Current Module Inventory

### Reusable Packages (`packages/`)
Host-app agnostic packages isolated from both `backend/` and `web-app/` (enforced by `eslint.config.mjs`):

| Package | Key Exports | Responsibility |
| :--- | :--- | :--- |
| `packages/prompt-eval-core/` | `types.ts`, `cost.ts`, `zip.ts` | Zero-dependency TS contracts, Standard/Batch (`-50%`) cost calculator, and pure ZIP archive builder |
| `packages/prompt-eval-backend/` | `promptEval.interface.ts`, `DefaultPromptEvalService`, `FilesystemPromptEvalDatasetRepository`, `FirestorePromptEvalDatasetStore`/`InMemoryPromptEvalDatasetStore`, `GeminiPromptEvalProvider`, `OpenAIPromptEvalProvider`, `FirestorePromptEvalStore`, `InMemoryPromptEvalStore`, `ResendEmailSender`/`BrevoEmailSender`/`NoopEmailSender`, `createPromptEvalRouter` | Generic multi-provider prompt & async Batch API evaluation engine, repo & app dataset management, Firestore/memory persistence, free-tier email notifications, and Express router |
| `packages/prompt-eval-frontend/` | `promptEvalClient.interface.ts`, `FetchPromptEvalClient`, `PromptEvalWorkbench`, download helpers | Generic typed HTTP client, single/ZIP/JSON download helpers, and reusable React workbench UI (image & text modalities) |

### Backend (`backend/src/modules/`)
| Module | Interface (`*.interface.ts`) | Implementation(s) (`implementations/`) | Responsibility |
| :--- | :--- | :--- | :--- |
| `config` *(simple)* | `envConfig.ts` (`ServerConfig`, `parseServerConfig`) | *(direct Zod module)* | Validates & normalizes server env vars at startup (fails fast, ignores Turnstile `"none"` placeholder) |
| `auth` | `auth.interface.ts` (`AuthTokenVerifier`, `AdminAuthContext`) | `firebaseAdminTokenVerifier.ts` | Verifies optional Bearer ID tokens (`admin` custom claim or `ADMIN_EMAILS`) |
| `beta-access` | `betaAccess.interface.ts` (`BetaAccessService`, `BetaInviteStore`) | `defaultBetaAccessService.ts`, `firestoreBetaInviteStore.ts`, `inMemoryBetaInviteStore.ts` | Invite-only beta access via signed `cs_invite` cookie, atomic Firestore quotas/refunds, expiration & admin CRUD |
| `fake-door` | `fakeDoor.interface.ts` (`FakeDoorService`, `FakeDoorStore`) | `defaultFakeDoorService.ts`, `firestoreFakeDoorStore.ts`, `inMemoryFakeDoorStore.ts` | Public Fake Door validation & GDPR waitlist via signed `cs_trial` cookie, HMAC IP cap (`2`/7d), intent deduplication, 1-page free gift & Admin summary/deletion |
| `daily-quota` | `dailyQuota.interface.ts` (`DailyQuotaService`, `DailyQuotaStore`) | `defaultDailyQuotaService.ts`, `firestoreDailyQuotaStore.ts`, `inMemoryDailyQuotaStore.ts` | Global daily AI generation cap (`MAX_DAILY_GENERATIONS`, `Europe/Rome` day) with atomic Firestore reservation & refund |
| `bot-protection` | `botProtection.interface.ts` (`BotProtectionVerifier`) | `defaultBotProtectionVerifier.ts` | Anti-bot verification (Cloudflare Turnstile / Firebase App Check) |
| `media-validation` | `mediaValidation.interface.ts` (`ServerMediaValidator`) | `bufferImageValidator.ts` | Server-side JPG/PNG/WebP/AVIF magic-bytes verification & EXIF-strip/resize (`<=1280px`) |
| `print-pdf` | `printPdf.interface.ts` (`PrintPdfGenerator`) | `sharpPdfLibGenerator.ts` | Sharp B&W print mastering (300 DPI grayscale) & A4 PDF layout (`1-up`, `2-up`, `4-up` + multi-page book PDF) |
| `free-books` | `freeBooks.interface.ts` (`FreeBooksService`, `FreeBookStore`) | `defaultFreeBooksService.ts`, `firestoreFreeBookStore.ts`, `inMemoryFreeBookStore.ts` | Thematic free coloring books shelf + dynamic landing page examples (`landing_examples`), one-time seeds, Admin unified curation & AI transformation, RAM cache & free PDF/WebP exports |
| `feedback` | `feedback.interface.ts` (`FeedbackService`, `FeedbackStore`) | `defaultFeedbackService.ts`, `firestoreFeedbackStore.ts`, `inMemoryFeedbackStore.ts` | Strictly anonymous user feedback (post-generation 1–5 rating/comment & landing generic suggestions) + Admin analytics summary |
| `social-posts` | `socialPosts.interface.ts` (`SocialPostsService`, `SocialPostStore`, `SocialPinComposer`, `SocialCopyGenerator`) | `defaultSocialPostsService.ts`, `firestoreSocialPostStore.ts`, `inMemorySocialPostStore.ts`, `sharpSocialPinComposer.ts`, `geminiSocialCopyGenerator.ts` | Admin-only Social Post Kit Scenario #1 (Pinterest `1000×1500` Sharp Pin composition, `gemini-3.1-flash-lite` SEO copy + offline fallback, server-only `social_posts` + `assets` tracker) |
| `ai-providers` | `aiProvider.interface.ts` (`ColoringProvider`, `AiProviderRegistry`, errors) | `geminiColoringProvider.ts`, `openaiColoringProvider.ts`, `defaultAiProviderRegistry.ts` | Multi-provider AI generation & provider registry |
| `prompts` | `promptRepository.interface.ts` (`PromptRepository`, `PromptBundle`, `StructuredThemePrompt`) | `filesystemPromptRepository.ts` | Loads versioned prompts (`v4` active with 5 scene variants/theme & age-gated `secondaryDetails`, plus `v3`/`v2`/`v1` baselines) from `prompts/` & `prompts/config.json` |
| `prompt-eval` | *(implements `@colorastoria/prompt-eval-backend` interfaces)* | `coloraStoriaPromptCatalog.ts`, `sharpMediaPreparer.ts` | Host-app adapter wiring `prompts/` combinations (`fedele`/`creativa` + theme/age), Sharp preprocessing/storage compression, free-tier Firestore/Email config, and `/api/admin/prompt-eval/*` router |
| `cost-estimation` *(simple)* | `rateCardCostEstimator.ts` (`calculateGenerationCost`) | *(direct typed module)* | Computes token & image generation costs per model (warns on unknown model) |

Delivery layer (`backend/src/routes/coloringRoutes.ts`, `backend/src/routes/fakeDoorRoutes.ts`, `backend/src/routes/freeBooksRoutes.ts`, `backend/src/routes/feedbackRoutes.ts`, `backend/src/routes/socialPostsRoutes.ts` & `backend/server.ts`):
- `createColoringRouter(deps: ColoringRouterDeps)` accepts injected `{ providers, auth, prompts, botProtection, mediaValidator, printPdf, betaAccess, dailyQuota, fakeDoor }` interfaces.
- `createPublicFakeDoorRouter()` & `createAdminFakeDoorRouter()` expose fake-door package intent tracking + trial grant (`/api/fake-door/intent`), optional GDPR waitlist (`/api/fake-door/waitlist`), and Admin KPIs/GDPR deletion (`/api/admin/fake-door/*`).
- `createPublicFreeBooksRouter()` & `createAdminFreeBooksRouter()` expose public free book downloads (`/api/free-books/*`, no invite required) and Admin book/drawing curation (`/api/admin/free-books/*`).
- `createPublicFeedbackRouter()` & `createAdminFeedbackRouter()` expose anonymous feedback submission (`POST /api/feedback`, honeypot + rate-limited) and Admin feedback analytics/moderation (`/api/admin/feedback/*`).
- `createAdminSocialPostsRouter()` exposes Admin-only Pinterest Pin kit endpoints (`/api/admin/social-posts/*`) with in-memory multipart upload support (`multer.memoryStorage()`).
- `createColoraStoriaPromptEvalRouter()` mounts `/api/admin/prompt-eval/*` (admin-only + rate-limited `/poll-pending` also supporting timing-safe `X-Cron-Secret`).
- `backend/server.ts` configures `helmet` CSP (`crossOriginOpenerPolicy: same-origin-allow-popups`), `trust proxy`, global JSON error handler, background batch poller, listen error handling & `SIGTERM`/`SIGINT` graceful shutdown, `/api`, serves Vite middleware only when `NODE_ENV === 'development'`, and uses `app.use(...)` (Express 5-safe) for production SPA fallback.

### Frontend (`web-app/src/modules/`)
| Module | Interface (`*.interface.ts`) | Implementation(s) (`implementations/`) | Responsibility |
| :--- | :--- | :--- | :--- |
| `auth` | `auth.interface.ts` (`AuthProviderGateway`, `AuthContextValue`) | `firebaseAuthGateway.ts` + `AuthContext.tsx` | Google popup login, session sync, DI `AuthProvider` & `useAuth()` |
| `beta-access` | `betaAccess.interface.ts` (`BetaAccessClient`, `AccessSessionResponse`) | `fetchBetaAccessClient.ts` | Typed `/api/access/*` and `/api/admin/invites*` client with cookie session credentials |
| `fake-door` | `fakeDoor.interface.ts` (`FakeDoorApiClient`, `FakeDoorApiError`) | `fetchFakeDoorClient.ts` | Typed `/api/fake-door/*` & `/api/admin/fake-door/*` client plus `CREDIT_PACKAGES` re-exports |
| `database` | `database.interface.ts` (`GenerationLogRepository`, `GenerationLogRecord`) | `firebaseAppInstance.ts`, `firestoreGenerationLogRepository.ts` | Firestore persistence, schema validation, `handleFirestoreError` |
| `coloring-api` | `coloringApi.interface.ts` (`ColoringApiClient`, `GenerateColoringResult`) | `fetchColoringApiClient.ts` | Typed `/api/*` client + proxy cookie-check detection (`fedele`/`creativa` payload isolation) |
| `media-validation` | `mediaValidation.interface.ts` (`MediaValidator`, `PhotoValidationResult`) | `browserPhotoValidator.ts` | Client-side MIME, file size, and dimension validation |
| `free-books` | `freeBooks.interface.ts` (`FreeBooksApiClient`) | `fetchFreeBooksClient.ts` | Typed `/api/free-books/*` & `/api/admin/free-books/*` client and PDF/PNG download helper |
| `feedback` | `feedback.interface.ts` (`FeedbackApiClient`) | `fetchFeedbackClient.ts` | Typed `/api/feedback` & `/api/admin/feedback*` client |
| `social-posts` | `socialPosts.interface.ts` (`SocialPostsApiClient`) | `fetchSocialPostsClient.ts` | Typed `/api/admin/social-posts/*` client and Pin image blob/download helper |
| `prompt-eval` | *(re-exports `PromptEvalApiClient` from `@colorastoria/prompt-eval-frontend`)* | `index.ts` (wired `promptEvalApiClient` singleton + `PromptEvalWorkbench`) | Typed `/api/admin/prompt-eval/*` client & reusable Prompt/Batch Lab workbench |

UI template & configuration layer (`web-app/src/` + root [DESIGN.md](DESIGN.md)):
- `DESIGN.md` & `styles/theme.css` (formal design system specification, WCAG AA/1.4.11-verified light-only `--cs-*` palette, spacing, fluid typography, icons, motion, z-index, layout & breakpoint tokens, `1120px` public / `1220px` admin containers) + `styles/main.css` (`@layer components` + `@media (forced-colors: active)`), `config/siteTemplate.ts` (editable landing/creator/feedback/fake-door copy & WebP/JPEG example slots), `config/generationPayload.ts` (pure UI-to-API request mapping), `config/adminRoutes.ts`, & `config/legalRoutes.ts` (route constants for code splitting), `components/ui/` (neo-brutalist primitives using `data-*`/`:where(...)` with zero `!important`: `UiButton` with `loading`, `UiFileButton`, `UiCard`, `UiChip`, `UiBadge`, `UiInput`, `UiSelect`, `UiTextarea`, `UiTabs`, `UiIcon`, `<dialog>` `ModalDialog`, and Top-Layer `popover` `UiToast` with semantic variants), `components/sections/` (composable landing blocks including centered sticky `Navbar`, `HeroSection` with integrated category pills + `ExamplesCarousel` / `ExampleTrio`, compact `HowItWorksSection`, inline landing upload & 2-column studio `CreatorSection` with Fake Door picker + modal + waitlist + post-generation `FeedbackForm`, `FreeBooksSection`, `FeedbackCtaSection` modal launcher, and `SiteFooter` with Admin-only Popover burger menu), and `components/` (`FakeDoorPackagesPicker`, `FakeDoorBetaModal`, `WaitlistEmailBox`, `FeedbackForm`, lazy-loaded `/admin` console `AdminPage` hosting `PromptEvalWorkbench`, `AdminFreeBooksPanel`, `AdminSocialPanel`, `AdminPinterestGuidePanel`, `AdminInvitesPanel`, `AdminFakeDoorPanel`, `AdminFeedbackPanel`, and `AdminTelemetryPanel`, plus lazy-loaded `LegalPage`).

---

## 3. Recipe: Adding a New Module or Swapping an Adapter

### Adding a New Capability (e.g., `payments/`, `notifications/`, `pdf/`, `job-queue/`)
1. Create `modules/<domain>/<domain>.interface.ts` defining the input/output DTOs and service interface (e.g., `PaymentGateway`, `EmailSender`).
2. Create `modules/<domain>/implementations/<provider>.ts` (e.g., `stripePaymentGateway.ts`, `resendEmailSender.ts`) implementing the interface.
3. Export types, implementation class, and default singleton in `modules/<domain>/index.ts`.
4. Inject the new interface into the route/context constructor (`ColoringRouterDeps`, `AuthProviderProps`, etc.) rather than instantiating vendors inline.
5. Add any required environment variables (names only, never secret values) to `.env.example` and `backend/src/modules/config/`.

### Swapping an Existing Provider or Database (Template Reuse)
- **Swap Database** (e.g., Firestore -> PostgreSQL/Cloud SQL): implement `GenerationLogRepository` in `web-app/src/modules/database/implementations/` (or a backend repository adapter) and update `modules/database/index.ts`. Zero changes needed in UI components.
- **Swap Auth** (e.g., Firebase Auth -> Auth0/Supabase): implement `AuthTokenVerifier` (backend) and `AuthProviderGateway` (frontend) and re-export in each `index.ts`.
- **Add AI Provider** (e.g., Flux/Replicate): implement `ColoringProvider` in `backend/src/modules/ai-providers/implementations/` and register it in `defaultAiProviderRegistry.ts`.

---

## 4. Firebase, Database & Security Standards

- **Never put API keys or secrets in client code or UI**: No settings/API-key forms in `web-app/`. All AI calls proxy through `/api/*`.
- **Firestore Config & Database ID**: Always initialize Firestore with `getFirestore(app, firebaseConfig.firestoreDatabaseId)` from `firebase-applet-config.json` (never assume `(default)`).
- **Connection Test**: Keep `getDocFromServer(doc(db, 'test', 'connection'))` verification inside `firebaseAppInstance.ts`.
- **Error Handling**: Keep structured JSON errors via `handleFirestoreError(err, OperationType, path)` and attach error callbacks to `onSnapshot`.
- **Rules & Blueprint**: Any schema or access change MUST stay synchronized across `firebase-blueprint.json`, `firestore.rules`, `firestoreGenerationLogRepository.ts`, `firestoreBetaInviteStore.ts`, `firestoreDailyQuotaStore.ts`, `firestoreFakeDoorStore.ts`, `firestoreFreeBookStore.ts`, `firestoreFeedbackStore.ts`, `firestoreSocialPostStore.ts`, `firestorePromptEvalStore.ts`, and `firestorePromptEvalDatasetStore.ts`. `beta_invites`, `daily_generation_quotas`, `fake_door_intents`, `fake_door_trials`, `waitlist_emails`, `free_books` (including `page_assets`), `free_books_meta`, `landing_examples` (including `assets`), `user_feedback`, `social_posts` (including `assets`), `prompt_eval_runs`, and `prompt_eval_datasets` (including their `items` subcollections) MUST remain server-only (`allow read, write: if false` in `firestore.rules`), and `generation_logs.themeId` accepts both `'fedele'` and the 6 creative `ThemeId` values. Validate rules with `npx eslint firestore.rules`.
- **In-Memory Uploads**: Uploaded user photos MUST stay strictly in memory (`multer.memoryStorage()`), never persisted to local disk.
- **Admin Diagnostics**: Detailed provider errors, token telemetry, invite CRUD, overrides, and `/api/admin/prompt-eval/*` runs MUST remain gated behind `authTokenVerifier.verifyOptionalRequest(req)` (`isAdmin === true`; `/api/admin/prompt-eval/poll-pending` additionally supports a timing-safe `X-Cron-Secret` header).

---

## 5. Prompts, Pricing, Requirements & Language Conventions

- **Prompts (`prompts/`)**: Prompts are versioned under `prompts/v*` (`v4` active with 5 structured scene variants per theme + age-gated `secondaryDetails`, `v3`/`v2`/`v1` retained for A/B comparison; `v2`+ adds `modes.json` & `ages.json` alongside `base.txt` and `themes.json`) and selected via `prompts/config.json` (`activeVersion: "latest"` or pinned) or `PROMPT_VERSION`. After editing prompt files, run `npm run prompts:sync`.
- **Pricing (`pricing/`)**: Document model pricing and cost assumptions in `pricing/` and keep rates synchronized with `rateCardCostEstimator.ts`.
- **Browser Support Policy (`web-app/` & `packages/prompt-eval-frontend/`)**: Target modern evergreen Baseline browsers (Node `>=22`/Node `24` server, `tsconfig.json` `ES2023`+). Prefer native HTML/CSS primitives (`<dialog>`, `popover`, CSS Anchor Positioning, `overscroll-behavior: contain`, `content-visibility: auto`, `field-sizing: content`) with lightweight `@supports` / JS capability checks rather than shipping external DOM polyfills.
- **Requirements Wiki (`docs/REQUIREMENTS.md`)**: **MUST stay up to date and versioned (`MAJOR.MINOR.PATCH`).** Whenever product direction, functional scope, user flows, limits, invite/monetization rules, non-functional security/privacy targets, or roadmap items change, update `docs/REQUIREMENTS.md`, bump its semantic version, and record the change in its Changelog (written in Italian).
- **Technical Wiki (`docs/WIKI.md`)**: **MUST stay up to date.** Whenever you add or remove a library, tool, security layer, module, or architectural pattern, add or update its brief plain-language entry ("Cos'è" + "Come e dov'è usato") in `docs/WIKI.md` (written in accessible Italian for the project owner).
- **Language**:
  - Source code, TypeScript symbols, comments, `AGENTS.md`, and module/root `README.md` files (except Italian-facing `infra/README.md`): **English**.
  - `docs/WIKI.md`, `docs/REQUIREMENTS.md`, and end-user UI strings in `web-app/`: **Italian** (unless localized for a new template target).

---

## 6. Verification Checklist Before Finishing Any Change

1. Run `npm run lint` (`tsc --noEmit && eslint .`) — validates TypeScript types, module boundaries (`no-restricted-imports` in `eslint.config.mjs`), and `firestore.rules` security checks in one pass.
2. Run `npm test` — verifies upload magic-bytes validation, Zod config/auth/provider selection, beta-access invites/quotas, prompt mode/theme/age combinations, and consistency across `shared/config/`, `prompts/`, and `firestore.rules`.
3. Run production bundle check: `npm run build`.
4. Confirm `docs/REQUIREMENTS.md` (with bumped version & changelog entry) and `docs/WIKI.md` are updated if any product requirements, dependencies, modules, security controls, or architectural choices changed.
5. Ensure the server boots cleanly on port `3000` and `GET /api/health` returns `{ "ok": true }`.
6. **Keep Git & Production Deploy Synchronized**: Unless the user explicitly asks to pause or review first, after all checks pass, commit and push changes to `origin/main`, apply any `firestore.rules` updates via targeted Terraform (`google_firebaserules_ruleset` + `google_firebaserules_release`), and build & deploy the pinned image digest to Cloud Run (`colorastoria`, `europe-west1`, project `gen-lang-client-0006936372`) with live smoke checks.
