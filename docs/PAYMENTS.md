# ColoraRicordi — Analisi Funzionale Pagamenti & Piano Operativo (Stripe)

> **Versione:** `1.0.0`  
> **Data:** `2026-12-10`  
> **Stato:** **Analisi funzionale e decisioni — Pagamenti non ancora attivi**  
> **Mercato di riferimento:** **Italia**  
> **Documenti collegati:** [`docs/MARKETING.md`](MARKETING.md) · [`docs/REQUIREMENTS.md`](REQUIREMENTS.md)

---

## 1. Obiettivo e filosofia

L’obiettivo è introdurre i pagamenti su **ColoraRicordi** in modo semplice, sicuro e coerente con la strategia di prezzo pensata per il mercato italiano:

- **Solo pacchetti prepagati economici (da `1,90 €` a `4,90 €`):** nessuna formula in abbonamento e nessun rinnovo automatico. Il genitore paga solo ciò che usa quando gli serve.
- **Zero registrazione e zero password:** per un acquisto d’impulso sotto i 5 €, chiedere di creare un account bloccherebbe le vendite. Il cliente paga e inizia subito a generare in pochi secondi.
- **Costi fissi vicini allo zero:** nessun canone mensile fisso lato pagamenti e infrastruttura pagata solo a consumo effettivo.
- **Sviluppo in sicurezza senza toccare la beta attiva:** tutto verrà sviluppato dietro un interruttore di attivazione, così potremo provare l’intero flusso in modalità test senza disturbare gli attuali beta tester fino al giorno del lancio reale.

---

## 2. Requisiti funzionali

### 2.1 Catalogo pacchetti prepagati (una tantum)
- L’utente vede 3 tagli chiari e facili da confrontare nella sezione di creazione:
  - **Mini — `1,90 €`** → `3` crediti *(taglio d’ingresso "prezzo caffè" per provare senza rischi)*.
  - **Standard — `2,90 €`** → `6` crediti.
  - **Convenienza *(Più scelto)* — `4,90 €`** → `10` o `12` crediti *(da definire nella Sezione 4)*.
- Prezzi, valuta (`EUR`) e numero di crediti associati a ogni pacchetto sono stabiliti e verificati **esclusivamente dal sito** al momento della creazione del pagamento: nessun visitatore può alterare prezzi o quantità dal proprio browser.

### 2.2 Esperienza di pagamento con Stripe Checkout
- Alla scelta del pacchetto, l’utente viene accompagnato sulla pagina di pagamento ufficiale ospitata da **Stripe** in italiano.
- Sono supportati i metodi di pagamento più rapidi su smartphone e desktop in Italia: **carte europee** (Visa, Mastercard, Postepay, ecc.), **Apple Pay** e **Google Pay**.
- **Sicurezza dei dati di pagamento:** i numeri delle carte e la verifica bancaria (3D Secure / app della banca) restano interamente su Stripe e non transitano mai dal nostro sito.
- **Metodi esclusi sui micro-importi:** per proteggere il margine su vendite da `1,90–4,90 €`, si attivano solo i metodi a commissione standard europea (`1,5% + 0,25 €`), evitando rateizzazioni o sistemi esterni con commissioni fisse più alte.

### 2.3 Attivazione immediata & sicurezza contro doppi accrediti
- **Zero attese sul dispositivo di acquisto:** appena completato il pagamento su Stripe, l’utente torna automaticamente su ColoraRicordi, vede subito il proprio saldo aggiornato (es. *«6 crediti disponibili»*) e può caricare la foto e generare immediatamente, senza dover aprire l’email né copiare codici.
- **Garanzia di accredito unico e sicuro:** sia il rientro diretto dal browser sia la conferma asincrona inviata da Stripe in background aggiornano il saldo **una sola volta** per ogni pagamento completato.
  - Se l’utente ricarica la pagina più volte, i crediti non vengono raddoppiati.
  - Se l’utente chiude per errore la scheda del browser subito dopo aver pagato (prima del rientro automatico sul sito), i crediti vengono comunque accreditati in automatico e inviati via email.

