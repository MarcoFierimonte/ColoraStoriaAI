# ColoraRicordi — Preparatore Post Social & Distribuzione Organica (Fase 2)

> **Versione:** `2.0.0`  
> **Data:** `2026-12-07`  
> **Stato:** **Scenario #1 (Pinterest End-to-End) implementato in `/admin?tab=social`; Scenario #2+ (IG/FB/TikTok/RSS) pianificato per il futuro**  
> **Documento collegato:** [`docs/MARKETING.md`](MARKETING.md)

---

## 1. Filosofia («Prepara in 30 secondi, pubblica a mano in 1 clic»)

L’obiettivo è massimizzare la qualità e la velocità di pubblicazione sui social a **costo `0 €`**, concentrando il codice esclusivamente sulla **preparazione assistita del kit post dentro `/admin?tab=social`** e lasciando all’umano la pubblicazione manuale tramite link diretti.

- **Cosa eliminiamo di proposito:** **nessuna app OAuth social, nessun rinnovo token Meta ogni 60 giorni, nessun cron su Cloud Scheduler, nessun abbonamento o limite di tool esterni** (niente Buffer, Metricool, Hootsuite o Zapier obbligatori).
- **Cosa fa il codice (`/admin?tab=social`):**
  - Pesca in 1 clic gli scatti e i disegni già pronti dagli *Esempi Landing*, dai *Libri Gratuiti* o dalle *Immagini disponibili* (oppure accetta un upload in RAM).
  - Compone con `Sharp` il **Pin verticale Pinterest (`1000×1500 px`, formato `2:3`)** pronto per il download.
  - Genera con `Gemini` (`gemini-3.1-flash-lite`, Free Tier Testo) una bozza di **Titolo SEO**, **Descrizione SEO**, **bacheca suggerita** e **link di destinazione**.
  - Mantiene lo storico su Firestore (`social_posts`, collezione *server-only*) con gli stati `draft | ready | published` per evitare duplicati nel tempo.
- **Cosa fa l’umano (~1 minuto per post):**
  1. Scarica il Pin pronto, copia Titolo/Descrizione/Link in 1 clic e apre **Pinterest Crea Pin** dal link diretto in console.
  2. Pubblica subito o programma nel calendario nativo gratuito di Pinterest, poi clicca **`Segna come pubblicato`**.
  3. Risponde di persona agli eventuali commenti reali sotto i post.

---

## 2. Ordine dei canali

| Priorità | Canale | Formato kit in `/admin?tab=social` | Link diretto di pubblicazione | Note operative |
| :---: | :--- | :--- | :--- | :--- |
| **#1 (Attivo nel piano)** | **Pinterest** | Pin verticale **`1000×1500` (`2:3`)** + Titolo/Descrizione SEO + Bacheca + Link | [`https://www.pinterest.com/pin-creation-tool/`](https://www.pinterest.com/pin-creation-tool/) | Motore di ricerca visivo che funziona già da `0` follower, link cliccabile diretto su ogni Pin, scheduler nativo gratuito fino a 30 giorni avanti, durata organica di mesi + visibilità su Google Immagini. |
| **#2 (Scenario #2 futuro)** | **Instagram + Facebook Pagina** | Slide carosello `1080×1350` (`4:5`) *Prima → Dopo* + didascalia/hashtag | [`https://business.facebook.com/latest/composer`](https://business.facebook.com/latest/composer) | Composer ufficiale gratuito **Meta Business Suite** per pubblicare o programmare insieme IG + FB (inclusi caroselli) oppure Web Share da telefono. |
| **#3 (Opzionali futuri)** | **TikTok / Telegram / RSS** | Video breve / post disegno gratuito / eventuale feed `/rss/social.xml` | `tiktok.com/tiktokstudio/upload` | Da valutare solo dopo aver validato i clic reali portati da Pinterest e Instagram. |

---

## 3. Scenario #1 End-to-End: Pinterest (dall’Admin al clic sul sito)

### Setup iniziale una tantum (~15 minuti, fuori dal codice)
1. **Account Pinterest Business (gratis):** creare il profilo Business dedicato a ColoraRicordi.
2. **Rivendicazione sito web:** collegare/verificare il dominio proprietario `coloraricordi.it` *(già attivo in HTTPS)* tramite meta tag HTML o record DNS su Aruba (sblocca statistiche complete e attribuzione sul profilo).
3. **Creare 4–5 bacheche con nomi ricercati dagli utenti (SEO):**
   - `Disegni da colorare gratis A4 (PDF)`
   - `Foto trasformate in disegni da colorare`
   - `Disegni animali da colorare (cani e gatti)`
   - `Attività creative per bambini 2-8 anni`
   - *(Più bacheche stagionali pubblicate in anticipo: Natale, Carnevale, Pasqua, Estate).*

