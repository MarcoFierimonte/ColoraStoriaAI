# ColoraRicordi — Strategia di Marketing & Prezzi (Fase 2)

> **Versione:** `1.2.1`  
> **Data:** `2026-12-10`  
> **Stato:** **Strategia formalizzata per la Fase 2 (post-beta, pagamenti abilitati — non ancora attiva)**  
> **Mercato di riferimento:** **Italia**  
> **Documenti collegati:** [`docs/PAYMENTS.md`](PAYMENTS.md) · [`docs/SOCIAL_AUTOMATION.md`](SOCIAL_AUTOMATION.md)

---

## 1. Posizionamento & Pubblico (in parole semplici)

ColoraRicordi si concentra su **foto singole varie da colorare**: trasformare qualsiasi foto personale (animali, giocattoli, mezzi, paesaggi, persone e ricordi di famiglia) in una pagina A4 in bianco e nero pronta da stampare in pochi secondi.

- **Cosa NON facciamo come priorità:** ci distacchiamo dalla formula affollata dei **libri personalizzati da 20–30 €**. Esistono già tanti servizi di libri illustrati, richiedono all’utente molto tempo per scegliere 15 foto e hanno un prezzo che frena l’acquisto d’impulso.
- **Cosa offriamo invece:** **immediatezza, varietà ed economicità**. Un’app leggera per avere subito *«quella foto di oggi»* pronta da colorare a casa, spendendo meno di una merenda.
- **Pubblico ideale in Italia:**
  1. Genitori di bambini tra **2 e 8 anni** (attività per giorni di pioggia, weekend, feste, vacanze).
  2. Nonni, zii e parenti (piccoli pensieri personalizzati veloci).
  3. Maestre di asilo nido, scuola dell’infanzia e primaria (schede personalizzate su gite, oggetti o animali della classe).
  4. Amanti di cani, gatti e animali domestici.

---

## 2. Regole di Prezzo & Pagamenti (Decisioni iniziali)

Queste regole definiscono il modello economico semplice della Fase 2: **costi fissi vicini allo zero**, **prezzi bassi per l’utente** e **margine sano su ogni vendita**.

1. **Solo pacchetti prepagati, nessun abbonamento obbligatorio:** i genitori italiani preferiscono comprare crediti a consumo senza il pensiero di un rinnovo mensile.
2. **Tetto massimo `4,90 €` per pacchetto:** mantenere l’offerta sotto la soglia psicologica dei `5 €` facilita l’acquisto immediato e spinge gli utenti soddisfatti a ricomprare più volte durante l’anno.
3. **Listino di riferimento (3 tagli semplici):**
   - **Mini — `1,90 €` → `3` generazioni** (`0,63 €/pagina`) — *taglio d’ingresso "prezzo caffè" per provare senza rischi. Non scendere mai sotto `1,50 €` (es. `0,99 €`), perché le commissioni fisse dei pagamenti erodono troppo margine.*
   - **Standard — `2,90 €` → `6` generazioni** (`0,48 €/pagina`).
   - **Convenienza *(Più scelto)* — `4,90 €` → `10–12` generazioni** (`0,41–0,49 €/pagina`) — *a soli `2 €` in più rispetto allo Standard offre il doppio delle pagine.*
4. **Prova gratuita anti-abuso (1 anteprima con watermark, senza registrazione):** invece di regalare molte generazioni libere che bruciano credito AI con i curiosi, offrire **`1` anteprima gratuita a bassa risoluzione con watermark ben visibile** (protetta da **Cloudflare Turnstile**, cookie tecnico `HttpOnly` firmato, limite per IP e tetto giornaliero globale `MAX_DAILY_GENERATIONS`, senza chiedere account né email; costo ~`0,04 €`). L’utente vede subito il risultato sulla propria foto e può sbloccare il PDF A4 pulito acquistando un pacchetto.
5. **Gateway di pagamento — Stripe Checkout Italia:** usare **Stripe Checkout** (`1,5% + 0,25 €` sulle carte europee standard, Apple Pay / Google Pay inclusi, nessun canone fisso mensile; email già raccolta da Stripe per ricevuta e recupero crediti). Per il solo mercato italiano evitare Merchant of Record esteri (come Paddle, `5% + ~0,46 €`), che sui micro-importi pesano molto di più.
6. **Gestione crediti senza account (uso immediato sul dispositivo + recupero via email):**
   - **Saldo lato server su Firestore (evoluzione di `beta-access`):** nessun login e nessuna password; il webhook firmato di Stripe (`checkout.session.completed`) accredita in modo idempotente (`stripeSessionId`) i crediti su Firestore, con scalatura atomica a ogni generazione e rimborso automatico in caso di errore AI.
   - **Uso immediato sullo stesso dispositivo (zero passaggi extra):** al rientro da Stripe Checkout il server imposta subito il cookie `HttpOnly` firmato sul dispositivo usato per pagare. L’utente vede immediatamente il proprio saldo (es. *«10 crediti disponibili»*) e può generare subito le immagini senza aprire l’email né inserire codici.
   - **Recupero su altri dispositivi dalla mail:** in parallelo il backend invia 1 email essenziale (Resend/Brevo Free Tier) con il **link personale di accesso** per ritrovare i crediti residui su PC, tablet o un altro telefono; è inoltre previsto un comando *«Recupera i miei crediti»* inserendo l’email usata su Stripe (con eventuale somma sul saldo già legato alla stessa email).
   - **Regola UX (semplice e con pochi testi):** mantenere l’intero flusso pulito, diretto e privo di muri di testo — pochi messaggi brevi e chiari (saldo crediti ben visibile, conferma rapida del pagamento e una sola nota chiara sul link inviato via email per l’uso da altri dispositivi).