### 2.4 Saldo unico cumulativo
- Se un cliente soddisfatto acquista un nuovo pacchetto in un secondo momento usando la **stessa email**, i nuovi crediti si **sommano** automaticamente al suo saldo esistente anziché creare un portafoglio separato.
- Il cliente ritrova quindi tutti i suoi crediti residui in un unico posto, sia sul dispositivo appena usato sia dal proprio link email.

### 2.5 Accesso su altri dispositivi e recupero crediti
- **Email automatica post-acquisto:** subito dopo il pagamento, il cliente riceve un’email essenziale (oltre alla ricevuta Stripe) con il riepilogo dei crediti acquistati e un **link personale** per ritrovare il proprio saldo anche da PC, tablet o un altro smartphone.
- **Funzione *«Recupera i miei crediti»*:** nella sezione creatore è presente un accesso discreto per chi cambia dispositivo o cancella i dati del browser. Inserendo l’email usata su Stripe, il sistema invia un nuovo link temporaneo di accesso via email.
- **Protezione della privacy sul recupero:** la schermata mostra sempre un messaggio neutro (del tipo *«Se esiste un saldo associato a questa email, abbiamo inviato un link di accesso»*) e limita i tentativi ripetuti, così nessuno può usare il modulo per scoprire chi ha acquistato sul sito.

### 2.6 Consumo crediti e tutele per il cliente
- Ogni pagina da colorare generata con successo consuma **`1` credito**.
- **Rimborso automatico su errore:** se il motore di generazione si blocca o non produce un disegno valido, il credito viene riaccreditato subito e automaticamente nella stessa operazione.
- **Stampa dell’ultima pagina a saldo zero:** se un cliente consuma il suo ultimo credito disponibile, può comunque scaricare o condividere il PDF A4 e salvare il PNG della pagina appena generata senza restare bloccato.

### 2.7 Coesistenza con inviti gratuiti e accesso amministratore
- Il portafoglio dei **clienti paganti** resta separato dai **codici invito gratuiti** (usati per amici, beta tester e collaborazioni con micro-creator), così contabilità, statistiche di vendita e gestione inviti restano sempre pulite.
- Entrambi consentono di generare pagine nella stessa interfaccia; l’amministratore autenticato continua invece a generare senza consumare crediti.

### 2.8 Rimborsi e contestazioni
- **Rimborsi:** se decidi di rimborsare un ordine dalla dashboard Stripe, il sistema riceve l’avviso automatico e storna in automatico i crediti residui collegati a quell’ordine.
- **Contestazioni bancarie (chargeback):** in caso di contestazione di un pagamento su Stripe, il portafoglio associato viene sospeso automaticamente per evitare utilizzi impropri fino alla risoluzione.

### 2.9 Limiti giornalieri intelligenti
- L’eventuale limite giornaliero anti-abuso pensato per le prove gratuite non deve mai bloccare chi ha pagato.
- I tetti di sicurezza giornalieri saranno quindi separati: un tetto prudente per le prove gratuite senza acquisto e un tetto di sicurezza molto più ampio per le generazioni coperte da pacchetti pagati (sempre in coerenza con il tetto di spesa AI impostato sul cloud).

### 2.10 Controllo e supporto per l’amministratore
Nella Console Admin verrà aggiunta una sezione dedicata a **Ordini e Vendite** per permetterti di gestire tutto senza dover sempre aprire più strumenti:
- Riepilogo incassi, numero ordini per pacchetto e crediti usati/residui.
- Confronto tra incassi reali e costi AI sostenuti, così da tenere d’occhio il margine netto.
- **Supporto rapido in 1 clic:** possibilità di cercare un cliente per email o ordine e reinviare subito un nuovo link personale di accesso se ha smarrito la mail originale.

