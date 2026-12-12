# Wiki Tecnica di ColoraRicordi

Guida rapida, chiara e senza gergo inutile per capire **cos’è**, **a cosa serve** e **dov’è usato** ogni scelta architetturale, controllo di sicurezza, libreria e strumento presente in questo progetto.

> **Nota per chi sviluppa (e per gli AI Agent):** questo file spiega *come* è costruito il progetto (architettura e librerie); i requisiti funzionali, non-funzionali e la roadmap sono invece versionati in [`docs/REQUIREMENTS.md`](REQUIREMENTS.md). Entrambi vanno tenuti aggiornati (vedi `AGENTS.md`).

---

## Indice rapido
1. [Architettura & Organizzazione del Codice](#1-architettura--organizzazione-del-codice)
2. [Sicurezza Server & Protezione Anti-Abuso](#2-sicurezza-server--protezione-anti-abuso)
3. [Backend, Server & Intelligenza Artificiale](#3-backend-server--intelligenza-artificiale)
4. [Frontend & Interfaccia Utente](#4-frontend--interfaccia-utente)
5. [Database & Autenticazione (Firebase)](#5-database--autenticazione-firebase)
6. [Qualità del Codice, Build & Deploy](#6-qualità-del-codice-build--deploy)

---

## 1. Architettura & Organizzazione del Codice

### Monorepo leggero (`web-app/`, `backend/`, `shared/`, `packages/`)
- **Cos’è:** La separazione in cartelle principali nello stesso repository: il sito mostrato nel browser (`web-app/`), il server API (`backend/`), i contratti comuni (`shared/`) e i pacchetti generici riutilizzabili (`packages/`).
- **Come e dov’è usato:** `backend/` non può importare codice da `web-app/` e viceversa; tutto ciò che serve a entrambi passa da `shared/types/`. I pacchetti in `packages/prompt-eval-*` sono isolati anche rispetto all’app host (`backend/` e `web-app/`), così da poter essere riutilizzati in altri progetti. Tutte queste regole sono controllate automaticamente da ESLint (`eslint.config.mjs`).

### Pacchetti Riutilizzabili per Valutazione Prompt (`packages/prompt-eval-*`)
- **Cos’è:** Tre pacchetti modulari e generici (`prompt-eval-core`, `prompt-eval-backend`, `prompt-eval-frontend`) progettati per testare prompt su più immagini o input testuali, confrontare **API Standard** e **Batch API (-50%)**, scaricare i risultati in `.zip`, ricevere email al termine dei job asincroni e salvare voti/note per ogni esecuzione e singola immagine.
- **Come e dov’è usato:**
  - `packages/prompt-eval-core/`: tipi puri, calcolo costi Standard/Batch e generatore `.zip` puro in TypeScript (zero dipendenze esterne).
  - `packages/prompt-eval-backend/`: provider Gemini Batch (`@google/genai` `ai.batches` con inline o Files API JSONL) e OpenAI Batch (`/v1/files` + `/v1/batches`), persistenza Firestore Free Tier a sottocollezione per singola immagine (`prompt_eval_runs/{runId}/items/{itemId}`), adapter email Free Tier (**Resend** 3.000/mese o **Brevo** 300/giorno via `fetch` nativo) e router Express `createPromptEvalRouter` (con endpoint `POST /poll-pending` protetto anche da `X-Cron-Secret` per Google Cloud Scheduler free tier).
  - `packages/prompt-eval-frontend/`: client HTTP tipizzato (`FetchPromptEvalClient`), helper download singolo/ZIP e workbench React `PromptEvalWorkbench`.
  - L’adattamento specifico per ColoraRicordi vive nel sottile modulo `backend/src/modules/prompt-eval/` (`ColoraStoriaPromptCatalogResolver` + `SharpPromptEvalMediaPreparer`) e nel barrel `web-app/src/modules/prompt-eval/`.

### Moduli con Interfaccia vs Implementazione (`*.interface.ts` + `implementations/`)
- **Cos’è:** Un pattern architetturale (simile a una "presa elettrica" e alla sua "spina") che separa **cosa** fa un modulo (l’interfaccia pura in TypeScript) da **come** lo fa tecnicamente con una specifica libreria esterna (l’implementazione).
- **Come e dov’è usato:** Ogni dominio collegato a servizi esterni in `backend/src/modules/` e `web-app/src/modules/` ha `<nome>.interface.ts` (senza import di librerie esterne), `implementations/*.ts` (es. Gemini, Firebase, Cloudflare) e `index.ts` (punto unico di accesso). Se domani vuoi cambiare database o provider AI, sostituisci solo l’implementazione senza toccare la UI o le route Express.

### Dependency Injection (DI)
- **Cos’è:** Invece di creare gli strumenti direttamente dentro una funzione o route, glieli "passi da fuori" come parametri.
- **Come e dov’è usato:** `createColoringRouter(deps)` in `backend/src/routes/coloringRoutes.ts` e `AuthProvider` in `web-app/src/modules/auth/` ricevono interfacce (`providers`, `auth`, `botProtection`, `mediaValidator`, `prompts`), rendendo il codice modulare e facilmente testabile.

### Regola "Interfaccia solo se serve" (`*.interface.ts` vs moduli diretti)
- **Cos’è:** La regola pratica per non scrivere file superflui: usiamo il pattern completo **Interfaccia + Implementazione** solo dove serve davvero poter cambiare fornitore o servizio esterno (`ai-providers`, `auth`, `database`, `bot-protection`, `media-validation`, `prompts`, futuri `payments`/`email`). Moduli interni come `config` e `cost-estimation` restano funzioni/moduli diretti e leggeri.
- **Come e dov’è usato:** Documentato in `AGENTS.md` e applicato in `backend/src/modules/` e `web-app/src/modules/`.

### `shared/types/` e `shared/config/` (Fonte unica di verità)
- **Cos’è:** Un’unica cartella condivisa tra client e server (*Single Source of Truth*) per evitare costanti duplicate o disallineate.
- **Come e dov’è usato:** `shared/config/limits.ts` centralizza tipi MIME accettati, limite `12 MB`, risoluzione minima `400×400 px`, `10–15` foto libro, `16` pagine proiettate, lista dei 6 temi (`ALLOWED_THEME_IDS`) e provider (`SUPPORTED_PROVIDER_IDS`). `shared/types/coloring.ts` definisce invece tutti i DTO delle API. Sia `backend/` sia `web-app/` importano da qui.

### Prompt Versionati (`prompts/` — `v4` attiva con varianti per tema)
- **Cos’è:** Le istruzioni testuali inviate all’AI tenute in file separati dal codice sorgente, divise per versione (`v1`..`v4`). Dalla `v4`, ogni tema in `themes.json` definisce un pool strutturato di 5 scenari/composizioni diverse e dettagli secondari attivati solo per le fasce d’età più grandi (`5-7`, `8+`).
- **Come e dov’è usato:** `prompts/config.json` sceglie la versione attiva (`"latest"` → `v4`). `FilesystemPromptRepository` seleziona casualmente una variante ad ogni generazione utente (o la ruota deterministicamente per ciascuna immagine nei run Batch/Standard tramite `ColoraStoriaPromptCatalogResolver.resolveItemPrompt`), garantendo varietà reale tra i disegni.

### `NODE_ENV` esplicito (`development` vs `production`)
- **Cos’è:** La variabile standard di Node.js che dice al server se sta girando sul PC di sviluppo oppure online davanti agli utenti reali.
- **Come e dov’è usato:** In `package.json`, `npm run dev` imposta `NODE_ENV=development` (avvia Vite per lo sviluppo live) e `npm run start` imposta `NODE_ENV=production node server.ts` (serve solo i file statici compilati in `dist/`, senza mai esporre strumenti di sviluppo).

---

## 2. Sicurezza Server & Protezione Anti-Abuso

### `helmet` & Content-Security-Policy (CSP)
- **Cos’è:** Un middleware di sicurezza per Express che aggiunge automaticamente intestazioni HTTP protettive nelle risposte del server. La **CSP** dice al browser esattamente da quali domini può scaricare script, font, immagini o aprire frame, bloccando attacchi XSS (script malevoli iniettati) e clickjacking.
- **Come e dov’è usato:** Configurato in `backend/server.ts`. Imposta anche `crossOriginOpenerPolicy: 'same-origin-allow-popups'` e autorizza in `scriptSrc`/`connectSrc`/`workerSrc`/`childSrc`/`frameSrc` i domini e protocolli necessari per Cloudflare Turnstile (`data:`, `blob:`, `*.cloudflare.com`, `challenges.cloudflare.com`, `*.cloudflarecaptcha.com`) e Firebase Google Sign-In (`apis.google.com`, `www.gstatic.com`, `*.firebaseapp.com`, `*.web.app`), oltre a `frameAncestors` per l’anteprima AI Studio e `upgradeInsecureRequests` solo in produzione.

### Disattivazione `X-Powered-By` & `trust proxy`
- **Cos’è:** Due impostazioni Express di sicurezza e rete. `disable('x-powered-by')` nasconde che il server usa Express (meno info utili per chi attacca); `set('trust proxy', 1)` dice a Express di leggere l’IP reale del visitatore dall’header `X-Forwarded-For` invece dell’IP interno del bilanciatore di Cloud Run.
- **Come e dov’è usato:** In `backend/server.ts`. Senza `trust proxy`, il rate limiter vedrebbe tutti gli utenti con lo stesso IP del proxy Cloud Run e bloccherebbe tutti insieme.

### Rate Limiting (`express-rate-limit`)
- **Cos’è:** Un "contagiri" che limita quante richieste può fare lo stesso indirizzo IP in un certo intervallo di tempo.
- **Come e dov’è usato:** In `backend/src/routes/coloringRoutes.ts` su `POST /api/coloring/generate`: massimo **15 generazioni ogni 15 minuti** per IP, **30** per `export-pdf` e **20** per `/api/access/redeem`; in `backend/src/routes/feedbackRoutes.ts` su `POST /api/feedback`: massimo **15 invii ogni 15 minuti** per IP (affiancato a un campo honeypot anti-spam invisibile); inoltre in `packages/prompt-eval-backend/src/router.ts` su `POST /api/admin/prompt-eval/poll-pending`: massimo **60 richieste ogni 15 minuti** per IP. Oltre quella soglia risponde `HTTP 429` evitando che qualcuno prosciughi quota o budget con script automatici.

### Accesso su Invito & Quote per Tester (`beta-access`, controllato da `BETA_INVITES_ENABLED`)
- **Cos’è:** Sistema opzionale ad inviti personali salvati su Firestore (`beta_invites`) con limite numerico di generazioni per utente, eventuale data di scadenza e revoca istantanea, attivabile/disattivabile tramite la feature flag `BETA_INVITES_ENABLED` (`false` nel lancio pubblico Fake Door). La sessione dell’ospite usa un cookie `HttpOnly` firmato con HMAC-SHA256 (`BETA_SESSION_SECRET`), ma ogni richiesta di generazione o stampa PDF ricontrolla in tempo reale lo stato su Firestore tramite transazione atomica (e rimborsa automaticamente il credito se la chiamata AI fallisce). Quando `BETA_INVITES_ENABLED=false`, riscatto codici, cookie `cs_invite`, rotte `/api/admin/invites*` e scheda Admin risultano disattivati e nascosti.
- **Come e dov’è usato:** Modulo `backend/src/modules/beta-access/` (`DefaultBetaAccessService` + `FirestoreBetaInviteStore`), flag `BETA_INVITES_ENABLED` in `backend/src/modules/config/envConfig.ts` e `infra/cloud_run.tf`, client `web-app/src/modules/beta-access/`, blocco condizionale in `CreatorSection.tsx`, pannello `AdminInvitesPanel.tsx` (visibile in `/admin` e nel footer Admin solo quando `betaInvitesEnabled=true`) e script CLI `scripts/manage-invites.ts`. L’amministratore autenticato con Google (`Area riservata`) salta automaticamente il blocco inviti.

### Tetto Giornaliero Globale (`daily-quota`)
- **Cos’è:** Un contatore di sicurezza globale che limita quante illustrazioni AI l’intera app può generare ogni giorno (predefinito a `50` al giorno sul fuso orario italiano `Europe/Rome`), proteggendo il credito API anche se più invitati generassero contemporaneamente. Se la chiamata verso Gemini fallisce, il posto giornaliero viene rimborsato subito in modo che gli errori non consumino il tetto.
- **Come e dov’è usato:** Modulo `backend/src/modules/daily-quota/` (`DefaultDailyQuotaService` + `FirestoreDailyQuotaStore` su collezione server-only `daily_generation_quotas/{YYYY-MM-DD}`, configurabile via `MAX_DAILY_GENERATIONS` e `DAILY_QUOTA_STORE`), collegato in pre-check e prenotazione atomica dentro `POST /api/coloring/generate` (`backend/src/routes/coloringRoutes.ts`).

### Protezione Anti-Bot (`Cloudflare Turnstile` / `Firebase App Check`)
- **Cos’è:** Un controllo che verifica che a premere "Genera" sia un browser/utente reale e non uno script automatico (bot):
  - **Cloudflare Turnstile:** alternativa gratuita e leggera ai vecchi CAPTCHA a semafori; verifica il visitatore in modo trasparente generando un token temporaneo.
  - **Firebase App Check:** servizio Firebase che attesta che la richiesta arriva davvero dalla tua app registrata.
- **Come e dov’è usato:** Modulo `backend/src/modules/bot-protection/` (`DefaultBotProtectionVerifier`) eseguito su `POST /api/coloring/generate` **prima** di caricare la foto in RAM. Lato client, `web-app/src/components/TurnstileWidget.tsx` mostra il widget Turnstile automaticamente quando `VITE_TURNSTILE_SITE_KEY` è incorporata nel bundle Vite in fase di build container (`Dockerfile` `--build-arg`, mentre `TURNSTILE_SECRET_KEY` e `BOT_PROTECTION_REQUIRED` restano variabili runtime di Cloud Run).

### `multer` (con `memoryStorage`)
- **Cos’è:** La libreria Node/Express standard per leggere i file inviati dai form HTML (`multipart/form-data`). Con `memoryStorage`, il file rimane **solo nella memoria RAM** per la durata della richiesta e non viene mai scritto su disco.
- **Come e dov’è usato:** In `backend/src/routes/coloringRoutes.ts` per ricevere `photo`, con limite massimo di **1 file** e **12 MB**. Appena la richiesta termina, il buffer sparisce dalla RAM garantendo la privacy delle foto.

### Validazione Magic Bytes & Dimensioni lato server (`BufferImageValidator`)
- **Cos’è:** I **magic bytes** sono i primissimi byte all’interno di un file che ne identificano il formato reale (es. `FF D8 FF` per JPEG, `89 50 4E 47` per PNG, `RIFF...WEBP` per WebP), indipendentemente da come l’utente ha rinominato il file.
- **Come e dov’è usato:** Modulo `backend/src/modules/media-validation/` (`BufferImageValidator`). Controlla che il file caricato sia davvero un JPEG/PNG/WebP coerente, legge larghezza e altezza reali dai metadati binari e rifiuta immagini sotto `400×400 px` o sopra `16000×16000 px` prima ancora di chiamare l’AI.

### Error Handler Globale & Errori Sanitizzati
- **Cos’è:** Un "paracadute" finale in Express che intercetta qualsiasi errore imprevisto evitando di mandare al browser stack trace o dettagli interni del server.
- **Come e dov’è usato:** In fondo a `backend/server.ts` risponde sempre con un JSON generico. Nei provider AI (`GeminiColoringProvider`, `OpenAIColoringProvider`), gli errori verso gli utenti normali mostrano solo messaggi generici (mappati su `error.status`), mentre i dettagli tecnici vengono salvati nei log server e mostrati solo all’Admin autenticato.

### Cloud Secret Manager & Restrizione delle API Key (GCP)
- **Cos’è:** Il "caveau" sicuro di Google Cloud per salvare password e API key (`GEMINI_API_KEY`, `TURNSTILE_SECRET_KEY`), invece di lasciarle scritte in chiaro dentro file o variabili d’ambiente visibili.
- **Come e dov’è usato:** Documentato in `README.md` (`--set-secrets` al deploy su Cloud Run), insieme ai limiti `--max-instances 2 --concurrency 10`, ai Budget Alert di fatturazione e alle restrizioni delle API key in Console GCP (referrer HTTP per la chiave web Firebase e sola *Generative Language API* per Gemini).

---

## 3. Backend, Server & Intelligenza Artificiale

### Node.js 22 & `tsx`
- **Cos’è:** **Node.js** è il motore che esegue JavaScript/TypeScript sul server (dalla versione 22 legge direttamente file `.ts` con sintassi erasable senza compilazione preventiva). **`tsx`** è il runner veloce usato in sviluppo.
- **Come e dov’è usato:** `npm run start` usa `node server.ts` direttamente; `npm run dev` usa `tsx server.ts` per avviare l’ambiente di sviluppo.

### Express 5 (`express`)
- **Cos’è:** Il framework web più diffuso per Node.js per creare API HTTP (`/api/...`) e servire file statici.
- **Come e dov’è usato:** `backend/server.ts` crea l’app Express, monta le route di `backend/src/routes/coloringRoutes.ts` (`/api/health` che restituisce `{ ok: true }`, `/api/admin/session`, `/api/coloring/generate`) e gestisce il fallback SPA.

### Google GenAI SDK (`@google/genai`)
- **Cos’è:** La libreria ufficiale di Google per chiamare i modelli Gemini.
- **Come e dov’è usato:** Incapsulata esclusivamente dentro `backend/src/modules/ai-providers/implementations/geminiColoringProvider.ts`. Supporta sia la generazione immagine raster ad alta fedeltà fisionomica (`gemini-nano-banana-2.1`, predefinito) sia la modalità vettoriale SVG (`gemini-4-hydrogen`). Se Gemini applica un blocco di sicurezza (`blockReason`/`finishReason`), `isGeminiSafetyBlocked` mappa la risposta su HTTP `422` con un messaggio italiano rassicurante sul mancato consumo di crediti (riaccreditati automaticamente da `refundGeneration`).

### OpenAI Image API (via `fetch`)
- **Cos’è:** Adapter HTTP verso l’endpoint `/v1/images/edits` di OpenAI tramite `fetch` nativo di Node.
- **Come e dov’è usato:** `backend/src/modules/ai-providers/implementations/openaiColoringProvider.ts`, attivabile tramite `AI_PROVIDER=openai` o selettore Admin se `OPENAI_API_KEY` è configurata.

### Cost Estimation (`calculateGenerationCost`)
- **Cos’è:** Modulo di calcolo che traduce i token consumati in input/output e cache in una stima economica in dollari (singola pagina e proiezione su `PROJECTED_BOOK_PAGES = 16` pagine). Se incontra un modello non presente nel listino, stampa un `console.warn` invece di ignorarlo in silenzio.
- **Come e dov’è usato:** `backend/src/modules/cost-estimation/rateCardCostEstimator.ts` (sincronizzato con i prezzi documentati in `pricing/`). I risultati arrivano solo nella telemetria Admin.

### Elaborazione Immagini & Print Mastering (`sharp`)
- **Cos’è:** Libreria Node.js ad alte prestazioni per manipolare immagini in memoria RAM.
- **Come e dov’è usato:** Usata in due punti chiave:
  1. **Ottimizzazione Input (`BufferImageValidator.prepareForAi`)**: prima di inviare la foto a Gemini/OpenAI, raddrizza automaticamente l’orientamento EXIF, elimina i dati GPS/privacy e ridimensiona il lato lungo a max `1280 px` (meno banda e meno token).
  2. **Pre-stampa (`SharpPdfLibGenerator`)**: converte l’illustrazione in scala di grigi pura (zero spreco di inchiostro CMYK), forza lo sfondo a bianco assoluto (`#FFFFFF`) e porta la risoluzione a `300 DPI` reali per la cella A4 scelta.
  3. **Composizione Pin Pinterest (`SharpSocialPinComposer`)**: compone in RAM i Pin verticali `1000×1500 px` (`2:3`) in stile neo-brutalist (*Prima → Dopo* e *Disegno Gratuito*) usando `fontconfig` + `fonts-dejavu-core` nel container Docker.

### Generazione PDF da Stampa (`pdf-lib`)
- **Cos’è:** Libreria JavaScript pura per creare e impaginare file PDF standard lato server senza browser headless pesanti.
- **Come e dov’è usato:** Modulo `backend/src/modules/print-pdf/` esposto su `POST /api/coloring/export-pdf` e sui libri gratuiti. Impagina il disegno in A4 con margini sicuri da `12 mm` (**1 copia**, **2 copie** o **4 copie** con linee di taglio tratteggiate) e applica nel margine inferiore di ogni pagina la firma discreta `Creato con ColoraRicordi · coloraricordi.it`.

### Validazione configurazione all’avvio (`zod`) & Graceful Shutdown
- **Cos’è:** `zod` è una libreria di validazione rigorosa degli schemi dati. Qui controlla tutte le variabili d’ambiente all’avvio del server: se `PORT` non è un numero valido, `AI_PROVIDER` è sbagliato o `ADMIN_EMAILS` contiene un’email non valida, il server rifiuta di partire subito con un errore chiaro. Il **Graceful Shutdown** (`SIGTERM`/`SIGINT`) fa sì che Cloud Run chiuda le connessioni HTTP in corso prima di spegnere il container.
- **Come e dov’è usato:** `backend/src/modules/config/envConfig.ts` (`parseServerConfig`) e `backend/server.ts`.

---

## 4. Frontend & Interfaccia Utente

### React 19 (`react`, `react-dom`)
- **Cos’è:** La libreria per costruire interfacce web a componenti reattivi.
- **Come e dov’è usato:** Tutto il frontend in `web-app/src/` (`App.tsx`, `components/`, `AuthContext.tsx`).

### Vite (`vite`, `@vitejs/plugin-react`)
- **Cos’è:** Il build tool moderno che compila TypeScript/React/CSS velocemente in sviluppo e crea il pacchetto ottimizzato in `dist/` per la produzione.
- **Come e dov’è usato:** Configurato in `web-app/vite.config.ts`. In sviluppo viene montato dentro Express solo quando `NODE_ENV === 'development'`.

### Tailwind CSS v4 (`tailwindcss`, `@tailwindcss/vite`)
- **Cos’è:** Framework CSS basato su classi utility (`p-4`, `rounded-xl`, `text-zinc-900`) per stilare i componenti senza fogli CSS complessi.
- **Come e dov’è usato:** Importato via `@import "tailwindcss";` in `web-app/src/styles/main.css` e usato in tutti i componenti React.

### Lucide React (`lucide-react`)
- **Cos’è:** Raccolta di icone SVG pulite e leggere importabili come normali componenti React (solo le icone usate entrano nel bundle finale).
- **Come e dov’è usato:** Pulsanti, step visivi, anteprime e pannello Admin in `web-app/src/App.tsx` e `web-app/src/components/`.

### Design System Templetizzabile (`DESIGN.md` + `theme.css` + `siteTemplate.ts` + `components/ui/` & `sections/`)
- **Cos’è:** Specifica formale (`DESIGN.md` nella root) e separazione tra token visivi CSS (`web-app/src/styles/theme.css`: palette light-only verificata WCAG AA/1.4.11 con `--cs-ink-muted` `#454a6d` e `--cs-pink-strong` `#c92a63`, scala spacing 4px `--cs-space-*`, tipografia fluida `--cs-text-*`, dimensioni icone `--cs-icon-*`, motion `--cs-duration-*`/`--cs-easing-*`, layer `--cs-z-*`, breakpoint `--cs-bp-*`, container `1120px` / `1220px` e `--cs-sheet-preview-height`, bordi spessi `3px`, ombre nette neo-brutalist, `accent-color` ad alto contrasto, `text-wrap` bilanciato/anti-orfani, supporto `@media (forced-colors: active)`, proprietà di trasformazione indipendenti `rotate`/`translate`, `scroll-margin-top` su `:target` per le ancore sotto l’header sticky, font e raggio), configurazione dati dei testi/esempi in formato `.webp` e `.jpg` (`siteTemplate.ts`, incluso il flag `showPdfLayoutSelector`), primitive UI riutilizzabili senza `!important` (`UiButton` con stato `loading` e hover `@media (hover: hover)`, `UiCard`, `UiChip`, `UiBadge`, `UiInput`, `UiSelect`, `UiTextarea`, `UiTabs` WAI-ARIA con navigazione da tastiera, `UiIcon` wrapper `lucide-react`, `ModalDialog`, `UiToast` nel top layer `popover="manual"` con varianti semantiche) e sezioni componibili della landing: header sticky `Navbar` con il solo marchio `ColoraRicordi` centrato, Hero con badge stato invito/admin, tagline *«Se lo vedi, lo puoi colorare.»*, pillole statiche di categoria e immagine LCP `fetchPriority="high"`, carosello `ExamplesCarousel` a eventi `scrollend` + controlli WCAG 2.5.8, fascia compatta `HowItWorksSection` a 3 passaggi, sezione inline `#crea` (`CreatorSection`) con testi diretti senza gergo tecnico e dropzone drag-and-drop + Studio 2 colonne con `Cambia foto`/`Rimuovi`, barra `<progress>` nativa, illustrazioni SVG dei temi, pre-caricamento in RAM del PDF A4 e condivisione nativa sincrona via `navigator.share` (`web-app/src/config/pdfShare.ts`), sezione `FreeBooksSection`, CTA feedback e footer `SiteFooter` che ospita il burger menu `popover="auto"` riservato ai soli Admin (ancorato verso l’alto tramite `@supports (position-area: block-start)`).
- **Come e dov’è usato:** `DESIGN.md`, `web-app/index.html` (`<meta name="color-scheme" content="light">`), `web-app/src/styles/theme.css`, `web-app/src/styles/main.css`, `web-app/src/config/siteTemplate.ts`, `web-app/src/config/pdfShare.ts`, `web-app/src/components/ui/` e `web-app/src/components/sections/` (inclusa `CreatorSection.tsx`). Permette di modificare palette, testi, esempi o interi blocchi visivi senza toccare la logica API o le validazioni, con coerenza e contrasti verificati automaticamente da `tests/design-system.test.ts`.

### Finestre Modali Native (`<dialog>` in zoom esempi, libri free, Fake Door, feedback e Prompt Lab)
- **Cos’è:** Wrapper accessibile sopra l’elemento HTML nativo `<dialog>` (`.showModal()`, focus trap automatico, contenimento scroll nativo tramite `overscroll-behavior: contain` su `:modal` e `::backdrop`, attributo `closedby` con callback `onBlockedDismiss` e protezione da trascinamento testo, chiusura con `Esc` e schermo intero su smartphone `<= 600px`).
- **Come e dov’è usato:** `web-app/src/components/ui/ModalDialog.tsx`, l’anteprima ingrandita dello slider in `web-app/src/components/sections/ExamplesCarousel.tsx`, la modale informativa Fake Door in `FakeDoorBetaModal.tsx`, il modulo feedback in `FeedbackCtaSection.tsx` (protetto da conferma di scarto quando contiene testo non inviato), la modale a libro e zoom pagine in `web-app/src/components/sections/FreeBooksSection.tsx` (con errori/conferme di download mostrati dentro lo zoom attivo) e `ZoomLightboxDialog` in `packages/prompt-eval-frontend/src/components/PromptEvalWorkbench.tsx`.

### Font Self-Hosted (`@fontsource/plus-jakarta-sans` & `@fontsource/dm-mono`)
- **Cos’è:** Pacchetti npm che includono i font in formato `.woff2` compresso direttamente dentro il bundle dell’applicazione, eliminando ogni chiamata ai server di Google Fonts (migliorando la privacy **GDPR**, perché l’IP del visitatore non viene inviato a terzi, e rendendo più stretta la CSP) e stabilizzando il fallback tipografico con `font-size-adjust: from-font`.
- **Come e dov’è usato:** `Plus Jakarta Sans` e `DM Mono` importati in `web-app/src/main.tsx` e associati ai token `--cs-font-sans`, `--cs-font-display` e `--cs-font-mono` in `web-app/src/styles/theme.css` e `web-app/src/styles/main.css`.

### Console Admin Multi-Servizio (`/admin`), Dataset Repo/App & Laboratorio Prompt Batch
- **Cos’è:** Pagina dedicata e protetta solo per amministratori (`/admin`) caricata su richiesta tramite code-splitting `React.lazy()` e raggiungibile dal link *Area riservata* o dal menu popover nel footer (visibile solo ad Admin autenticato), che raccoglie a schede tutti i servizi admin (**Laboratorio Prompt & Batch API**, **Libri Free & Esempi**, **Social Pinterest**, **Guida Pinterest**, **Inviti Beta** solo se `BETA_INVITES_ENABLED=true`, **Fake Door**, **Feedback** e **Telemetria & Costi**), mantenendo leggero il bundle iniziale della landing pubblica. Oltre alla gestione dataset repo/app e batch AI, usa `content-visibility: auto` per le schede fuori schermo, `<textarea>` auto-espandibili (`field-sizing: content`) e tabella telemetria `@container` responsive con intestazioni `sticky`.
- **Come e dov’è usato:** `web-app/src/components/AdminPage.tsx`, `web-app/src/config/adminRoutes.ts`, `packages/prompt-eval-frontend/src/components/PromptEvalWorkbench.tsx`, `packages/prompt-eval-backend/` (`FilesystemPromptEvalDatasetRepository` + `FirestorePromptEvalDatasetStore`), `web-app/src/components/AdminFreeBooksPanel.tsx`, `web-app/src/components/AdminSocialPanel.tsx`, `web-app/src/components/AdminPinterestGuidePanel.tsx`, `web-app/src/components/AdminFakeDoorPanel.tsx`, `web-app/src/components/AdminFeedbackPanel.tsx`, `web-app/src/components/AdminTelemetryPanel.tsx`, `web-app/src/components/sections/SiteFooter.tsx` e routing client-side in `web-app/src/App.tsx`.

### Validazione Pubblica Fake Door (`fake-door`)
- **Cos’è:** Flusso di validazione commerciale etica prima dell’apertura di Partita IVA e Stripe (`FAKE_DOOR_ENABLED=true`): il visitatore carica la foto, imposta stile/consenso, vede i 3 pacchetti prepagati (`Mini 3` a `1,90 €`, `Standard 6` a `2,90 €`, `Convenienza 12` a `4,90 €`) e clicca **Paga**. Senza chiedere carte né addebitare nulla, appare una finestra `<dialog>` trasparente (`closedByMode="closerequest"` e aggiornamento sessione differito alla conferma o chiusura con *Usa dopo*, evitando salti di layout sullo sfondo) che spiega che i pagamenti sono in preparazione, regala subito **`1` pagina gratis senza email né registrazione**, guida lo sguardo verso lo stato dedicato *Creazione in corso* / risultato proteggendo il disegno generato a credito `0` e chiede solo un breve feedback anonimo post-generazione.
- **Come e dov’è usato:** Contratti condivisi (`shared/config/packages.ts`, `shared/types/fakeDoor.ts`), modulo backend `backend/src/modules/fake-door/` (`DefaultFakeDoorService` con cookie `HttpOnly` `cs_trial`, deduplica intenti, limite anti-abuso di `2` prove per IP ogni `7` giorni via hash HMAC-SHA256 senza salvare IP in chiaro, riserva atomica/rimborso su errore AI, `FirestoreFakeDoorStore` + `InMemoryFakeDoorStore`), rotte Express `backend/src/routes/fakeDoorRoutes.ts` e cascata `admin > invite > fake_door_gift > none` in `coloringRoutes.ts`, modulo frontend `web-app/src/modules/fake-door/`, componenti UI `FakeDoorPackagesPicker.tsx` e `FakeDoorBetaModal.tsx`, integrazione in `CreatorSection.tsx`/`HeroSection.tsx`/`App.tsx` (cattura UTM) e scheda `/admin?tab=fake-door` (`AdminFakeDoorPanel.tsx`) con KPI, sorgenti, export CSV/JSON, rimozione singolo intento e pulsante **Azzera metriche** (`DELETE /api/admin/fake-door/metrics`).

### Preparatore Post Social — Scenario #1 Pinterest (`social-posts`)
- **Cos’è:** Strumento solo Admin per preparare in 30 secondi un Pin Pinterest verticale `1000×1500` completo di grafica neo-brutalist (*Prima → Dopo* verso `/?utm_source=pinterest&utm_medium=social&utm_campaign=prima-dopo#crea` con foglio A4 verticale centrato `540×720`, oppure *Disegno Gratuito* verso `/?utm_source=pinterest&utm_medium=social&utm_campaign=disegni-gratis#libri-gratuiti`), bozza di Titolo/Descrizione SEO e bacheca consigliata, con pubblicazione manuale assistita (download immagine + `Ricomponi grafica` + copia testi in 1 clic + link diretto a Pinterest + scheda operativa **Guida Pinterest** in `/admin?tab=pinterest-guide`, zero app OAuth e zero cron).
- **Come e dov’è usato:** Contratti in `shared/types/socialPosts.ts`, modulo backend `backend/src/modules/social-posts/` (`SharpSocialPinComposer` per immagini `1000×1500`, `GeminiSocialCopyGenerator` su `gemini-3.1-flash-lite` con fallback deterministico offline, `FirestoreSocialPostStore` su `social_posts/{postId}/assets/{assetId}` configurabile con `SOCIAL_POSTS_STORE`), rotte protette `/api/admin/social-posts/*` in `backend/src/routes/socialPostsRoutes.ts`, client `web-app/src/modules/social-posts/`, UI `web-app/src/components/AdminSocialPanel.tsx` in `/admin?tab=social` e tutorial completo in `web-app/src/components/AdminPinterestGuidePanel.tsx` (`/admin?tab=pinterest-guide`). Impone la spunta esplicita di conferma privacy prima di generare o salvare qualsiasi Pin.

### Sistema di Feedback Utente Anonimo (`feedback`)
- **Cos’è:** Raccolta di valutazioni e suggerimenti **100% anonimi** in due punti dell’app: subito dopo la generazione di una pagina (senza mai nascondere i pulsanti di download PDF/PNG) con voto a stelle `1–5` + commento opzionale sul disegno + feedback generico opzionale, e alla fine della landing page tramite un pulsante che apre lo stesso form dentro una modale nativa `<dialog>`.
- **Come e dov’è usato:** Contratti in `shared/types/feedback.ts`, modulo backend `backend/src/modules/feedback/` (`DefaultFeedbackService` + `FirestoreFeedbackStore` su `user_feedback` server-only, o `InMemoryFeedbackStore` in locale via `FEEDBACK_STORE`), rotte Express `backend/src/routes/feedbackRoutes.ts` (`POST /api/feedback` aperta senza login né cookie invito e protetta da honeypot + rate-limit, e `/api/admin/feedback/*` riservata agli Admin), client `web-app/src/modules/feedback/`, form condiviso `web-app/src/components/FeedbackForm.tsx` (radio accessibili `1–5` e `<textarea>` con `field-sizing: content`), integrazione in `CreatorSection.tsx`, sezione `FeedbackCtaSection.tsx` in `App.tsx`, e scheda **Feedback** (`AdminFeedbackPanel.tsx`) in `/admin` con voto medio, distribuzione `5★–1★`, filtri ed export CSV/JSON.

### Libri Tematici Gratuiti & Esempi Landing Dinamici (`free-books`)
- **Cos’è:** Modulo modulare completo sia per la mensola pubblica dei **libri tematici gratuiti** (multi-libro con ultimo volume segnaposto *«Altri libri gratis in arrivo»* e modale top-layer animata a libro per vedere i disegni e scaricare il PDF unico A4), sia per configurare dinamicamente gli **Esempi reali della Landing** (`Foto originale → Fedele / Creativa`). Tutto risiede in piano gratuito su Firestore (`free_books` e `landing_examples` con sottocollezioni `page_assets`/`assets` servite da cache RAM server); all’apertura della landing viene mostrato uno skeleton neo-brutalist a geometria identica (zero CLS, più segnaposto per singola immagine fino al decode) finché `GET /api/free-books/examples` risponde, ricorrendo ai 6 esempi statici bundle solo come fallback in caso di errore o lista vuota ed evitando qualsiasi cambio visivo improvviso ("flip") tra esempio statico e live.
- **Come e dov’è usato:** Backend `backend/src/modules/free-books/` + `backend/src/routes/freeBooksRoutes.ts` (`GET /api/free-books`, `GET /api/free-books/:bookId/pdf` via `SharpPdfLibGenerator.generateBookPdf`, `GET /api/free-books/examples*` e rotte Admin `/api/admin/free-books/*`); frontend `web-app/src/modules/free-books/`, mensola copertine con apertura libro in `web-app/src/components/sections/FreeBooksSection.tsx` + `web-app/src/styles/main.css` (`.cs-book-dialog`, `.cs-book-opening-cover`, `.cs-skeleton`), carosello dinamico con stato skeleton zero-CLS e segnaposto immagine in `ExamplesCarousel.tsx` / `ExampleTrio.tsx` / `HeroSection.tsx` / `App.tsx`, e pannello Admin semplificato a 3 schede (*Immagini disponibili* con assegnazione in un clic a Esempi o Libro, *Esempi Landing*, *Libri Gratuiti*), senza filtri né tag, in `web-app/src/components/AdminFreeBooksPanel.tsx`. Sulla landing ogni esempio è una card verticale *«Foto originale» → freccia curva SVG (`<symbol>` + `<use href>`, definito una sola volta) → «Foto da colorare»* senza titoli né badge.

### Pagine Legali con URL Reali, Anteprima Link, `robots.txt` & `sitemap.xml`
- **Cos’è:** Invece di aprire finestre modali difficili da raggiungere con tastiera o link diretti, le pagine informative hanno veri indirizzi web navigabili e linkabili (`/contatti`, `/privacy`, `/condizioni`) caricati on-demand (`React.lazy()`) con gestione automatica del focus sul titolo `<h1>` e testi aggiornati alla **beta pubblica di validazione** (*Titolare del trattamento* **Marco Fierimonte (Italia)**, contatto `support.monkeyteam@gmail.com`, elaborazione RAM via Google Gemini API, cookie tecnici `cs_invite` e `cs_trial`, hash HMAC anti-abuso, Cloudflare Turnstile, feedback anonimi e chiarimento sull’assenza di pagamenti attivi o addebiti). La pagina `/recesso` resta non esposta finché non vengono attivati incassi reali.
- **Come e dov’è usato:** `web-app/src/components/LegalPage.tsx`, `web-app/src/config/legalRoutes.ts` e routing client-side in `web-app/src/App.tsx`, accompagnati da `web-app/public/og-image.jpg` (compresso sotto `200 KB`), URL canonici e Open Graph su `https://coloraricordi.it/` in `web-app/index.html` (`canonical`, `og:url`, `og:image`), variabile runtime `APP_BASE_URL` in `infra/cloud_run.tf`, redirect canonico `301`/`308` da `www.` all’apex tramite `backend/src/modules/config/canonicalRedirect.ts` e `backend/server.ts`, autorizzazione domini `coloraricordi.it` / `www.coloraricordi.it` su Firebase Auth (`infra/firebase.tf`), nonché indicizzazione pubblica consentita tramite `web-app/public/robots.txt` (`Allow: /`, `Disallow: /admin`, `Disallow: /api`) e `web-app/public/sitemap.xml`.

### Esportazione SVG → PNG (`Canvas` browser), Validazione Mobile & Timeout Client
- **Cos’è:** Controlli client prima dell’invio (incluso fallback tramite estensione `.jpg`/`.jpeg`/`.png`/`.webp`/`.avif` quando i picker mobili inviano `file.type` vuoto e rifiuto guidato in italiano per `.heic`/`.heif` con istruzioni JPG), timeout `AbortController` sulle chiamate API e conversione client da SVG a `.png`.
- **Come e dov’è usato:** Modulo `web-app/src/modules/media-validation/` (`BrowserPhotoValidator` + `resolvePhotoUploadMimeType`), client `web-app/src/modules/coloring-api/` (`FetchColoringApiClient` con timeout `120 s` per generazione, `60 s` per PDF, `10 s` per `/api/health` e messaggi di sessione aggiornati) e `web-app/src/components/sections/CreatorSection.tsx` per il download PNG.

### Progressive Web App (PWA: Manifest, Icone, Service Worker & Installazione)
- **Cos’è:** L’insieme di file e API standard del browser che permette di installare ColoraRicordi sulla schermata Home di Android e iOS in modalità **standalone** (senza barra degli indirizzi), con icona dedicata e un **Service Worker** leggero senza librerie esterne per velocizzare la UI e mostrare un messaggio chiaro se manca la connessione.
- **Come e dov’è usato:** `web-app/public/manifest.webmanifest` (`id: "/"`, colori `#FFF8D9`) e le 4 icone PNG generate da `scripts/generate-pwa-icons.mjs` in `web-app/public/icons/` (`192×192`, `512×512`, `maskable` `512×512` e `apple-touch-icon` `180×180` con sfondo pieno opaco), collegati in `web-app/index.html`. Il Service Worker `web-app/public/sw.js` riceve a build-time un hash deterministico dal plugin Vite in `web-app/vite.config.ts`, esclude dalla cache `/api/*`, `/admin`, `/sw.js` e i link `?invite=...`, e usa la pagina statica CSP-safe `web-app/public/offline.html` come fallback offline. Il modulo `web-app/src/modules/pwa/` registra il Service Worker in produzione (`pwaLifecycle.ts`), monitora la rete (`useOnlineStatus.ts`, banner in `App.tsx`) ed espone l’installazione progressiva (`usePwaInstall.ts` con Web Install API `navigator.install()` e fallback `beforeinstallprompt`) collegata al pulsante *Installa app* in `SiteFooter.tsx`; `backend/server.ts` serve infine `manifest.webmanifest` (`application/manifest+json`), `sw.js` (`no-cache, no-store, must-revalidate`) e la direttiva CSP `manifestSrc: ["'self'"]`.

---

## 5. Database & Autenticazione (Firebase)

### Firebase Auth + Google Popup (`firebase/auth`)
- **Cos’è:** Servizio gestito da Google per far accedere gli utenti (qui solo l’Admin) tramite account Google, senza dover gestire password, reset o hashing sul server.
- **Come e dov’è usato:** Modulo frontend `web-app/src/modules/auth/` (`FirebaseAuthGateway` con `signInWithPopup` e `AuthProvider`).

### Firebase Admin SDK (`firebase-admin`) & Custom Claim `admin`
- **Cos’è:** La libreria ufficiale lato server per verificare la validità crittografica dei token Firebase degli utenti e gestire ruoli/permessi in modo sicuro. Un **Custom Claim** (`{ admin: true }`) è un’etichetta firmata da Google dentro il token di autenticazione che il client non può falsificare.
- **Come e dov’è usato:** Modulo `backend/src/modules/auth/` (`FirebaseAdminTokenVerifier`) e script una tantum `scripts/set-admin-claim.ts` (assegna il ruolo admin via CLI senza salvare email personali nel codice). `ADMIN_EMAILS` abilita controlli e telemetria live Admin (`isAdmin`), mentre la lettura/scrittura dello storico persistente su Firestore viene attivata solo quando il token possiede effettivamente il custom claim `admin: true` (`hasAdminClaim`), evitando errori di permessi su Firestore.

### Cloud Firestore (`firebase/firestore` & `GenerationTelemetryRecorder`)
- **Cos’è:** Database NoSQL gestito in cloud da Google con aggiornamenti in tempo reale (`onSnapshot`).
- **Come e dov’è usato:** Modulo frontend `web-app/src/modules/database/` (`FirestoreGenerationLogRepository`) + adattatore server `backend/src/modules/prompt-eval/` (`FirestoreGenerationTelemetryService` esposto anche su `/api/admin/telemetry/logs`). La verifica `testFirestoreConnection()` viene eseguita solo dopo login Admin verificato in `AuthContext.tsx`, evitando richieste Firestore non autenticate al caricamento della landing pubblica. Salva e mostra nella scheda **Telemetria** di `/admin` lo storico unificato di costi, modelli e token (`generation_logs`) sia per i test singoli fatti dall’app principale sia per tutti i test eseguiti nel **Laboratorio Prompt & Batch API** (Standard e Batch `-50%`, inclusi i test già conclusi in precedenza).

### Firestore Security Rules (`firestore.rules`) & `firebase-blueprint.json`
- **Cos’è:** Le regole di sicurezza (`firestore.rules`) agiscono come un firewall direttamente sul database Firestore: decidono chi può leggere/scrivere cosa e verificano tipo, lunghezza e timestamp di ogni campo. `firebase-blueprint.json` è lo schema di riferimento della struttura dati.
- **Come e dov’è usato:** Nella root del progetto. Blocca tutto di default (`deny-all`), permette lettura/creazione/cancellazione su `generation_logs` **solo** ad account verificati con custom claim `admin == true` (includendo sia i 6 temi fantasy sia `'fedele'` per la modalità fedele alla foto) e vieta esplicitamente qualsiasi accesso diretto client (`allow read, write: if false`) a `beta_invites`, `daily_generation_quotas`, `fake_door_intents`, `fake_door_trials`, `free_books`, `free_books_meta`, `landing_examples`, `user_feedback`, `social_posts`, `prompt_eval_runs` e `prompt_eval_datasets` (incluse le rispettive sottocollezioni `items`/`page_assets`/`assets`), gestite esclusivamente lato server tramite `firebase-admin`.

### Prompt Versionati Multi-Modalità (`prompts/v4/`)
- **Cos’è:** Raccolta versionata delle istruzioni inviate all’AI, separata per istruzioni base di fedeltà e pulizia del tratto (`base.txt`), modalità (`modes.json`: `fedele` senza temi fantasy vs `creativa`), i 6 temi (`themes.json`) e le 4 fasce d’età (`ages.json`). La versione `v4` porta **5 scenari/composizioni distinte per ciascuno dei 6 temi** (ruotati automaticamente per singola immagine nei run Standard/Batch, così due foto dello stesso tema non escono mai identiche), inietta i dettagli secondari (`secondaryDetails`) solo per le fasce `5-7` e `8+`, e mantiene le regole già consolidate in `v3`: pulizia automatica di scatole/cartellini/loghi/scritte, linee nere piene `#000000` senza grigi né micro-puntinature, tutela di cappellini/occhiali reali in *Creativa* e zero colori anche negli occhi.
- **Come e dov’è usato:** `prompts/config.json` seleziona la versione attiva (`latest` → `v4`, mantenendo `v3`, `v2` e `v1` selezionabili nei test Admin per confronto diretto), caricata da `FilesystemPromptRepository` in `backend/src/modules/prompts/`. In modalità `fedele` il backend scarta qualsiasi tema residuo così i temi fantasy non possono mai filtrare nello sfondo.

---

## 6. Qualità del Codice, Build & Deploy

### TypeScript 7 (`typescript` + `tsc --noEmit`)
- **Cos’è:** JavaScript con controllo statico dei tipi: scova errori di battitura, proprietà mancanti o tipi incompatibili prima ancora di avviare l’app.
- **Come e dov’è usato:** Configurato in `tsconfig.json` (`strict: true`, `target: ES2023` con metodi non-mutanti come `.toSorted()`); eseguito da `npm run lint`.

### ESLint 10 (`eslint`) & `@firebase/eslint-plugin-security-rules`
- **Cos’è:** Uno strumento di analisi automatica del codice (*linter*). Qui fa due lavori chiave: controlla la sicurezza di `firestore.rules` e applica regole architetturali sui confini tra moduli (`no-restricted-imports`).
- **Come e dov’è usato:** Configurato in `eslint.config.mjs` (con parser compatibile con TypeScript 7) ed eseguito automaticamente insieme a `tsc --noEmit` tramite `npm run lint`.

### Test Automatici (`node --test`), CI (`GitHub Actions`) & `Dependabot`
- **Cos’è:** Il runner di test integrato in Node.js (`node:test`) verifica senza librerie extra validazione upload (magic bytes e dimensioni), configurazione Zod, auth admin, provider registry, coerenza dei temi tra `shared/config`, `prompts/` e `firestore.rules`, nonché contrasti WCAG 2.1, allineamento tra `theme.css` e `DESIGN.md`, supporto `forced-colors` e assenza di override Tailwind `!important` (`tests/design-system.test.ts`). **GitHub Actions** e **Dependabot** automatizzano questi controlli e gli aggiornamenti di sicurezza su ogni modifica.
- **Come e dov’è usato:** `tests/*.test.ts` (eseguiti con `npm test`), `.github/workflows/ci.yml` e `.github/dependabot.yml`.

### Docker Multi-Stage (`Dockerfile`), `cloudbuild.yaml` & `npm` con `package-lock.json`
- **Cos’è:** Il `Dockerfile` crea un’immagine di produzione leggera e isolata (`node:24-slim`) compilando prima il frontend (con eventuale `--build-arg VITE_TURNSTILE_SITE_KEY=...`, passato in Cloud Build tramite `cloudbuild.yaml` e `--substitutions=_VITE_TURNSTILE_SITE_KEY=...`, per il widget Turnstile) e installando poi solo le dipendenze necessarie a runtime (`npm ci --omit=dev`), eseguendo l’app con utente non privilegiato (`USER node`). Tutto il progetto usa `npm` e `package-lock.json` come unico package manager.
- **Come e dov’è usato:** Nella root (`Dockerfile`, `cloudbuild.yaml`, `.dockerignore`, `package.json`, `package-lock.json`), pronto per il deploy su Cloud Run Free Tier documentato in `README.md` e `infra/README.md`.

### Infrastructure as Code (`infra/`, Terraform)
- **Cos’è:** Lo standard universale per definire e ricreare risorse cloud tramite codice dichiarativo e versionabile, senza dipendere da configurazioni manuali nella console web.
- **Come e dov’è usato:** Cartella `infra/`. Automatizza in un unico comando (`terraform apply`) il provisioning completo di Cloud Run v2 (con `1Gi` RAM, variabile `MAX_DAILY_GENERATIONS=50`, `APP_BASE_URL` da `custom_domain`, feature flag `BETA_INVITES_ENABLED`/`BETA_INVITE_REQUIRED`/`FAKE_DOOR_ENABLED` e limiti Free Tier: scale-to-zero e max 2 istanze, pubblica con `allow_unauthenticated = true`), Artifact Registry, Secret Manager (`GEMINI_API_KEY`, `BETA_SESSION_SECRET` e `TURNSTILE_SECRET_KEY` opzionale), database Cloud Firestore nativo, deploy automatico di `firestore.rules`, registrazione Web App Firebase, Identity Platform (Google Sign-In con domini autorizzati automatici inclusi `custom_domain` e `www.`), Service Account dedicato con privilegi minimi, nonché in `infra/monitoring.tf` il canale email per gli avvisi, la policy Cloud Monitoring su errori HTTP `5xx` di Cloud Run, il budget mensile di fatturazione su tutti i servizi (`20 EUR`) e lo **Spend Cap bloccante** sulla Gemini API (`20 EUR` su `services/AEFD-7695-64FA`, gestito da `infra/scripts/sync-spend-cap.mjs`). Documentato in `infra/README.md`.

### Dominio Personalizzato (`coloraricordi.it`), DNS Aruba & Cloud Run Domain Mapping
- **Cos’è:** Il collegamento tra il dominio pubblico registrato su Aruba (`coloraricordi.it` e `www.coloraricordi.it`) e il servizio Cloud Run (`europe-west1`) a `0 €/mese` extra, con certificati HTTPS emessi e rinnovati automaticamente da Google.
- **Come e dov’è usato:** Verifica proprietà su Google Search Console (`TXT` su `@`), record DNS Aruba (`4× A` + `4× AAAA` su `@` e `CNAME www → ghs.googlehosted.com.`), mapping Cloud Run su `coloraricordi.it` e `www.coloraricordi.it` (`Ready=True` e `CertificateProvisioned=True`), redirect canonico `301`/`308` da `www.` all’apex tramite `backend/src/modules/config/canonicalRedirect.ts` e `backend/server.ts` (sulla base di `APP_BASE_URL=https://coloraricordi.it`), e autorizzazione automatica dei due domini in Firebase Auth tramite `infra/firebase.tf` (`custom_domain`).
