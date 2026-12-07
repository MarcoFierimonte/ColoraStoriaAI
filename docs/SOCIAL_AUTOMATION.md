# ColoraStoria — Strategia & Piano di Automazione Social via Codice

> **Versione:** `1.0.0`  
> **Data:** `2026-12-07`  
> **Stato:** **Strategia e piano implementativo per la Fase 2 — non ancora implementato**  
> **Documento collegato:** [`docs/MARKETING.md`](MARKETING.md)

---

## 1. Obiettivo e filosofia («Autopilot con controllo qualità»)

L’obiettivo è pubblicare con costanza sui social a **costo `0 €`** sfruttando il codice e l’infrastruttura già presenti nel progetto (`Node.js`, `Express`, `Sharp`, `Gemini`, `Firestore Native`, `Cloud Run` e `Google Cloud Scheduler` in piano gratuito), evitando abbonamenti esterni (Buffer, Hootsuite, Zapier a pagamento, ecc.).

Il principio guida è semplice: **la macchina fa il lavoro ripetitivo, l’umano mantiene controllo e contatto reale.**

- **Cosa fa il codice in automatico:**
  - Impagina le immagini *«Prima → Dopo»* nelle misure esatte di Instagram (`4:5`) e Pinterest (`2:3`).
  - Genera bozze di didascalie in italiano, titoli SEO e hashtag con Gemini testo.
  - Mantiene una coda ordinata su Firestore e pubblica **3–4 volte a settimana** agli orari migliori tramite Cloud Scheduler.
  - Rinnova periodicamente i token Meta prima della scadenza.
- **Cosa fa l’umano (pochi minuti a settimana):**
  1. Carica o sceglie in `/admin` le coppie migliori *Foto + Disegno* e preme **`Approva`**.
  2. Risponde a mano a eventuali commenti o domande degli utenti reali sotto i post.

---

## 2. Strategia per canale (Cosa automatizzare al 100% e cosa no)

| Canale | Priorità | Livello automazione | Costo API | Come funziona tecnicamente | Burocrazia / Limiti chiave |
| :--- | :---: | :--- | :---: | :--- | :--- |
| **Pinterest** | **#1** | **100% automatico** | **0 €** | **Feed RSS nativo** (`/rss/social.xml`) collegato al sito web verificato su Pinterest Business | **Zero API, zero token, zero App Review.** Pinterest legge il feed e pubblica i nuovi Pin entro 24 ore. Richiede dominio verificato (es. `colorastoria.it`). |
| **Instagram** | **#2** | **100% automatico** | **0 €** | **Meta Graph API** (Caroselli 2 slide `4:5`, foto singole o Reels in 2 chiamate container) | Usato **solo sul nostro account** Business/Creator in *Development Mode* (account collegato a una Pagina Facebook e aggiunto come Admin/Tester nella Meta App) **NON richiede Meta App Review**. Max ~100 post/24h; il *Long-Lived Token* dura 60 giorni e va rinnovato via cron. |
| **Facebook Pagina** | **#3** | **100% automatico** | **0 €** | **Meta Graph API** (stessa app e flusso di Instagram) | Nessun costo aggiuntivo; permette di pubblicare in contemporanea a Instagram. |
| **Telegram Canale** | Opzionale | **100% automatico** | **0 €** | **Telegram Bot API** (una chiamata HTTP `sendPhoto` / `sendDocument`) | Setup in 5 minuti, nessuna approvazione o scadenza token complessa. Ottimo per un canale *«Disegni gratis della settimana»*. |
| **TikTok** | Opzionale | **Semi-automatico** | **0 €** | **Content Posting API** | Senza audit ufficiale pubblica solo in privato o come **bozza** in app (`inbox`); inoltre su TikTok la musica di tendenza aggiunta dall’app incide molto sulle visualizzazioni. Conviene inviare la bozza (o scaricarla da `/admin`) e pubblicare a mano dal telefono in 1 minuto. |

---

