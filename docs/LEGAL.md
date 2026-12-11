# ColoraRicordi — Guida Legale, Fiscale & Adempimenti (`coloraricordi.it`)

> **Versione:** `1.0.1`  
> **Data:** `2026-12-11`  
> **Stato:** **Prerequisito pre-lancio pagamenti (`REQ-FUT-04`) — Fase 1.5 Beta gratuita con validazione Fake Door attualmente attiva**  
> **Mercato di riferimento:** **Italia**  
> **Documenti collegati:** [`docs/PAYMENTS.md`](PAYMENTS.md) · [`docs/MARKETING.md`](MARKETING.md) · [`docs/REQUIREMENTS.md`](REQUIREMENTS.md)

> *Nota importante: questo documento raccoglie verifiche normative di supporto applicate a `coloraricordi.it` per preparare il confronto con il commercialista. Non costituisce consulenza fiscale o legale formale e ogni scelta operativa va validata da un professionista abilitato.*

---

## PARTE 1 — Guida Semplice per `coloraricordi.it` *(senza tecnicismi)*

### 1.1 In parole semplici: cosa significa per `coloraricordi.it`

Oggi `coloraricordi.it` è in **beta gratuita con validazione pubblica Fake Door e inviti**, quindi **non incassa denaro**: fino a quando resta gratuita e senza pubblicità a pagamento non servono Partita IVA né adempimenti fiscali sui pagamenti.

Nel momento in cui apriremo al pubblico i pacchetti prepagati da **`1,90 €` / `2,90 €` / `4,90 €`** con Stripe Checkout:

1. **Serve la Partita IVA prima di incassare il primo euro:** un sito web pubblico aperto 24/7 che vende crediti in automatico è un’attività abituale, non una «prestazione occasionale» (non esiste una soglia di «5.000 € senza Partita IVA» per l’e-commerce continuativo).
2. **Sotto quale regime fiscale operi (`Forfettario` vs `Ordinario`):**
   - **Regime Forfettario (scenario ideale se hai i requisiti):** non applichi l’IVA sui prezzi (`1,90 € / 2,90 € / 4,90 €` restano netti IVA per te, margine operativo `78–84%` prima di tasse personali e contributi) e **non attivi Stripe Tax** (risparmiando lo `0,5%` su ogni vendita). *Attenzione:* per accedervi nel 2026, il tuo reddito lordo da lavoro dipendente dell’anno precedente non deve aver superato **`35.000 €`**.
   - **Regime Ordinario (se superi i `35.000 €` da dipendente):** i prezzi al pubblico includono l’IVA **`22%`** (es. su `4,90 €` circa `0,88 €` vanno allo Stato come IVA, margine `60–66%`), ma puoi scaricare l’IVA su costi AI/cloud/commercialista.
3. **Niente registratore di cassa e niente scontrini per ogni ordine:** vendendo crediti digitali a privati consumatori in Italia (*commercio elettronico diretto B2C*), la legge ti **esonera** dall’emettere scontrini elettronici o fatture per ogni singolo acquisto da `1,90 €` (devi emettere fattura elettronica solo se il cliente la chiede esplicitamente al momento dell’acquisto). Ti basta tenere un riepilogo/registro giornaliero del totale incassato.
4. **Costi esteri (Stripe e Google Gemini) se sei in Forfettario:**
   - **Stripe (`1,5% + 0,25 €`):** le sue commissioni sui pagamenti sono esenti da IVA (`0 €` di IVA da versare in più), ma vanno comunicate ogni mese dal commercialista in fattura elettronica integrativa (`TD17` a `0 €`).
   - **Google Cloud / Gemini API (o OpenAI / Resend):** essendo fornitori esteri di servizi cloud/AI, in Forfettario ci paghi sopra il **`22%` di IVA** tramite F24. Sui nostri numeri reali pesa circa **`+0,01 €` a pagina** (`~0,045 € → ~0,055 €`), quindi non intacca la sostenibilità dei pacchetti.
5. **Cosa dobbiamo aggiungere sul sito prima di vendere:**
   - Il **numero di Partita IVA** visibile in home page / piè di pagina e i dati del titolare su *Contatti*.
   - Il ripristino della pagina **`/recesso`** e una **casella esplicita al checkout** in cui l’utente accetta che, iniziando subito a generare le pagine digitali, rinuncia al recesso legale di 14 giorni sui crediti già usati (mantenendo comunque il rimborso amichevole entro 14 giorni se non ha usato nessun credito).