7. **Controllo costi infrastruttura & AI:**
   - Mantenere lo stack serverless *scale-to-zero* (`Cloud Run`, `Firestore Native`, `Resend` o `Brevo` in Free Tier) con costi fissi tecnici nell’ordine di **`1–5 €/mese`**.
   - Usare il modello bilanciato/economico attivo (`gemini-nano-banana-2.1` ~`0,035 €/pagina`, oppure `gemini-3.1-flash-lite-image` ~`0,032 €/pagina`) mantenendo i ridimensionamenti lato server (`<= 1280 px`).
   - Tenere sempre attivi il tetto giornaliero globale (`MAX_DAILY_GENERATIONS`) e lo Spend Cap GCP (`infra/monitoring.tf`) per evitare spese impreviste.
8. **Prerequisito fiscale prima dell’apertura ai pagamenti:** prima di attivare Stripe su un sito pubblico, confrontarsi con un commercialista per l’inquadramento corretto in Italia (Partita IVA / Regime Forfettario) e verificare la posizione **INPS** (ad esempio l’eventuale esonero dai contributi fissi per chi ha già un lavoro dipendente full-time).

---

## 3. Regole di Marketing & Distribuzione (100% Free Tier / Organico)

### Regola 1 — ZERO pubblicità a pagamento (niente Google Ads né Meta Ads)
Finché il pacchetto massimo costa **`4,90 €`**, **non si comprano annunci a pagamento**. Tutto il traffico deve arrivare da canali organici gratuiti o quasi gratuiti, così ogni vendita lascia un margine reale.

### Regola 2 — Prerequisiti tecnici prima di aprire al pubblico
1. **Dominio proprietario (`coloraricordi.it`) — Completato:** registrato su Aruba (`~10–15 €/anno`) e già **attivo in HTTPS** su `https://coloraricordi.it` (con redirect canonico `301` da `www.coloraricordi.it`) tramite **Cloud Run Domain Mapping** gratuito in `europe-west1` e proprietà già verificata in **Google Search Console**, al posto dell’URL tecnico di Cloud Run.
2. **Sblocco indicizzazione Google:** aggiornare [`web-app/public/robots.txt`](../web-app/public/robots.txt) consentendo l’indicizzazione delle pagine pubbliche (`Allow: /`) ed escludendo solo `/admin` e `/api`, aggiungere una `sitemap.xml` e collegare **Google Search Console** (100% gratuito, zero cookie).
3. **Zero cookie di profilazione:** finché non usiamo Pixel pubblicitari o analytics invasivi, il sito resta pulito e leggero (senza bisogno di banner cookie invasivi per tracciamento pubblicitario).

### Regola 3 — I 4 canali organici gratuiti su cui concentrarsi

1. **Disegni gratuiti da stampare come calamita (SEO Google + Pinterest):**
   - Mantenere attiva e visibile la sezione pubblica `#libri-gratuiti` (piccole raccolte gratuite di disegni pronti da stampare senza registrazione), dando a ogni raccolta una pagina o URL dedicato e descrittivo.
   - Chi cerca su Google o Pinterest *«disegni dinosauri da colorare PDF»* atterra gratuitamente sul sito, scarica un set gratuito e scopre subito sopra che può trasformare anche le *proprie foto* con `1,90–4,90 €`.
