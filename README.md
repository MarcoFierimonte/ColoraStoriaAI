# ColoraRicordi

Web app that turns personal photos into printable coloring-book pages using a server-side, multi-provider AI backend.

Currently operating in **Phase 1 (Private Beta)** live at **`https://coloraricordi.it`** (with automatic `301` canonical redirect from `https://www.coloraricordi.it`) for instant single-page generation and print-ready A4 PDF export, gated by personal invite codes and per-user quotas. See [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for the versioned product specification and Phase 2 roadmap.

## Repository Layout
- `AGENTS.md` — Engineering guidelines enforcing Interface vs. Implementation module separation and mandatory Wiki/Requirements maintenance.
- `DESIGN.md` — Formal neo-brutalist Design System specification (light-only policy, `--cs-*` tokens, WCAG contrast ratios, UI primitives & component state matrix).
- `docs/REQUIREMENTS.md` — Versioned Product Requirements Wiki in Italian (`v1.34.0`: Phase 1 & 1.5 Fake Door active specs, formal design system, `prompts/v4`, custom domain `coloraricordi.it`, Admin `/admin` console with Fake Door analytics, Scenario #1 Pinterest Social Post Kit & Pinterest Guide, free coloring books & landing example curation, anonymous feedback, Repo & App Datasets, unified Prompt/Batch Lab telemetry, non-functional security/cost rules, Phase 2 roadmap, and changelog).
- `docs/MARKETING.md` — Formalized Italian-market Phase 2 marketing & low-cost pricing strategy (`1.90–4.90 EUR` prepaid single-page packs, Fake Door public validation, Stripe Checkout Italy with zero-account server-side credits activated immediately via cookie + email recovery link, 100% free-tier/organic acquisition, and plain-language rationale).
- `docs/PAYMENTS.md` — Plain-language Italian functional analysis, design decisions, open choices, external prerequisites, and operational next steps for Stripe payments integration.
- `docs/LEGAL.md` — Centralized Italian legal & fiscal guide for `coloraricordi.it` (`REQ-FUT-04`): plain-language summary, blockers & solutions, practical next steps, and verified IT/EU statutory sources (Partita IVA, Forfettario vs Ordinario, ATECO 2025, INPS, VAT/TD17, Stripe Tax, withdrawal rules).
- `docs/SOCIAL_AUTOMATION.md` — Strategy and Scenario #1 implementation plan for the Admin Social Post Kit (`/admin?tab=social`) supporting assisted manual publishing starting on Pinterest (`Sharp` `1000×1500` Pins, Gemini SEO copy, Firestore server-only `social_posts` tracker, 1-click download/copy + direct links, zero OAuth/cron maintenance).
- `docs/WIKI.md` — Plain-language Italian technical wiki explaining all tools, libraries, security controls, and architectural choices.
- `shared/` — Cross-stack TypeScript domain contracts (`shared/types/`) and single-source-of-truth limits/modes/themes/ages (`shared/config/`) shared by `backend/` and `web-app/`.
- `packages/` — Generic, host-app agnostic reusable packages for multi-input Prompt & Batch API evaluation (`packages/prompt-eval-core/`, `packages/prompt-eval-backend/`, `packages/prompt-eval-frontend/`).
- `web-app/` — React + TypeScript + Tailwind CSS frontend with a neo-brutalist themeable UI (`theme.css`, `siteTemplate.ts`, `Navbar` burger menu, inline `CreatorSection`), public free coloring books shelf (`#libri-gratuiti`, `FreeBooksSection`), dedicated Admin-Only `/admin` console (`AdminPage` hosting `PromptEvalWorkbench`, `AdminFreeBooksPanel`, `AdminSocialPanel`, `AdminPinterestGuidePanel`, `AdminInvitesPanel`, `AdminFeedbackPanel`, and `AdminTelemetryPanel`), domain modules under `web-app/src/modules/`, self-hosted `@fontsource` fonts, and real-URL legal routes (`web-app/README.md`).
- `backend/` — Express + TypeScript API server with domain modules under `backend/src/modules/` (including `beta-access` invite quotas, `free-books` book PDFs & landing example assets, `social-posts` Pinterest Pin composer & SEO copy, `print-pdf` A4 mastering, and `prompt-eval` Standard/Batch testing) and Zod startup env validation (`backend/README.md`).
- `tests/` — Native Node test runner suite (`node --test`) verifying upload validation, auth/providers, beta-access quotas/revocation, free books & landing examples, prompt mode/theme/age combinations, Prompt & Batch Lab flows, PDF export, and config/rules consistency.
- `Dockerfile` & `.dockerignore` — Multi-stage non-root production container (`node:24-slim`).
- `.github/workflows/ci.yml` — Automated CI running `lint`, `test`, `build`, and `npm audit --audit-level=high`.
- `eslint.config.mjs` — Enforces module boundaries (`no-restricted-imports`) and Firestore security rules checks.
- `prompts/` — Versioned prompt library (`v4` active with 5 structured scene variants per theme and age-gated details, plus `v3`/`v2`/`v1` baselines) and `config.json` version selector (`prompts/README.md`).
- `dataset/` — Repository-backed evaluation image datasets (`dataset/<slug>/input/`, e.g. `dataset/v1`) selectable directly in `/admin` alongside app-created Firestore datasets (`dataset/README.md`).
- `pricing/` — AI model cost estimates for Standard and Batch APIs (`pricing/ai/image-generation-costs.md`).
- `infra/` — Infrastructure as Code (Terraform) to automatically provision Cloud Run, Artifact Registry, Secret Manager, Firestore, and Firebase Auth (`infra/README.md`).
- `scripts/` — One-time admin utilities (`set-admin-claim.ts`, `manage-invites.ts`).
- `firebase-blueprint.json` & `firestore.rules` — Firestore schema blueprint and hardened security rules.
- `server.ts` — Root entry point delegating to `backend/server.ts`.
- `.env.example` — Required and optional server-side environment variables.

## Quick Start
```bash
npm install
npm run dev
```

## Environment Variables
Copy `.env.example` or set secrets in Secret Manager / hosting environment:
- `AI_PROVIDER=gemini` (`gemini` or `openai`)
- `PROMPT_VERSION` — Optional override (defaults to `prompts/config.json` `activeVersion: "latest"` -> `v4`)
- `GEMINI_API_KEY` — Required for the default Gemini provider
- `GEMINI_MODEL=gemini-nano-banana-2.1` — Default high-quality raster image model (supports likeness across people, pets, toys, and landscapes)
- `OPENAI_API_KEY` / `OPENAI_MODEL=gpt-image-1` — Optional OpenAI configuration
- `ADMIN_EMAILS` — Optional comma-separated verified Google emails allowed Admin diagnostics & invite management (empty = none; prefer also setting Firebase custom claim `{ admin: true }` via `scripts/set-admin-claim.ts`)
- `BETA_INVITES_ENABLED=false` — Feature flag enabling beta invite-code redemption (`cs_invite`), `/api/admin/invites*`, and the Admin Invites panel (defaults to `true` only when omitted and `BETA_INVITE_REQUIRED=true`)
- `BETA_INVITE_REQUIRED=false` — Set `true` (with `BETA_INVITES_ENABLED=true`) to gate generation and PDF export behind personal Firestore invite codes (`beta_invites`) while keeping the landing page public
- `BETA_SESSION_SECRET` — HMAC-SHA256 signing secret (>= 16 chars required in production when `BETA_INVITES_ENABLED=true`, `BETA_INVITE_REQUIRED=true`, or `FAKE_DOOR_ENABLED=true`) for signed `HttpOnly` session cookies (`cs_invite` / `cs_trial`)
- `TURNSTILE_SECRET_KEY` / `VITE_TURNSTILE_SITE_KEY` — Optional free Cloudflare Turnstile anti-bot keys
- `APP_CHECK_ENABLED` — Set `true` if using Firebase App Check instead of Turnstile
- `BOT_PROTECTION_REQUIRED` — Set `true`/`false` to explicitly require or disable anti-bot verification
- `MAX_DAILY_GENERATIONS=50` — Global daily AI generation cap (integer `0`–`100000`, `0` disables the quota; day resets on the `Europe/Rome` calendar)
- `DAILY_QUOTA_STORE=firestore` — Daily quota persistence adapter (`firestore` production default | `memory` local dev default)
- `FEEDBACK_STORE=firestore` — Feedback persistence adapter (`firestore` production default | `memory` local dev default)
- `SOCIAL_POSTS_STORE=firestore` — Admin Social Post Kit persistence adapter (`firestore` production default | `memory` local dev default)
- `EMAIL_PROVIDER` — Optional free-tier transactional email adapter for Admin Prompt & Batch Lab notifications (`resend` 3,000/mo free, `brevo` 300/day free, or `none`)
- `RESEND_API_KEY` / `BREVO_API_KEY` — Optional API key for the selected `EMAIL_PROVIDER`
- `EMAIL_FROM` — Optional sender address for Prompt & Batch Lab result emails (e.g., `ColoraRicordi Prompt Lab <onboarding@resend.dev>`)
- `APP_BASE_URL` — Public canonical app URL (e.g. `https://coloraricordi.it`) used for canonical `301`/`308` `www.` → apex redirects in `backend/server.ts`, Pinterest Pin destination links, and `/admin?tab=prompt-lab&run=<runId>` email deep links
- `PROMPT_EVAL_CRON_SECRET` — Optional shared secret (`>= 16` chars) authorizing free-tier Cloud Scheduler `POST /api/admin/prompt-eval/poll-pending` requests via `X-Cron-Secret`
- `PROMPT_EVAL_STORE` — Storage adapter for Admin Prompt & Batch Lab runs (`firestore` free tier by default, or `memory` for local dev without GCP credentials)
- `FAKE_DOOR_ENABLED` — Enables public Fake Door validation (`Mini 3` / `Standard 6` / `Convenienza 12` credit cards triggering transparent Beta notice + `1` free trial generation without email, preserving priority for Admin and `cs_invite`)
- `FAKE_DOOR_STORE` — Persistence adapter for Fake Door intents and trials (`firestore` in production, `memory` in dev)
- `FAKE_DOOR_TRIAL_COOLDOWN_DAYS` / `FAKE_DOOR_MAX_TRIALS_PER_IP` — Rolling window and IP cap for free trial grants (defaults: `7` days / `2` trials per HMAC-hashed IP)

## Architecture & Product Phases

Solid boxes show **Phase 1 (Implemented — Private Beta & Optional Public Fake Door Validation)**; dashed grey boxes show **Phase 2 (Future Roadmap)**.

```mermaid
flowchart LR
  subgraph Client["Frontend (web-app/)"]
    Landing["Public Neo-Brutalist Landing<br/>theme.css + siteTemplate.ts + Legal Routes + SEO<br/>(Implemented)"]:::done
    Creator["CreatorSection & ExamplesCarousel<br/>Inline Upload, Invite Gate / Fake Door Packages, Fedele vs Creativa<br/>A4 PDF & PNG Download<br/>(Implemented)"]:::done
    Books["Free Books Shelf (#libri-gratuiti)<br/>Thematic Books, Animated Book Modal<br/>& Full-Book A4 PDF<br/>(Implemented)"]:::done
    AdminUI["Admin-Only Console (/admin via Burger Menu)<br/>Prompt & Batch Lab, Free Books, Social, Invites<br/>Fake Door KPIs & Cost Telemetry<br/>(Implemented)"]:::done
    BookUI["Multi-Page Book UI (10–15 Photos)<br/>Cover Title & Order Flow<br/>(Phase 2 Roadmap)"]:::pending
  end

  subgraph Firebase["Firebase (Auth & Firestore)"]
    FirebaseAuth["Firebase Auth (Google Popup)<br/>Admin Sign-In<br/>(Implemented)"]:::done
    Firestore["Cloud Firestore + Hardened Rules<br/>beta_invites, fake_door_*, free_books, social_posts (server-only)<br/>+ generation_logs<br/>(Implemented)"]:::done
  end

  subgraph Server["Backend (backend/ + packages/)"]
    BetaGate["beta-access & fake-door Modules<br/>HMAC Cookies (cs_invite / cs_trial) + Atomic Quotas & Refunds<br/>(Implemented)"]:::done
    API["Express API (/api/coloring/*, /api/fake-door/*, /api/free-books/* & /api/admin/*)<br/>In-Memory Multer, Sharp Mastering, Book PDFs & Batch Lab<br/>(Implemented)"]:::done
    Prompts["Versioned Prompts (prompts/v4)<br/>5 Scene Variants/Theme + Fedele Isolation & Age Gates<br/>(Implemented)"]:::done
    JobQueue["Async Book Job Queue &<br/>Post-Beta Monetization / Email<br/>(Phase 2 Roadmap)"]:::pending
  end

  subgraph External["AI Providers & Future Services"]
    Gemini["Google Gemini (gemini-nano-banana-2.1)<br/>Raster / SVG Line-Art Generation<br/>(Active)"]:::done
    OpenAI["OpenAI Image Adapter (gpt-image-1)<br/>(Pre-wired via Env)"]:::done
    Monetization["Stripe Checkout Italy &<br/>Zero-Account Credit Packs<br/>+ Email Recovery (Phase 2)"]:::pending
  end

  Landing --> Creator
  Landing --> Books
  Books -->|"GET /api/free-books/*"| API
  Creator -->|"POST intent / photo + mode (+ theme/age)"| API
  AdminUI -->|"signInWithPopup"| FirebaseAuth
  AdminUI -->|"Bearer ID Token + Invite/FakeDoor CRUD"| API
  AdminUI -->|"Save & query cost logs"| Firestore
  BookUI -.->|"10–15 photos + book order"| Monetization

  API --> BetaGate
  BetaGate -->|"Atomic tx / revoke check"| Firestore
  API --> Prompts
  API --> Gemini
  API -.->|"Switch via env / admin"| OpenAI
  Monetization -.-> JobQueue

  classDef done fill:#ecfdf5,stroke:#15803d,stroke-width:2px,color:#14532d
  classDef pending fill:#f4f4f5,stroke:#a1a1aa,stroke-width:1.5px,stroke-dasharray:5 5,color:#71717a
```

### Status Summary
- **Implemented (Phase 1 & 1.5 — Private Beta + Fake Door Validation):** Neo-brutalist themeable landing UI (`theme.css`, `siteTemplate.ts`, `Navbar` burger menu, fixed-position 6-example `ExamplesCarousel` hero slider, inline `CreatorSection`), unlocked SEO (`robots.txt` + `sitemap.xml`), real-URL legal routes, **Fedele alla foto** vs **Creativa** (`prompts/v4` with 5 structured variants per theme + age-gated details), single-photo validation (`JPG/PNG/WebP/AVIF`) & EXIF/resize (`<=1280px`), print-ready A4 PDF & PNG download, public free coloring books shelf (`#libri-gratuiti`), Admin curation (`free-books`), Admin Social Post Kit Scenario #1 for Pinterest (`social-posts`, `/admin?tab=social`), personal Firestore invite access (`beta-access`), **Fake Door Beta Validation** (`fake-door`, `FakeDoorPackagesPicker` `3/6/12` pages + honest beta modal granting 1 free trial generation + `/admin?tab=fake-door`), dedicated Admin-Only `/admin` console (also hosting `packages/prompt-eval-*`, `AdminInvitesPanel`, `AdminFeedbackPanel`, `AdminTelemetryPanel`), and Terraform IaC (`infra/`).
- **Planned for Phase 2 (Future Roadmap):** Real prepaid single-page credit packs (`1.90–4.90 EUR`, up to `12` pages, no subscription) via Stripe Checkout Italy with zero-account server-side credits (immediate `HttpOnly` cookie activation on the paying device + email recovery link for other devices), free watermarked preview without registration, Scenario #2+ expansion of the Admin Social Post Kit, optional multi-page coloring book composition (`10–15` photos + cover), and final commercial/tax setup (P.IVA).

## Scripts
- `npm run dev` — Starts Express + Vite dev server (`NODE_ENV=development`) on port `3000`.
- `npm run build` — Builds `web-app/` into `dist/`.
- `npm run start` — Runs the production server (`NODE_ENV=production`) on port `3000`.
- `npm run lint` — Runs TypeScript checks (`tsc --noEmit`) and ESLint architectural & Firestore rules checks (`eslint .`).
- `npm test` — Runs all unit, beta-access, PDF, image validation, prompt combination, and consistency tests (`node --test tests/*.test.ts`).
- `npm run prompts:sync` — Regenerates `manual-test.json` inside every `prompts/v*` folder.

## Deploy on Cloud Run (Terraform Free Tier & Container)

The repository includes full Terraform IaC (`infra/`) and a multi-stage `Dockerfile` (`node:24-slim`, production-only `npm ci --omit=dev`, non-root `USER node`, `PORT=8080`):

1. **Provision with Terraform (`infra/`)**:
   Configures Cloud Run v2 (`min_instances = 0`, `max_instances = 2`, `concurrency = 10`, `1Gi`, `APP_BASE_URL` derived from `custom_domain`), Secret Manager (`GEMINI_API_KEY`, `BETA_SESSION_SECRET`, optional `TURNSTILE_SECRET_KEY`), Firestore Native DB, hardened `firestore.rules`, Firebase Web App, Identity Platform (`authorized_domains` including `custom_domain` and `www.<custom_domain>`, e.g. `coloraricordi.it`), and least-privilege Service Account. Note that `VITE_TURNSTILE_SITE_KEY` is baked into the frontend bundle at container build time (`Dockerfile` `ARG VITE_TURNSTILE_SITE_KEY`), while `TURNSTILE_SECRET_KEY` and `BOT_PROTECTION_REQUIRED` are configured at Cloud Run runtime. See [infra/README.md](infra/README.md).
2. **Custom Domain & Managed HTTPS (0 EUR/month)**:
   `https://coloraricordi.it` and `https://www.coloraricordi.it` are mapped directly to Cloud Run (`europe-west1`) via **Cloud Run Domain Mapping** with Google-managed TLS certificates, Aruba DNS (`4× A` + `4× AAAA` at apex, `CNAME www -> ghs.googlehosted.com.`, plus Google Search Console `TXT`), and Express `301`/`308` canonical redirect from `www.` to apex. See [infra/README.md](infra/README.md).
3. **Build & Roll Out Updates**:
   ```bash
   IMAGE="europe-west1-docker.pkg.dev/<PROJECT_ID>/colorastoria-repo/colorastoria:latest"
   gcloud builds submit --project="<PROJECT_ID>" --region=europe-west1 --tag="$IMAGE" .
   gcloud run services update colorastoria --project="<PROJECT_ID>" --region=europe-west1 --image="$IMAGE"
   ```
4. **Seed Invites & Admin Claim**:
   ```bash
   npx tsx scripts/manage-invites.ts create --label "Marco" --code MARCO-BETA --max 50
   npx tsx scripts/set-admin-claim.ts admin@yourdomain.com
   ```
5. **GCP Console Safety Defaults**:
   Keep billing budget alerts configured, restrict `GEMINI_API_KEY` solely to *Generative Language API*, and restrict the public Firebase Web API key to your Cloud Run / custom domains.