### 2.11 Anteprima gratuita con filigrana *(funzionalità prevista ma separabile)*
- È prevista `1` anteprima gratuita a bassa risoluzione con filigrana ben visibile, senza chiedere email né registrazione e protetta da controlli anti-abuso.
- **Scelta chiave sulla privacy:** oggi ColoraRicordi non salva mai le foto né i disegni generati sui propri server. Questo crea un bivio pratico per l’anteprima gratuita:
  - **Opzione A (100% zero salvataggio — consigliata):** l’anteprima serve a mostrare dal vivo la qualità del disegno sulla propria foto; dopo l’acquisto del pacchetto, l’utente genera la versione pulita in alta definizione usando `1` credito (nessuna immagine viene mai trattenuta).
  - **Opzione B (sblocco diretto dello stesso disegno):** richiederebbe di conservare temporaneamente il disegno pulito sul server in attesa dell’acquisto, aumentando la complessità tecnica e richiedendo modifiche più articolate all’informativa privacy.

---

## 3. Decisioni già prese

| Decisione | Perché l’abbiamo scelta |
| :--- | :--- |
| **Pagina di pagamento ospitata da Stripe Italia** | Zero canone fisso, Apple Pay / Google Pay inclusi, commissione europea standard (`1,5% + 0,25 €`), nessuna gestione di dati carta sul nostro sito e risparmio di `0,25–0,38 €` a ordine rispetto a un Merchant of Record estero sui micro-importi. |
| **Solo pacchetti prepagati (`1,90 € / 2,90 € / 4,90 €`), zero abbonamenti** | I genitori italiani preferiscono pagare una volta sola sotto i `5 €` senza vincoli mensili; evitare tagli sotto `1,50 €` impedisce alla quota fissa Stripe (`0,25 €`) di erodere il margine. |
| **Accesso senza account né password** | Riduce l’abbandono prima del pagamento: uso immediato sullo stesso dispositivo al rientro da Stripe e recupero tramite link email per altri dispositivi. |
| **Portafoglio clienti separato dagli inviti gratuiti** | Mantiene puliti i conti reali rispetto ai crediti omaggio per beta tester e collaborazioni gratuite con micro-creator. |
| **Doppio controllo automatico sull’accredito** | Garantisce che i crediti arrivino una sola volta e senza buchi anche se il cliente chiude la pagina troppo presto o se la notifica bancaria arriva con qualche secondo di ritardo. |
| **Email inviate dal dominio `coloraricordi.it`** | Usare un mittente reale verificato (es. `ciao@coloraricordi.it`) evita che il link personale di recupero crediti finisca nello spam dei clienti. |
| **Interruttore di attivazione separato dal lancio** | Permette di costruire e testare tutto in produzione in modalità prova prima di mostrare i prezzi ai visitatori. |

---

## 4. Decisioni ancora da prendere

Segna qui le tue preferenze prima di avviare l’implementazione:

| Tema | Opzioni disponibili | Raccomandazione | Scelta |
| :--- | :--- | :--- | :---: |
| **Crediti nel pacchetto Convenienza (`4,90 €`)** | `10` pagine (`0,49 €/pag`) oppure `12` pagine (`0,41 €/pag`) | **`10` pagine** all’inizio (margine leggermente più alto, puoi sempre alzare a `12` come promo) | `[ ] 10` / `[ ] 12` |
| **Anteprima gratuita con filigrana** | Includerla subito al lancio oppure attivarla in un secondo momento; e **Opzione A** (zero salvataggio) vs **Opzione B** (sblocco diretto) | **Dopo aver stabilizzato i pagamenti**, con **Opzione A** (zero salvataggio foto sul server) | `[ ] Subito` / `[ ] Dopo` |
| **Servizio email gratuito** | **Resend** (`3.000` email/mese gratis) oppure **Brevo** (`300` email/giorno gratis) | **Resend** (più immediato per email transazionali veloci e recupero crediti) | `[ ] Resend` / `[ ] Brevo` |
| **Scadenza crediti & politica rimborso** | Crediti senza scadenza oppure validi `12` mesi; rimborso entro `14` giorni se `0` crediti usati | **Senza scadenza** (o `12` mesi per pulizia contabile) + **rimborso garantito entro `14` giorni se `0` crediti usati** (con rinuncia al recesso dalla prima generazione avviata) | `[ ] No scad.` / `[ ] 12 mesi` |
| **Inquadramento fiscale Italia** | Regime **Forfettario** (niente IVA in fattura/ricevuta) oppure **Ordinario** (IVA 22% inclusa nel prezzo) | Confrontarsi con commercialista (verifica anche eventuale esonero INPS se lavoro dipendente full-time) | `[ ] Forfettario` / `[ ] Ordinario` |
| **Gestione prezzi su Stripe** | Listino gestito direttamente dall’app (zero passaggi manuali tra prova e reale) oppure prodotti/prezzi creati a mano su Stripe | **Gestito dall’app** (evita errori di allineamento tra ambiente di prova e ambiente reale) | `[ ] App` / `[ ] Dashboard` |