2. **Preparatore Post Social & pubblicazione manuale assistita ([`docs/SOCIAL_AUTOMATION.md`](SOCIAL_AUTOMATION.md)):**
   - **Scenario #1 di partenza — Pinterest:** preparare in `/admin?tab=social` **3 Pin a settimana** (`Sharp` `1000×1500` + Titolo/Descrizione SEO con Gemini) alternando **50% Pin «Disegni gratuiti»** (link `/#libri-gratuiti`) e **50% Pin «Prima → Dopo»** (link `/#crea`), pubblicandoli o programmandoli a mano in ~1 minuto tramite link diretto (zero API OAuth da mantenere, zero tool esterni a pagamento). Seguirà nello Scenario #2 la pubblicazione su **Instagram e Facebook Pagina** (Caroselli `4:5` tramite Meta Business Suite).
   - **Regola privacy ferrea sui social pubblici:** non usare **mai** foto caricate dagli utenti e non mostrare **mai** volti di minori reali; usare esclusivamente foto proprie o con licenza libera di animali, giocattoli, mezzi e paesaggi.
3. **Passaparola stampato direttamente sui fogli A4:**
   - Inserire una firma discreta e non invasiva sul bordo inferiore dei PDF gratuiti e delle pagine generate (es. `Creato con ColoraRicordi · coloraricordi.it`): ogni foglio portato a scuola, dai nonni o a una festa diventa un biglietto da visita a costo zero.
4. **Email leggera, Community & Micro-creator (0 €):**
   - **Raccolta email al posto del solo `mailto:`:** usare **Resend** (`3.000` email/mese gratis) o **Brevo** (`300` email/giorno gratis) per raccogliere interessati o mandare un promemoria utile (*«Nuovi disegni gratis da stampare + prova l’app»*).
   - **Community mirate senza spam:** condividere le raccolte gratuite (soprattutto su temi stagionali come Natale, Carnevale, Pasqua, Estate) nei gruppi di genitori, maestre e appassionati di animali, portando valore prima di parlare dei pacchetti.
   - **Micro-creator in baratto (0 €):** offrire pacchetti di crediti gratis a 15–20 piccole pagine italiane (`1.000–10.000` follower: mamme creative, maestre, profili pet) affinché mostrino il risultato sulle loro foto se l’app gli piace davvero.

### Regola 4 — Presenza umana minima (`~10 minuti/settimana`)
La console `/admin?tab=social` prepara grafiche e testi SEO in pochi secondi così da pubblicare a mano in pochissimi minuti a settimana; in più, quando un genitore commenta sotto un post (*«Funziona anche coi gatti?»*, *«Quanto costa?»*) rispondere di persona in modo cordiale è ciò che trasforma la curiosità in fiducia e vendite. Inoltre, controllare settimanalmente la scheda `/admin?tab=feedback` per migliorare prompt e chiarezza del sito.

---

## 4. Numeri e KPI minimi da monitorare

Controllare una volta al mese (usando Google Search Console, Stripe e la Console Admin `/admin`):

| Indicatore | Cosa ci dice |
| :--- | :--- |
| **Impression e clic da Google / Pinterest** | Se i disegni gratuiti stanno attirando traffico nuovo a costo zero |
| **Anteprime gratuite create vs vendite chiuse** | Se la qualità dei disegni e il prezzo convincono chi prova l’app |
| **Scontrino medio e pacchetto più venduto** | Se `1,90 € / 2,90 € / 4,90 €` è bilanciato (es. target scontrino medio `~3,50 €`) |
| **Costo AI reale vs incassi Stripe** | Verifica in `/admin?tab=telemetry` che i costi AI restino sotto il `15%` dell’incasso |
| **Voto medio e commenti in Feedback** | Qualità percepita di modalità *Fedele* e *Creativa* (`/admin?tab=feedback`) |

### Soglie orientative di sostenibilità (traffico organico, scontrino medio `~3,50 €`)
Con costi fissi tecnici quasi nulli (`~1–5 €/mese`) e margine medio per vendita di circa **`~2,90 €`** (al netto di AI e Stripe, prima delle imposte personali):
- **`~35` vendite/mese** *(~1 al giorno)* → **`~100 €/mese`** di margine operativo.
- **`~170` vendite/mese** *(~5–6 al giorno)* → **`~500 €/mese`** di margine operativo.

---

## 5. Perché abbiamo scelto questa strategia (Motivazioni in parole semplici)

### Perché foto singole e non libri personalizzati?
- Il mercato dei libri personalizzati da 20–30 € è molto competitivo ed è faticoso anche per il cliente (caricare 15 foto giuste, ordinare le pagine, controllare tutto, aspettare).
- La **pagina singola istantanea** si usa in 30 secondi con una sola foto appena scattata sul telefono: abbassa enormemente lo sforzo per iniziare e rende naturale tornare più volte nel tempo.