---

### 1.2 Punti bloccanti ed eventuali soluzioni

| Punto | Blocca lo sviluppo o Test Mode? | Blocca l’apertura ai pagamenti reali? | Soluzione pratica per `coloraricordi.it` |
| :--- | :---: | :---: | :--- |
| **1. Incassi reali senza Partita IVA** | **No** | **Sì (bloccante)** | Sviluppare e testare tutto in **Stripe Test Mode** tenendo attivo l’interruttore di beta privata. Attivare le chiavi reali solo dopo l’apertura della P.IVA. *(Nota: neanche usare un Merchant of Record estero come Paddle elimina l’obbligo di P.IVA in Italia per un’attività continuativa.)* |
| **2. Reddito da lavoro dipendente `> 35.000 €` lordi (CU anno precedente)** | **No** | **Blocca solo il Forfettario** | Controllare subito la propria CU dell’anno precedente. Se è sotto `35.000 €`, si può puntare al Forfettario; se è sopra `35.000 €`, valutare il **Regime Ordinario** (i pacchetti restano comunque sostenibili con margine `60–66%`) oppure confrontarsi col commercialista. |
| **3. Rischio contributi fissi INPS (~`4.500 €/anno`)** | **No** | **Sì (rischio economico se non verificato prima)** | Dipende da contratto di lavoro e codice ATECO scelto col commercialista:<br>• Se **dipendente full-time** + **Gestione Commercianti/Artigiani**, chiedere l’**esonero totale** dai contributi fissi nella pratica di apertura (ComUnica).<br>• Se invece l’attività ricade in **Gestione Separata**, **non ci sono contributi fissi**: paghi il **`24%`** solo sull’utile reale (`0 €` se incassi `0 €`). |
| **4. Vincoli del contratto di lavoro dipendente** | **No** | **Sì (contrattuale)** | Verificare che il contratto da dipendente privato non abbia clausole di esclusiva o conflitto d’interessi (nel pubblico impiego serve invece verifica/autorizzazione preventiva). |
| **5. Invio mensile `TD17` (Stripe/Google) & pagine legali sul sito** | **No** | **Sì (pre-lancio)** | Affidarsi a un commercialista o servizio online abituato a e-commerce/Stripe per automatizzare i `TD17` mensili; lato codice, completare P.IVA nel footer, `/recesso`, `/privacy`, `/condizioni` e spunta consenso checkout prima del Go-Live. |

---

### 1.3 Azioni possibili *(Next Steps pratici)*

#### Fase A — Subito *(0 € di spesa, nessun blocco sul codice)*
1. **Controlla la tua ultima CU da lavoro dipendente:** verifica se il reddito lordo è `<= 35.000 €` o superiore e verifica eventuali clausole di esclusiva nel tuo contratto di lavoro.
2. **Avvia lo sviluppo tecnico in sicurezza:** possiamo implementare fin da subito Stripe Checkout e il portafoglio crediti dietro l’interruttore `PAYMENTS_ENABLED=false`, testando tutto con carte finte in **Stripe Test Mode** senza esporre alcun prezzo agli utenti.

#### Fase B — Prima di accettare pagamenti reali *(1 colloquio col commercialista)*
Porta al commercialista queste **5 domande secche** su `coloraricordi.it`:
1. *«In base alla mia CU da lavoro dipendente (`35.000 €`), nel 2026 posso accedere al Regime Forfettario o devo usare l’Ordinario?»*
2. *«Quale codice ATECO 2025 usiamo per una web app AI B2C che vende pacchetti prepagati di crediti digitali (Sezione J: `58.2` o `62`/`63`) e comporta l’iscrizione in Camera di Commercio?»*
3. *«Avendo un lavoro dipendente full-time, rientro nell’esonero totale dei contributi fissi INPS Commercianti oppure vado in Gestione Separata al `24%` senza contributi fissi?»*
4. *«Come gestiamo in pratica il registro giornaliero dei corrispettivi B2C (esonerati da scontrino elettronico) e l’invio mensile dei `TD17` per Stripe (`N4` esente) e Google Cloud/Gemini (`22%`)?»*
5. *«Quali dati esatti (Partita IVA, eventuale REA/PEC) devo mostrare nel footer di `coloraricordi.it` e in `/contatti`?»*