---

## 5. Prerequisiti esterni prima del lancio reale

Prima di accettare pagamenti veri con carta su `coloraricordi.it`, vanno completati questi 4 passaggi fuori dal codice:

- [ ] **1. Verifica fiscale col commercialista:** apertura o verifica Partita IVA, codice attività adatto, verifica posizione INPS e conferma su come registrare i corrispettivi/ricevute per vendite digitali B2C in Italia (ed eventuale richiesta fattura).
- [ ] **2. Attivazione completa account Stripe Italia:** verifica identità, collegamento conto IBAN, impostazione nome visibile sull’estratto conto del cliente (`COLORARICORDI.IT`), abilitazione Apple Pay / Google Pay e ricevute automatiche di Stripe.
- [ ] **3. Verifica dominio email `coloraricordi.it`:** configurazione dei record DNS sul dominio presso il servizio email scelto (es. indirizzo mittente `ciao@coloraricordi.it`) per avere consegna affidabile in posta in arrivo.
- [ ] **4. Aggiornamento pagine legali e visibilità su Google:**
  - Inserimento dati titolare / Partita IVA su *Contatti* e piè di pagina.
  - Aggiornamento *Privacy* (inclusione trattamento dati pagamento Stripe, invio email e cookie tecnico del saldo crediti) e *Condizioni di vendita*.
  - Ripristino pagina dedicata al *Diritto di recesso* (con spiegazione chiara sull’acquisto di contenuti digitali immediati).
  - Sblocco dell’indicizzazione per i motori di ricerca e collegamento a Google Search Console.

---

## 6. Prossimi passi (Piano operativo)

Il percorso consigliato procede per piccoli blocchi verificabili, così puoi provare tutto con carte finte prima di aprire al pubblico:

1. **Step 0 — Chiusura decisioni aperte & verifica fiscale**  
   Scegli le opzioni nella tabella della Sezione 4 (in particolare `10` vs `12` crediti e il servizio email) e avvia il confronto fiscale col commercialista insieme alla verifica dell’account Stripe.
2. **Step 1 — Motore pagamenti e crediti (in modalità prova)**  
   Costruzione della gestione pacchetti, collegamento sicuro con Stripe in modalità test, accredito unico con somma dei riacquisti, rimborso automatico su errore AI e gestione di rimborsi/contestazioni.
3. **Step 2 — Esperienza d’acquisto utente & pannello Ordini Admin**  
   Inserimento dei 3 pacchetti nella sezione di creazione delle pagine, rientro immediato sul dispositivo con saldo visibile, flusso *«Recupera i miei crediti»* via email e nuova scheda *Ordini e Vendite* nella Console Admin.
4. **Step 3 — Email su dominio, testi legali e collaudo completo**  
   Collegamento dell’indirizzo email verificato su `coloraricordi.it`, aggiornamento delle pagine legali e test completo di tutti gli scenari (acquisto riuscito, chiusura anticipata della scheda, secondo acquisto cumulativo, recupero su altro telefono, rimborso da dashboard Stripe).
5. **Step 4 — Eventuale anteprima gratuita & Go-Live reale**  
   *(Se scelta)* aggiunta dell’anteprima gratuita con filigrana, attivazione delle chiavi reali Stripe, sblocco indicizzazione Google e primo test reale con pacchetto da `1,90 €` (seguito da rimborso di prova) prima di promuovere su Pinterest e community.