## 3. Regole editoriali, privacy e sicurezza

1. **Frequenza sana (qualità > quantità):** pubblicare **3–4 post a settimana** (es. martedì, giovedì e sabato alle `18:00`), mai decine di post al giorno che vengono penalizzati come spam dagli algoritmi.
2. **Regola ferrea sulla privacy (zero rischi legali):**
   - **MAI usare foto caricate dagli utenti** (che peraltro restano solo in RAM come da `REQ-NFR-01`).
   - **MAI mostrare volti di minori reali** sui profili social automatizzati.
   - Usare **solo foto proprie o con licenza libera** (`CC0` / `CC BY` già verificate) di animali, giocattoli, veicoli, cibo simpatico e paesaggi.
3. **Niente pubblicazione "alla cieca":** ogni contenuto creato entra in stato **`draft`**, diventa schedulabile solo dopo clic esplicito su **`Approva`** (`approved`) in `/admin`, e passa poi a `published` (o `failed` con errore leggibile).
4. **Sicurezza architetturale (allineata ad [`AGENTS.md`](../AGENTS.md)):**
   - La coda `social_queue` su Firestore è rigorosamente **server-only** (`allow read, write: if false` in [`firestore.rules`](../firestore.rules)).
   - Gli endpoint automatici chiamati da Cloud Scheduler usano un segreto dedicato verificato in modo *timing-safe* tramite header `X-Cron-Secret` (come già fatto per `/api/admin/prompt-eval/poll-pending`).
   - Tutti i token e segreti (Meta, Telegram) vivono in Google Secret Manager e variabili server, mai nel frontend.

---

## 4. Architettura tecnica prevista (coerente con `AGENTS.md`)

L’integrazione rispetterà la separazione **Interfaccia vs Implementazione** già adottata in `backend/src/modules/` e `web-app/src/modules/`:

```mermaid
flowchart LR
  Admin["Console Admin (/admin?tab=social)"] -->|"1. Carica/sceglie coppia + Approva"| Queue["Coda Firestore (social_queue)"]
  Composer["SharpMediaComposer + Gemini Testo"] -->|"2. Genera JPG 4:5, Pin 2:3 e caption"| Queue
  Scheduler["Cloud Scheduler Free Tier (3x/sett.)"] -->|"3. POST /api/admin/social/publish-next (X-Cron-Secret)"| Router["SocialAutomationRouter"]
  Router -->|"Legge prossimo approved"| Queue
  Router -->|"Pubblica Carosello/Post"| Meta["MetaGraphPublisher (Instagram + Facebook)"]
  Router -->|"Marca published"| Rss["Feed RSS (/rss/social.xml) + Media URL"]
  Rss -->|"Importa Pin entro 24h"| Pinterest["Pinterest Business"]
  Router -.->|"Opzionale"| Telegram["TelegramSocialPublisher"]
```

### Struttura modulare pianificata
- **Contratti condivisi (`shared/`):**
  - `shared/types/socialAutomation.ts` — stati coda (`draft | approved | published | failed`), DTO post social, config canali e risultati pubblicazione (zero SDK esterni).
- **Modulo Backend (`backend/src/modules/social-automation/`):**
  - `socialAutomation.interface.ts` — interfacce pure (`SocialQueueStore`, `SocialMediaComposer`, `SocialChannelPublisher`, `SocialAutomationService`).
  - `implementations/firestoreSocialQueueStore.ts` — persistenza coda su Firestore Native (`social_queue/{postId}`, più variante in-memory per sviluppo/test locali).
  - `implementations/sharpSocialMediaComposer.ts` — composizione automatica delle grafiche tramite `sharp` già presente nel progetto.
  - `implementations/rssSocialFeedGenerator.ts` — generazione XML RSS 2.0 per Pinterest.
  - `implementations/metaGraphPublisher.ts` — client REST nativo (`fetch`) per Meta Graph API (caroselli Instagram, post Facebook e rinnovo token).
  - `implementations/telegramSocialPublisher.ts` — adapter opzionale per canale Telegram via Bot API.
  - `index.ts` — export pubblico e singleton cablato con Dependency Injection.