#### Fase C — Al momento del Go-Live pubblico
1. Aprire Partita IVA (+ iscrizione VIES per fornitori esteri) e completare la verifica identità/IBAN su **Stripe Italia** (lasciando **Stripe Tax disattivato** se in Forfettario).
2. Aggiornare su `coloraricordi.it` il footer/home page con la P.IVA, le pagine `/contatti`, `/privacy`, `/condizioni`, `/recesso` e la spunta sul consenso immediato al checkout.
3. Passare da chiavi Stripe Test a Live (`robots.txt` + `sitemap.xml` sono già stati sbloccati nella Fase 1.5 Fake Door) e fare un test reale da `1,90 €` (seguito da rimborso di prova).

---

## PARTE 2 — Riferimenti Tecnici, Normativa e Memoria *(Italia & UE — 2026)*

Questa sezione conserva tutti i riferimenti normativi puntuali, i codici fiscali e le regole tecniche verificate su fonti primarie per riferimento futuro e confronto con il commercialista.

### 2.1 Quadro normativo di dettaglio

1. **Partita IVA obbligatoria & esposizione obbligatoria sul sito:**
   - La vendita continuativa e automatizzata di pacchetti crediti su sito web pubblico costituisce esercizio abituale di attività economica ai fini IVA (artt. 1, 4 e 5, [D.P.R. 26 ottobre 1972, n. 633](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED)), non prestazione occasionale.
   - È obbligatorio indicare il numero di **Partita IVA nella home page** del sito web (tipicamente nel footer visibile da tutte le pagine) ai sensi dell’art. 35, comma 1, [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED) (chiarito dalla Risoluzione Agenzia delle Entrate n. 60/E del 2006; l’omessa indicazione è sanzionata dall’art. 11 del D.Lgs. 471/1997 con sanzione amministrativa da `250 €` a `2.000 €`), insieme alle informazioni generali del prestatore richieste dall’art. 7 del [D.Lgs. 9 aprile 2003, n. 70](https://www.normattiva.it/eli/id/2003/04/14//003G0090/CONSOLIDATED).

2. **Regime Forfettario vs Regime Ordinario (precisazioni 2026):**
   - **Franchigia IVA, non «esenzione» tecnica:** il Regime Forfettario (art. 1, commi 54–89, [Legge 23 dicembre 2014, n. 190](https://www.normattiva.it/eli/id/2014/12/29//14G00203/CONSOLIDATED); tetto ricavi `85.000 €`, fuoriuscita immediata in corso d’anno oltre `100.000 €`) è un **regime di franchigia IVA**, giuridicamente distinto dalle esenzioni IVA vere e proprie (art. 10 [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED)). Non consente rivalsa né detrazione IVA; nelle fatture elettroniche adotta il regime fiscale `RF19` e il codice Natura **`N2.2`** (*Non soggette – altri casi*), non `N4`. In **Regime Ordinario**, sui servizi digitali B2C resi in Italia si applica invece l’aliquota IVA ordinaria del **`22%`** (art. 16 [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED)).
   - **Soglia lavoro dipendente a `35.000 €` confermata per il 2026:** ai sensi dell’art. 1, comma 57, lett. *d-ter)*, [Legge 190/2014](https://www.normattiva.it/eli/id/2014/12/29//14G00203/CONSOLIDATED), è escluso dal Forfettario chi nell’anno precedente ha percepito redditi da lavoro dipendente o assimilati eccedenti la soglia di legge (ordinariamente `30.000 €`). Tale soglia è stata innalzata a **`35.000 €` lordi** dalla [Legge 30 dicembre 2024, n. 207](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.dataPubblicazioneGazzetta=2024-12-31&atto.codiceRedazionale=24G00229) (Legge di Bilancio 2025) e **prorogata anche per il 2026** dalla [Legge 30 dicembre 2025, n. 199](https://www.normattiva.it/eli/id/2025/12/30//25G00212/CONSOLIDATED) (Legge di Bilancio 2026), salvo cessazione del rapporto di lavoro nell’anno precedente.
   - **Fattura elettronica ed esonero scontrino per e-commerce diretto B2C:** dal 1° gennaio 2024 l’obbligo di fatturazione elettronica tramite Sistema di Interscambio (SdI) riguarda tutti i forfettari (art. 18 D.L. 36/2022, conv. L. 79/2022). Tuttavia, trattandosi di **servizi elettronici B2C (commercio elettronico diretto)** resi a privati consumatori, il D.M. 27 ottobre 2015 — coordinato con gli artt. 22 e 24 [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED) e con il [D.P.R. 21 dicembre 1996, n. 696](https://www.normattiva.it/eli/id/1997/02/06//097G0038/CONSOLIDATED) — prevede l’**esonero dalla certificazione dei corrispettivi** (niente Registratore Telematico né documento commerciale) e dall’emissione di fattura, *salvo espressa richiesta del cliente* non oltre il momento dell’operazione, fermo restando l’obbligo di annotazione nel registro dei corrispettivi.

3. **Classificazione ATECO 2025 & inquadramento servizi digitali:**
   - Dal **1° aprile 2025** è pienamente operativa la nuova classificazione **ATECO 2025** (ISTAT; Risoluzione Agenzia delle Entrate n. 24/E dell’8 aprile 2025): il vecchio codice generico per il commercio elettronico `47.91.10` è superato per le vendite dirette online.
   - Poiché ColoraRicordi non vende beni materiali con spedizione ma eroga **servizi digitali / software via web (e-commerce diretto)**, il codice corretto va scelto nella **Sezione J** (es. divisione `58.2` edizione software oppure `62`/`63` servizi informatici/portali web), verificando con il commercialista l’eventuale obbligo di iscrizione in Camera di Commercio e il raccordo transitorio del coefficiente di redditività previsto dalla [Legge 190/2014](https://www.normattiva.it/eli/id/2014/12/29//14G00203/CONSOLIDATED) (tipicamente `67%` per servizi informatici/altre attività rispetto al `40%` del commercio).

4. **Posizione INPS per lavoratore dipendente full-time (distinzione critica tra gestioni):**
   - **Gestione Commercianti / Artigiani (impresa iscritta in CCIAA):** in virtù del principio di prevalenza di cui all’art. 1, comma 208, [Legge 23 dicembre 1996, n. 662](https://www.normattiva.it/eli/id/1996/12/28//096G0686/CONSOLIDATED) e della prassi INPS, chi svolge contemporaneamente un lavoro dipendente **a tempo pieno (full-time)** prevalente può richiedere in sede di iscrizione (pratica ComUnica) la **non iscrivibilità / esonero totale** dai contributi fissi sul minimale (con contratto part-time l’esonero non è automatico). In assenza di esonero totale, vanno verificate le riduzioni disponibili (es. riduzione `-35%` per forfettari ex [L. 190/2014](https://www.normattiva.it/eli/id/2014/12/29//14G00203/CONSOLIDATED) commi 76–84; la riduzione `-50%` per 36 mesi ex art. 1, comma 186, [L. 207/2024](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.dataPubblicazioneGazzetta=2024-12-31&atto.codiceRedazionale=24G00229) e Circolare INPS n. 83/2025 riguardava invece le prime iscrizioni nel 2025).
   - **Gestione Separata INPS (professionista senza cassa):** ai sensi dell’art. 2, comma 26, [Legge 8 agosto 1995, n. 335](https://www.normattiva.it/eli/id/1995/08/16//095G0382/CONSOLIDATED) **non prevede contributi fissi minimi**, ma **non prevede alcun esonero totale** per il dipendente full-time: il contributo si versa in percentuale sul reddito imponibile effettivo con l’aliquota ridotta riservata a chi ha già altra previdenza obbligatoria (**`24%`** nel 2026 anziché il `26,07%` ordinario).
   - **Compatibilità con il lavoro dipendente:** verificare assenza di conflitto d’interesse o divieti di concorrenza/esclusiva nel contratto privato (art. 2105 c.c.) o il regime di incompatibilità/autorizzazione preventiva nel pubblico impiego (art. 53 D.Lgs. 165/2001).

5. **Stripe Tax (`0,5%`), Reverse Charge `TD17` sui fornitori esteri & vendite intra-UE:**
   - **Stripe Tax:** in Regime Forfettario (franchigia IVA) **non va attivato**: la fee aggiuntiva dello `0,5%` per transazione no-code viene applicata dove risultano registrazioni fiscali attive per calcolare e riscuotere l’IVA.
   - **Commissioni Stripe (`Stripe Payments Europe Ltd`, Irlanda) in Forfettario (`TD17` natura `N4`, `0 €` IVA):** le commissioni di pagamento/incasso rientrano tra i servizi finanziari esenti ex art. 10, comma 1, n. 1, [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED). Non generano IVA da versare via F24, ma richiedono comunque l’invio allo SdI dell’integrazione elettronica **`TD17`** con aliquota `0%` e natura **`N4`** entro il 15° giorno del mese successivo (eventuali servizi non finanziari/software fatturati separatamente da Stripe seguirebbero invece il reverse charge ordinario).
   - **Fornitori esteri AI/Cloud/Email (Google Gemini API, OpenAI, Resend) in Forfettario (`TD17` + `22%` indetraibile):** per gli acquisti di servizi digitali/cloud da soggetti UE o extra-UE si applica l’inversione contabile (art. 17, comma 2, [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED)) con iscrizione in archivio **VIES**, invio **`TD17`** allo SdI e versamento dell’**IVA `22%` indetraibile** tramite F24 (incidenza effettiva di `+22%` sul solo costo API/cloud estero, pari a circa `+0,01 €/pagina`).
   - **Eventuali acquirenti B2C in altri Stati UE:** fino alla soglia di **`10.000 €`/anno** complessivi di vendite B2C intra-UE di servizi elettronici (art. 7-octies [D.P.R. 633/1972](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED), recepito dal [D.Lgs. 25 maggio 2021, n. 83](https://www.normattiva.it/eli/id/2021/06/15//21G00094/CONSOLIDATED)), la territorialità resta in Italia (quindi in franchigia per il forfettario). Superata tale soglia occorre aderire al regime **OSS** oppure al nuovo **regime transfrontaliero di franchigia IVA PMI** ([Direttiva (UE) 2020/285](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32020L0285), recepita dal [D.Lgs. 13 novembre 2024, n. 180](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.dataPubblicazioneGazzetta=2024-11-30&atto.codiceRedazionale=24G00196), tetto unionale `100.000 €`, identificativo con suffisso `EX` e comunicazioni trimestrali).

6. **Diritto di recesso sui contenuti digitali B2C:**
   - Per escludere il diritto di recesso di 14 giorni una volta avviata l’esecuzione digitale (es. al consumo del primo credito), l’art. 59, comma 1, lett. *o)*, D.Lgs. 206/2005 (Codice del Consumo, aggiornato dal D.Lgs. 26/2023) richiede sia il **previo consenso espresso** del consumatore all’avvio immediato della prestazione sia l’**accettazione espressa** della conseguente perdita del recesso, raccolti al checkout senza interfacce ingannevoli (mantenendo il rimborso amichevole entro 14 giorni se `0` crediti usati).

---

### 2.2 Tabella di confronto rapido per `coloraricordi.it`

| Aspetto | Regime Forfettario *(se idoneo)* | Regime Ordinario |
| :--- | :--- | :--- |
| **Accesso con lavoro dipendente (2026)** | Reddito dipendente anno prec. `<= 35.000 €` (o cessato) | Nessun limite di reddito da lavoro dipendente |
| **IVA su prezzi `1,90 € / 2,90 € / 4,90 €`** | Nessuna IVA in rivalsa (**franchigia** `RF19` / `N2.2`) | **IVA `22%` inclusa** nel prezzo finale B2C |
| **Margine lordo pacchetti *(dopo AI e Stripe, ante imposte/INPS)*** | **`78–84%`** *(~`0,01 €/pag` extra IVA su AI estera)* | **`60–66%`** *(IVA su costi AI/cloud detraibile)* |
| **Stripe Tax (`0,5%`)** | **Disattivato** (risparmio `0,5%`/ordine) | Opzionale (inutile se vendi solo in Italia a `22%` fisso) |
| **Corrispettivi / Scontrini B2C** | Esonero RT e fattura salvo richiesta; annotazione registro corrispettivi | Esonero RT e fattura salvo richiesta; annotazione + liquidazione IVA |
| **Commissioni Stripe (`Stripe Payments Europe Ltd`)** | `TD17` mensile allo SdI con `0%` / **`N4`** (**`0 €`** F24) | `TD17` mensile allo SdI con `0%` / **`N4`** (**`0 €`** F24) |
| **Fornitori AI / Cloud esteri (`Gemini`, `OpenAI`, `Resend`)** | VIES + `TD17` + **versamento IVA `22%` indetraibile** | VIES + `TD17` con **doppia annotazione** (IVA neutra se 100% detraibile) |
| **Contributi INPS *(se dipendente full-time)*** | Esonero fissi solo in Gestione Commercianti; `24%` sul reddito in Gestione Separata | Esonero fissi solo in Gestione Commercianti; `24%` sul reddito in Gestione Separata |

---

### 2.3 Fonti normative e di prassi verificate

**Legislazione Italia (`IT/Normattiva` e `IT/GazzettaUfficiale`):**
- [D.P.R. 26 ottobre 1972, n. 633 — Istituzione e disciplina dell’IVA](https://www.normattiva.it/eli/id/1972/11/11//072U0633/CONSOLIDATED)
- [Legge 8 agosto 1995, n. 335 — Riforma sistema pensionistico / Gestione Separata](https://www.normattiva.it/eli/id/1995/08/16//095G0382/CONSOLIDATED)
- [Legge 23 dicembre 1996, n. 662 — Art. 1 c. 208 prevalenza INPS Commercianti](https://www.normattiva.it/eli/id/1996/12/28//096G0686/CONSOLIDATED)
- [D.P.R. 21 dicembre 1996, n. 696 — Semplificazione certificazione corrispettivi](https://www.normattiva.it/eli/id/1997/02/06//097G0038/CONSOLIDATED)
- [D.Lgs. 9 aprile 2003, n. 70 — Commercio elettronico, art. 7](https://www.normattiva.it/eli/id/2003/04/14//003G0090/CONSOLIDATED)
- [Legge 23 dicembre 2014, n. 190 — Regime Forfettario, art. 1 commi 54–89](https://www.normattiva.it/eli/id/2014/12/29//14G00203/CONSOLIDATED)
- [D.Lgs. 25 maggio 2021, n. 83 — E-commerce e soglia UE 10.000 €](https://www.normattiva.it/eli/id/2021/06/15//21G00094/CONSOLIDATED)
- [D.Lgs. 13 novembre 2024, n. 180 — Regime transfrontaliero franchigia IVA PMI](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.dataPubblicazioneGazzetta=2024-11-30&atto.codiceRedazionale=24G00196)
- [Legge 30 dicembre 2024, n. 207 — Legge di Bilancio 2025](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.dataPubblicazioneGazzetta=2024-12-31&atto.codiceRedazionale=24G00229)
- [Legge 30 dicembre 2025, n. 199 — Legge di Bilancio 2026](https://www.normattiva.it/eli/id/2025/12/30//25G00212/CONSOLIDATED)

**Legislazione UE (`EU/EUR-Lex`):**
- [Direttiva (UE) 2020/285 — Regime speciale IVA piccole imprese](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32020L0285)

**Ulteriori riferimenti normativi e di prassi amministrativa (verificati da fonti istituzionali, citati a testo senza URL diretto LDH):**
- D.M. 27 ottobre 2015 (esonero certificazione corrispettivi servizi elettronici B2C), D.L. 36/2022 art. 18 (obbligo fattura elettronica forfettari dal 1° gennaio 2024), D.Lgs. 206/2005 art. 59 lett. *o)* e D.Lgs. 26/2023 (esclusione recesso contenuti digitali), D.Lgs. 471/1997 art. 11 (sanzione omessa P.IVA in home page), Risoluzione Agenzia delle Entrate n. 24/E/2025 (ATECO 2025), Risoluzione Agenzia delle Entrate n. 60/E/2006 (esposizione P.IVA su sito web), Circolare INPS n. 83/2025 (riduzione contributiva 2025), art. 2105 c.c. e art. 53 D.Lgs. 165/2001 (compatibilità lavoro dipendente).