### Come raggiungiamo le persone una volta creato il post
Pinterest non premia chi ha più follower, ma chi risponde meglio alle ricerche visive. Il traffico organico arriva da **4 leve concrete**:

1. **SEO Pinterest su 3 segnali letti dall’algoritmo:**
   - **Testo leggibile sull’immagine Pin** (riconosciuto via OCR da Pinterest);
   - **Titolo + Descrizione SEO** con parole cercate davvero da genitori e maestre (*«disegni da colorare A4»*, *«attività bambini»*, *«foto trasformata in disegno»*);
   - **Nome della bacheca** coerente con la ricerca.
2. **Alternanza 50% / 50% tra due tipi di Pin:**
   - **50% Pin «Disegni gratuiti» (`free_drawing`) → link `/#libri-gratuiti`:** calamita ad alto volume di ricerche (*«Scarica gratis disegni da colorare A4 PDF»*) e zero barriere; una volta sul sito, il visitatore scopre subito sopra `#crea`.
   - **50% Pin «Prima → Dopo» (`before_after`) → link `/#crea`:** vetrina immediata che mostra una foto vera trasformata in disegno B/N, intercettando chi vuole farlo con la foto del proprio animale, giocattolo o ricordo di famiglia.
3. **Salvataggi & stagionalità in anticipo:** ogni salvataggio nelle bacheche personali di genitori/maestre rilancia il Pin ad altri utenti simili; per feste e periodi scolastici conviene pubblicare **30–45 giorni prima**.
4. **Ritmo leggero e costante:** **`3` Pin a settimana** (preparabili e programmabili in blocco in ~15 minuti la domenica nello scheduler integrato di Pinterest). Mettere in conto **3–6 settimane** realistiche di avvio e misurare nelle Analytics gratuite di Pinterest **Salvataggi** e soprattutto **Clic in uscita** verso il sito.

### Regola ferrea sulla privacy (non negoziabile)
- **MAI** usare foto caricate dagli utenti (che restano solo in RAM come da `REQ-NFR-01`).
- **MAI** mostrare volti di minori reali sui profili social.
- Usare **solo** foto proprie o con licenza libera verificata (`CC0` / `CC BY`) di animali, giocattoli, veicoli e paesaggi, oppure disegni B/N dei *Libri Gratuiti*.
- Nella UI `/admin?tab=social` è obbligatoria una checkbox di conferma privacy prima di generare, salvare o scaricare il kit.

---

## 4. Architettura tecnica Scenario #1 (coerente con `AGENTS.md` e `DESIGN.md`)

L’implementazione rispetta rigorosamente la separazione **Interfaccia vs Implementazione** (`*.interface.ts` + `implementations/` + barrel `index.ts`), i limiti di import controllati da `eslint.config.mjs`, le regole *server-only* su Firestore e le primitive del design system in `DESIGN.md`.

```mermaid
flowchart LR
  Admin["Console Admin (/admin?tab=social)"] -->|"1. Sceglie sorgente + conferma privacy"| Router["SocialPostsRouter (/api/admin/social-posts)"]
  Router --> Composer["SharpSocialPinComposer (1000×1500 Pin)"]
  Router --> CopyGen["GeminiSocialCopyGenerator (gemini-3.1-flash-lite)"]
  Router --> Store["FirestoreSocialPostStore (social_posts + assets)"]
  Router -->|"2. Anteprima, testi SEO, download PNG/JPEG"| Admin
  Admin -->|"3. Copia testi + Apri Pinterest (link diretto) + Segna pubblicato"| Store
```

### Inventario moduli & contratti previsti