- **Route Express (`backend/src/routes/socialAutomationRoutes.ts`):**
  - Route protette da Admin (e `X-Cron-Secret` per i cron): `POST /api/admin/social/posts`, `POST /api/admin/social/posts/:id/approve`, `POST /api/admin/social/publish-next`, `POST /api/admin/social/refresh-tokens`.
  - Route pubbliche in sola lettura per i crawler dei social: `GET /rss/social.xml` e `GET /api/social/media/:postId/:variant.jpg` (serve solo asset di post già approvati/pubblicati).
- **Frontend Admin (`web-app/src/modules/social-automation/` + `AdminSocialPanel`):**
  - Nuova scheda **`Social`** dentro `/admin?tab=social` (code-split come le altre schede admin).

---

## 5. Piano implementativo semplice, Step by Step

Ogni passo produce un risultato utile e verificabile in autonomia, senza dover fare tutto insieme.

### Step 0 — Prerequisiti e setup account (fuori dal codice)
1. **Acquistare e collegare il dominio proprio** (es. `colorastoria.it`) a Cloud Run, aggiornando `APP_BASE_URL` e i tag canonici.
2. **Pinterest Business (gratis):** creare l’account Business e **rivendicare/verificare il sito web** tramite meta tag o record DNS.
3. **Instagram & Facebook (gratis):**
   - Impostare il profilo Instagram come account **Professionale (Business o Creator)** e collegarlo a una **Pagina Facebook** dedicata a ColoraStoria.
   - Creare un’app su *Meta for Developers*, lasciarla in **Development Mode**, aggiungere il proprio profilo nei ruoli dell’app (*Admin/Tester*) e generare il primo token con i permessi di pubblicazione Instagram/Pagina.
4. *(Opzionale)* Creare un canale Telegram pubblico e un bot con `@BotFather` se si vuole distribuire anche i disegni gratis su Telegram.

### Step 1 — Fondamenta backend: coda Firestore & compositore grafiche `Sharp`
1. Creare `shared/types/socialAutomation.ts` con i tipi di stato (`draft`, `approved`, `published`, `failed`) e le varianti media.
2. Aggiornare `firestore.rules` (regola `allow read, write: if false` su `social_queue`) e `firebase-blueprint.json`.
3. Implementare `FirestoreSocialQueueStore` (con fallback `InMemorySocialQueueStore` per sviluppo locale e test) e la rotta pubblica cache-friendly per servire le immagini dei post approvati.
4. Implementare `SharpSocialMediaComposer` per generare automaticamente da ogni coppia *Foto originale + Disegno B/N*:
   - **Carosello Instagram (`1080×1350`, 4:5):** Slide 1 = *Foto originale* con fascia pulita *«Scorri per vedere il disegno →»*; Slide 2 = *Disegno da colorare* + piccola firma `colorastoria.it`.
   - **Pin verticale Pinterest (`1000×1500`, 2:3):** Foto originale in alto, freccia visiva, disegno B/N in basso e intestazione leggibile con parole chiave (*«Foto trasformata in disegno da colorare A4»*).
5. Aggiungere un piccolo helper su Gemini testo per proporre in bozza titolo SEO Pinterest, didascalia Instagram in italiano e 5–8 hashtag pertinenti.

### Step 2 — Scheda `/admin?tab=social` (coda e approvazione in 1 clic)
1. Creare il client `web-app/src/modules/social-automation/` e il pannello `AdminSocialPanel` dentro `AdminPage`.
2. Permettere in pochi clic di:
   - pescare una coppia dagli **Esempi Landing** / **Immagini disponibili** già curate (oppure caricarne una nuova);
   - vedere subito l’anteprima delle 2 grafiche generate da `Sharp`;
   - ritoccare velocemente titolo/didascalia e premere **`Approva in coda`** (o **`Scarica grafiche`** per pubblicare subito a mano anche prima di finire gli step successivi).