### Perché i tagli `1,90 € / 2,90 € / 4,90 €` (e perché evitare `0,99 €`)?
I conti parlano chiaro. Calcolando `~0,045 €/pagina` di AI (costo base `0,035 €` più un `+25%` di sicurezza per eventuali errori o rigenerazioni) e le commissioni **Stripe UE (`1,5% + 0,25 €`)**:

| Pacchetto | Prezzo | Costo AI (+25%) | Commissione Stripe | Margine netto (Forfettario / no IVA) | Margine netto (se IVA 22% inclusa) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| *Sconsigliato:* 2 pag. | **0,99 €** | 0,09 € | 0,27 € *(27%!)* | **0,63 €** *(64%)* | **0,45 €** *(45%)* |
| **Mini** — 3 pag. | **1,90 €** | 0,14 € | 0,28 € *(15%)* | **1,48 €** *(78%)* | **1,14 €** *(60%)* |
| **Standard** — 6 pag. | **2,90 €** | 0,27 € | 0,29 € *(10%)* | **2,34 €** *(81%)* | **1,82 €** *(63%)* |
| **Convenienza** — 10 pag. | **4,90 €** | 0,45 € | 0,32 € *(6,5%)* | **4,13 €** *(84%)* | **3,25 €** *(66%)* |
| **Convenienza+** — 12 pag. | **4,90 €** | 0,54 € | 0,32 € *(6,5%)* | **4,04 €** *(82%)* | **3,16 €** *(64%)* |

- A **`0,99 €`**, i soli `0,25 €` fissi di Stripe si mangiano oltre un quarto dell’incasso prima ancora di pagare l’AI.
- Da **`1,90 €` a `4,90 €`**, invece, resta in tasca il **`78–84%`** dell’incasso (in regime senza IVA) mantenendo il servizio super economico per chi compra.
- Offrire un **taglio piccolo (`1,90 €`)** toglie ogni paura a chi prova per la prima volta, mentre mettere **`10–12` pagine a `4,90 €`** rende conveniente fare subito il pacchetto più grande.

### Perché NO a Google Ads e Meta Ads?
Per capire se una pubblicità conviene si guarda il **CAC** (*quanto spendi in annunci per ottenere 1 cliente che paga*):

$$\text{CAC} = \frac{\text{Costo di 1 clic}}{\text{Percentuale di visitatori che comprano}}$$

- In Italia nel settore famiglie/app, un clic su **Meta Ads** costa spesso `0,35–0,70 €` e su **Google Ads** `0,60–1,50 €`.
- Anche con un sito molto bravo che converte il `3%` dei visitatori (3 acquirenti ogni 100 clic), un singolo cliente pagante costa **`12–35 €+` di pubblicità**.
- Spendere `12 €` di pubblicità per vendere un pacchetto da `4,90 €` significa **perdere soldi su ogni ordine**. Con prezzi così accessibili, il marketing deve essere per forza organico (gratis).

### Perché puntare su Pinterest, SEO (disegni gratuiti) e Caroselli Prima→Dopo?
- **Pinterest** funziona come un motore di ricerca per immagini: genitori e maestre cercano ogni giorno disegni da stampare e, a differenza dei post su Instagram che spariscono dopo 24 ore, un Pin porta visite gratuite per mesi.
- **I Caroselli Prima → Dopo** (Slide 1: foto reale; Slide 2: disegno B/N) mostrano in 3 secondi cosa fa l’app senza doverla spiegare a parole, e costringono l’utente a fare *swipe*, un segnale che gli algoritmi premiano gratuitamente.

### Perché Stripe Italia invece di un Merchant of Record?
Un Merchant of Record (come Paddle, `5% + ~0,46 €`) è utilissimo quando vendi in tutto il mondo a `20–50 €` per evitare la gestione dell’IVA estera. Vendendo in **Italia** con micro-pagamenti da `1,90–4,90 €`, invece, la quota fissa da `~0,46 €` è quasi il doppio rispetto a quella di Stripe (`0,25 €`): tenere Stripe sul mercato italiano fa risparmiare circa **`0,25–0,38 €` netti su ogni singolo ordine**.

### Perché crediti senza account (uso immediato + link via email)?
Chiedere registrazione o password prima di un acquisto d’impulso da `1,90–4,90 €` aumenta gli abbandoni al checkout. Salvando invece il saldo su Firestore e attivandolo automaticamente sul dispositivo pagante tramite cookie `HttpOnly` firmato (riutilizzando l’architettura atomica già pronta in `beta-access`), l’utente inizia a generare in pochi secondi con zero passaggi extra, mentre l’email già raccolta da Stripe funge da chiave semplice per recuperare i crediti su altri dispositivi.