1. **Contratti condivisi (`shared/types/socialPosts.ts`, riesportato da `shared/types/index.ts`):**
   - Zero import SDK (`express`, `sharp`, `@google/genai`, `firebase*`, `react`, `node:*`).
   - Tipi puri:
     - `SocialPostChannel = 'pinterest'` *(estendibile in Scenario #2)*
     - `SocialPostKind = 'before_after' | 'free_drawing'`
     - `SocialPostStatus = 'draft' | 'ready' | 'published'`
     - `SocialPostSourceKind = 'landing_example' | 'free_book_page' | 'ready_drawing' | 'custom_upload'`
     - `SocialPostSourceItem`, `AdminSocialSourcesResponse`
     - `SocialPostSummaryDto`, `SocialPostDetailDto`
     - `CreateSocialPostRequest`, `UpdateSocialPostRequest`, `GenerateSocialCopyResponse`

2. **Modulo Backend (`backend/src/modules/social-posts/`):**
   - `socialPosts.interface.ts`: interfacce pure (`SocialPostStore`, `SocialPinComposer`, `SocialCopyGenerator`, `SocialPostsService`) ed errore tipizzato `SocialPostsError` (con `statusCode` e `code`).
   - `implementations/firestoreSocialPostStore.ts` e `implementations/inMemorySocialPostStore.ts`:
     - Persistenza di metadati e bozze SEO in `social_posts/{postId}` e degli asset binari/data-URL (Pin master `1000×1500` e anteprima WebP leggera) nella sottocollezione `social_posts/{postId}/assets/{assetId}`, restando ampiamente sotto il limite `1 MB` per documento Firestore.
     - Selezionati da `SOCIAL_POSTS_STORE` in `backend/src/modules/config/envConfig.ts` (`memory` default in `development`, `firestore` default in `production`).
   - `implementations/sharpSocialPinComposer.ts`:
     - Compone con `sharp` il Pin verticale **`1000×1500` (`2:3`)** + anteprima leggera `.webp` sia per layout **`before_after`** (foto originale sopra, freccia/divisore visivo, disegno B/N sotto, titolo leggibile e firma `coloraricordi.it`) sia per **`free_drawing`** (disegno B/N pulito su foglio A4 stilizzato, etichetta `GRATIS · A4 PDF`, titolo e firma `coloraricordi.it`).
     - Esegue escape XML sicuro su tutti i testi iniettati in eventuali overlay SVG e non dipende da font di sistema fragili nel container Linux `node:24-slim` (usare family fallback sicuri `sans-serif` o font/SVG verificati in `tests/`).
   - `implementations/geminiSocialCopyGenerator.ts`:
     - Usa `@google/genai` con il modello **`gemini-3.1-flash-lite`** (Free Tier Testo) e schema JSON strutturato per proporre in italiano: `overlayHeadline`, `seoTitle`, `seoDescription`, `suggestedBoard`, `keywords`.
     - Include un **fallback deterministico offline** pulito quando `GEMINI_API_KEY` non è impostata o in test locali, senza mai bloccare la creazione del Pin.
   - `implementations/defaultSocialPostsService.ts`:
     - Riceve via Constructor DI `FreeBooksService`, `ServerMediaValidator`, `SocialPostStore`, `SocialPinComposer`, `SocialCopyGenerator` e `appBaseUrl` (da `ServerConfig.appBaseUrl` con fallback `https://coloraricordi.it`).
     - Risolve i sorgenti da esempi landing, disegni pronti e pagine dei libri gratuiti (oppure upload in memoria `multer.memoryStorage()`), verifica la conferma privacy esplicita, costruisce i link di destinazione (`/#crea` o `/#libri-gratuiti`), orchestra composizione + copy + salvataggio/aggiornamento/eliminazione.
   - `index.ts`: barrel pubblico e singleton cablato.

3. **Route Express Admin-Only (`backend/src/routes/socialPostsRoutes.ts`, montata in `backend/server.ts` su `/api/admin/social-posts`):**
   - **Zero route pubbliche o cron nello Scenario #1:** ogni endpoint verifica `authTokenVerifier.verifyOptionalRequest(req)` con `isAdmin === true` (altrimenti `401`/`403`).
   - Endpoint:
     - `GET /sources` → sorgenti disponibili (*Esempi Landing*, *Libri Gratuiti*, *Immagini disponibili*)
     - `GET /` → elenco post con filtro opzionale `?status=draft|ready|published`
     - `GET /:postId` → dettaglio completo con anteprima, copy SEO, bacheca e link
     - `POST /` → crea Pin `1000×1500` + bozza SEO (supporta JSON da sorgente esistente o `multipart/form-data` in memoria)
     - `PATCH /:postId` → aggiorna titolo/descrizione/bacheca/link, cambia stato (`ready` / `published`) o salva `publishedUrl` opzionale
     - `POST /:postId/regenerate-copy` → rigenera la bozza testo SEO (e opzionalmente aggiorna l’overlay immagine)
     - `GET /:postId/pin-image` → download diretto dell’immagine Pin `1000×1500` (`Content-Disposition: attachment`)
     - `DELETE /:postId` → elimina bozza/post e relativi asset nella sottocollezione

4. **Sicurezza Firestore (`firestore.rules` & `firebase-blueprint.json`):**
   - `social_posts/{postId}` e `social_posts/{postId}/assets/{assetId}` rigorosamente **`allow read, write: if false`**.

5. **Frontend Admin (`web-app/src/modules/social-posts/` + `AdminSocialPanel.tsx`):**
   - `web-app/src/modules/social-posts/`: `socialPosts.interface.ts`, `implementations/fetchSocialPostsClient.ts`, `index.ts`.
   - `web-app/src/config/adminRoutes.ts`: aggiungere `'social'` a `AdminServiceTab`, `ADMIN_TABS` e `parseAdminTabFromSearch`.
   - `web-app/src/components/AdminPage.tsx`: aggiungere icona tab (es. `Share2` da `lucide-react`) e rendering di `<AdminSocialPanel />`.
   - `web-app/src/components/AdminSocialPanel.tsx`:
     - Costruito esclusivamente con primitive `DESIGN.md` (`UiCard`, `UiButton`, `UiBadge`, `UiInput`, `UiSelect`, `UiTextarea`, `UiToast`, `ModalDialog`), zero `!important` e testi brevi e chiari in italiano:
       1. Scelta tipo Pin (*Prima → Dopo* o *Disegno Gratuito*), selezione rapida della sorgente (o upload foto+disegno) e **checkbox privacy obbligatoria** (*«Confermo che non è una foto caricata dagli utenti e non contiene volti di minori reali»*).
       2. Anteprima visiva del Pin `1000×1500` (con zoom su `<ModalDialog>`), modifica rapida di Titolo SEO, Descrizione SEO, Bacheca consigliata e Link di destinazione + pulsante `Rigenera testi`.
       3. Pulsanti **Copia** 1-clic per Titolo, Descrizione e Link + **`Scarica Pin (1000×1500)`** (con supporto opzionale Web Share su mobile) + link diretto esterno **`Apri Pinterest (Crea Pin)`** (`target="_blank" rel="noopener noreferrer"`) + pulsante **`Segna come pubblicato`**.
       4. Elenco compatto sotto con filtri (`Tutti` / `Pronti` / `Pubblicati`), data pubblicazione, bacheca e cancellazione per non ripetere mai gli stessi contenuti.

---

## 5. Piano di Implementazione Step-by-Step (Pronto per una nuova chat)

Eseguire i passi nell’ordine indicato rispettando [`AGENTS.md`](../AGENTS.md) e [`DESIGN.md`](../DESIGN.md):

1. **Contratti & Configurazione:**
   - Creare `shared/types/socialPosts.ts` ed esportarlo da `shared/types/index.ts`.
   - Aggiungere `SOCIAL_POSTS_STORE` (`'firestore' | 'memory'`) a `backend/src/modules/config/envConfig.ts` e documentarlo in `.env.example`.
2. **Database Rules & Blueprint:**
   - Aggiungere `social_posts` (e sottocollezione `assets`) come *server-only* (`allow read, write: if false`) in `firestore.rules` e aggiornare `firebase-blueprint.json`.
3. **Modulo Backend `social-posts`:**
   - Creare `backend/src/modules/social-posts/socialPosts.interface.ts`.
   - Implementare `inMemorySocialPostStore.ts` e `firestoreSocialPostStore.ts` (con pulizia sottocollezione `assets` alla cancellazione).
   - Implementare `sharpSocialPinComposer.ts` (output `1000×1500` per `before_after` e `free_drawing` + preview `.webp`).
   - Implementare `geminiSocialCopyGenerator.ts` (`gemini-3.1-flash-lite` + fallback deterministico offline).
   - Implementare `defaultSocialPostsService.ts` e cablare `index.ts`.
4. **Route Express & Server Wiring:**
   - Creare `backend/src/routes/socialPostsRoutes.ts` (auth Admin obbligatoria + upload `multer.memoryStorage()` per eventuale sorgente custom).
   - Montare `/api/admin/social-posts` in `backend/server.ts`.
5. **Modulo Frontend & UI `/admin?tab=social`:**
   - Creare `web-app/src/modules/social-posts/` (`socialPosts.interface.ts`, `implementations/fetchSocialPostsClient.ts`, `index.ts`).
   - Aggiornare `web-app/src/config/adminRoutes.ts` e `web-app/src/components/AdminPage.tsx` per registrare la scheda `social`.
   - Creare `web-app/src/components/AdminSocialPanel.tsx` con le primitive `DESIGN.md` e il flusso a 4 blocchi descritto sopra.
6. **Test Automatici & Aggiornamento Documentazione:**
   - Creare `tests/social-posts.test.ts` per verificare:
     - dimensioni reali `1000×1500` generate da `SharpSocialPinComposer` per entrambi i layout;
     - protezione HTTP `401`/`403` sugli endpoint `/api/admin/social-posts/*`, creazione/aggiornamento/download/cancellazione con Admin mockato e conferma privacy obbligatoria;
     - fallback deterministico copy SEO e coerenza della regola `social_posts` in `firestore.rules`.
   - Aggiornare `AGENTS.md` (tabella moduli + lista collezioni server-only), `docs/REQUIREMENTS.md` (spostare `REQ-FUT-05` nella sezione implementata, bump versione e changelog), `docs/WIKI.md` (nuova voce in italiano su `social-posts`) e `README.md`.
7. **Verifica Finale & Deploy:**
   - Eseguire `npm run lint`, `npm test`, `npm run build` e verificare `GET /api/health` su porta `3000`.
   - Fare commit e push su `origin/main`, applicare l’eventuale aggiornamento `firestore.rules` via Terraform mirato e distribuire la nuova build su Cloud Run (`colorastoria`, `europe-west1`).

### Criteri di Accettazione (Definition of Done)
- Un Admin autenticato apre `/admin?tab=social`, sceglie una coppia esistente o un disegno gratuito, spunta la conferma privacy e genera in pochi secondi un Pin **`1000×1500` px** con titolo SEO, descrizione SEO, bacheca consigliata e link pronto (`/#crea` o `/#libri-gratuiti`).
- Il download dell’immagine Pin, i pulsanti **Copia** 1-clic, il link diretto a `https://www.pinterest.com/pin-creation-tool/` e il cambio stato **`Segna come pubblicato`** funzionano end-to-end persistendo su Firestore.
- `npm run lint`, `npm test` e `npm run build` passano con `0` errori e `0` warning bloccanti.

### Insidie da evitare
- **Confini ESLint (`eslint.config.mjs`):** mai importare SDK (`@google/genai`, `firebase*`, `sharp`, `express`, `react`) in `shared/` o `*.interface.ts`, né importare da `implementations/` fuori da `index.ts`.
- **Rendering testi in `Sharp` su Linux/Docker:** `node:24-slim` non ha tutti i font desktop preinstallati; fare sempre escape XML sicuro nei template SVG e verificare visivamente o nei test che i testi sull’immagine Pin siano resi correttamente (eventualmente incorporando/usando font locali o layout grafici puliti).
- **Limite `1 MB` Firestore:** mai salvare il buffer del Pin `1000×1500` dentro il documento principale `social_posts/{postId}` — usare sempre la sottocollezione `assets/{assetId}`.
- **Nessuna route pubblica non richiesta:** in Scenario #1 niente `/rss/social.xml`, niente Meta OAuth, niente `X-Cron-Secret` o Cloud Scheduler.
- **UI conforme a `DESIGN.md`:** usare solo token `--cs-*` e primitive `Ui*`, zero `!important` Tailwind.

---

## 6. Espansioni future (Scenario #2+, fuori dallo scope attuale)

Quando il flusso Pinterest sarà rodato e vorrai espandere agli altri canali, basterà estendere lo stesso modulo `social-posts` senza riscriverlo:
- **Scenario #2 — Instagram + Facebook Pagina:** aggiungere a `SharpSocialPinComposer` l’esportazione delle 2 slide **`1080×1350` (`4:5`)** (*Slide 1: foto + invito a scorrere; Slide 2: disegno + firma*), generare didascalia/hashtag IG+FB e aggiungere il link diretto a **Meta Business Suite** (`https://business.facebook.com/latest/composer`).
- **Scenario #3 — TikTok / Telegram / RSS opzionale:** esportazione video breve o clip per TikTok Studio, invio rapido a un eventuale canale Telegram, oppure aggiunta di `GET /rss/social.xml` solo se in futuro si vorrà collegare l’import automatico RSS su Pinterest.