### Step 3 — Automazione Pinterest via Feed RSS (0 OAuth, zero token)
1. Esporre `GET /rss/social.xml` leggendo da `social_queue` gli ultimi post in stato `published` (ogni item RSS contiene titolo SEO, descrizione, link al sito e URL diretto del Pin `1000×1500` in `<media:content>`/`<enclosure>`).
2. Implementare `POST /api/admin/social/publish-next` protetto da `X-Cron-Secret`: estrae il primo post `approved` più vecchio e lo aggiorna (in questo step lo marca subito `published` così entra nel feed RSS).
3. Configurare il **Cron Job #1 su Google Cloud Scheduler** (Free Tier) con cadenza `3` volte a settimana (es. `0 18 * * 2,4,6` su `Europe/Rome`).
4. Incollare l’URL `https://<tuo-dominio>/rss/social.xml` nelle impostazioni **Claimed Website / RSS Auto-Publish** di Pinterest Business e verificare che i primi Pin vengano creati da soli entro 24 ore.

### Step 4 — Automazione Instagram & Facebook (Meta Graph API)
1. Aggiungere in `.env.example`, `backend/src/modules/config/envConfig.ts` e Secret Manager/Terraform le variabili necessarie (`META_IG_USER_ID`, `META_PAGE_ID`, `META_ACCESS_TOKEN`, `META_APP_ID`, `META_APP_SECRET`, `SOCIAL_CRON_SECRET`).
2. Implementare `MetaGraphPublisher`:
   - per **Instagram Carosello**: crea i 2 container figli (`is_carousel_item: true`) puntando agli URL pubblici generati allo Step 1, crea il container padre (`CAROUSEL`), attende `status_code === 'FINISHED'` con breve polling controllato e invia `/media_publish`;
   - per **Facebook Pagina**: pubblica foto/carosello con link pulito al sito;
   - gestisce il fallimento parziale tracciando per canale l’esito (`instagramPostId`, `facebookPostId`, `lastError`) così un errore su un canale non fa ripubblicare per sbaglio l’altro.
3. Implementare `POST /api/admin/social/refresh-tokens` per scambiare/estendere il *Long-Lived Token* Meta (durata 60 giorni) e aggiungere il **Cron Job #2 su Cloud Scheduler** (una volta al mese, sempre dentro i 3 job gratuiti).
4. Eseguire 2–3 pubblicazioni reali di prova controllando formattazione, taglie `4:5` e link.

### Step 5 — Estensioni opzionali (Telegram & TikTok semi-automatico)
1. **Canale Telegram (facile):** implementare `TelegramSocialPublisher` usando `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHANNEL_ID` dentro `publish-next` per pubblicare disegni gratuiti della settimana sul canale.
2. **TikTok semi-automatico:** aggiungere in `/admin?tab=social` un’esportazione video breve (`6–8` secondi: foto originale → transizione → disegno pronto) o l’invio come **bozza (`inbox`)** via TikTok Content Posting API, così da aprirla dal telefono e pubblicarla con musica di tendenza in 1 minuto.

### Step 6 — Monitoraggio, test e manutenzione minima
1. Aggiungere la suite automatica `tests/social-automation.test.ts` per verificare: generazione XML RSS valida, composizione immagini `Sharp` nelle dimensioni `1080×1350` e `1000×1500`, transizioni di stato della coda, protezione `X-Cron-Secret` e chiamate simulate a Meta Graph API.
2. Aggiungere una notifica email automatica (riusando l’adapter **Resend/Brevo** già presente nel repo) se `publish-next` o `refresh-tokens` falliscono, evitando che il sistema si fermi silenziosamente per un token scaduto.
3. Mostrare in `/admin?tab=social` un piccolo riepilogo dello stato (prossimi post in coda, ultimo invio riuscito, eventuali errori da ritentare).
