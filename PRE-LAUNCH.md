# ColoraRicordi — Checklist Pre-Lancio (`coloraricordi.it`)

> **Istruzioni per l’uso:**  
> - Man mano che completi uno step, spunta la casella e **barra il testo** in questo modo: `- [x] ~~Testo dello step completato~~`.  
> - Quando tutti gli step di questa checklist saranno completati (o quando non serviranno più), **questo file (`PRE-LAUNCH.md`) può essere cancellato** dal repository.

---

## 1. Priorità Alta — Prima di iniziare a promuovere su Pinterest (Fake Door)

- [x] ~~**Attivare Cloudflare Turnstile in produzione (anti-bot gratuito):** creare il widget gratuito su Cloudflare per `coloraricordi.it`, salvare `turnstile_site_key` e `turnstile_secret_key` in `infra/terraform.tfvars`, abilitare `BOT_PROTECTION_REQUIRED=true` + segreto su Cloud Run e ricompilare l’immagine Docker con `--build-arg VITE_TURNSTILE_SITE_KEY=<SITE_KEY>`, così eventuali bot automatici non consumano il tetto giornaliero `MAX_DAILY_GENERATIONS=50` a danno dei visitatori reali.~~ *(Completato il 2026-12-12)*
- [ ] **Revisionare gli Esempi Landing live (`#esempi` su `coloraricordi.it`):** verificare in `/admin?tab=free-books` gli attuali `4` esempi pubblicati (`cat1`, `bing`, `Esempio`, `coniglio`, tutti solo `Creativa`), rimuovere/sostituire eventuali personaggi coperti da copyright (es. `bing`) e aggiungere `1–2` esempi con risultato `Fedele` (che è la modalità predefinita in `#crea`).
- [ ] **Arricchire i Libri Gratuiti (`#libri-gratuiti`):** oltre all’unico libro attuale (`Disegni gratis`, `4` pagine), creare in `/admin?tab=free-books` altre `2–4` raccolte tematiche gratuite (es. *Animali*, *Dinosauri*, *Unicorni/Principesse* o tema stagionale) per alimentare i Pin «Disegno Gratuito».
- [ ] **Configurare Pinterest Business e rivendicare `coloraricordi.it` (~20–30 min):**
  - Creare o convertire l’account gratuito **Pinterest Business** (nome e bio SEO pronti in `/admin?tab=pinterest-guide`).
  - Rivendicare il dominio `coloraricordi.it` (record DNS `TXT` su Aruba oppure meta tag HTML `p:domain_verify` in `web-app/index.html`) per sbloccare Pinterest Analytics e attribuzione sui Pin.
  - Creare `4–5` bacheche SEO e preparare/programmare in `/admin?tab=social` i primi `6–9` Pin (ritmo ~`3` a settimana, `50%` *Prima → Dopo* e `50%` *Disegno Gratuito*, usando solo foto proprie o `CC0`/`CC BY` senza volti di minori, senza foto utenti e senza personaggi protetti da copyright).
- [ ] **Google Search Console:** inviare la sitemap `https://coloraricordi.it/sitemap.xml` (`web-app/public/robots.txt` è già aperto con `Allow: /`) e richiedere l’indicizzazione della home.
- [x] ~~**Test end-to-end live in incognito (mobile + desktop):** provare il flusso completo (`upload → stile → consenso 18+ → clic Paga → modale beta → generazione 1 pagina gratis → scarica/condividi PDF → feedback anonimo → blocco al tentativo successivo`), poi eliminare i record di prova da `/admin?tab=fake-door` e `/admin?tab=feedback` per partire con statistiche pulite.~~ *(Completato il 2026-12-12; metriche Fake Door azzerate e feedback di test eliminato)*

---

## 2. Miglioramenti rapidi consigliati *(non bloccanti, utili per Pinterest)*

- [x] ~~**Parametri UTM nei link dei Pin Pinterest:** aggiungere `?utm_source=pinterest&utm_medium=social` ai link di destinazione nei primi Pin (manualmente in fase di pubblicazione oppure automatizzandolo in `backend/src/modules/social-posts/implementations/defaultSocialPostsService.ts`), così `/admin?tab=fake-door` attribuisce con precisione le visite provenienti dall’app mobile Pinterest (che spesso rimuove l’header `Referer`).~~ *(Completato il 2026-12-12)*
- [x] ~~**Allineare testi secondari rimasti alla beta privata:** aggiornare la frase di `/contatti` in `web-app/src/config/legalRoutes.ts` (che cita ancora *«richiedere un accesso alla beta privata»*) e i prerequisiti superati in `web-app/src/components/AdminPinterestGuidePanel.tsx` (che citano ancora `robots.txt` su `Disallow: /` e dominio `*.run.app`).~~ *(Completato il 2026-12-12)*
- [x] ~~**Firma discreta sul bordo inferiore dei PDF A4:** implementare in `backend/src/modules/print-pdf/implementations/sharpPdfLibGenerator.ts` la dicitura discreta `Creato con ColoraRicordi · coloraricordi.it` (prevista in [`docs/MARKETING.md`](docs/MARKETING.md)) per favorire il passaparola offline sui fogli stampati.~~ *(Completato il 2026-12-12)*

---

## 3. Solo DOPO la validazione Fake Door — Lancio a pagamento (Fase 2)

- [ ] **Analisi validazione domanda (`2–4` settimane di traffico Pinterest):** verificare in `/admin?tab=fake-door` e `/admin?tab=feedback` il tasso di clic su `Paga`, la distribuzione tra i pacchetti (`1,90 €` / `2,90 €` / `4,90 €`) e il voto medio sulla qualità dei disegni.
- [ ] **Adempimenti fiscali e legali ([`docs/LEGAL.md`](docs/LEGAL.md)):** controllare CU anno precedente (`<= 35.000 €` per Forfettario) ed eventuali vincoli del contratto di lavoro dipendente; confrontarsi con il commercialista per apertura Partita IVA, codice ATECO 2025, posizione INPS e gestione VIES/`TD17`; esporre la P.IVA in home/footer, ripristinare `/recesso` e aggiungere la casella di consenso espresso alla perdita del recesso al checkout.
- [ ] **Integrazione Stripe Checkout Italia ([`docs/PAYMENTS.md`](docs/PAYMENTS.md)):** implementare checkout reale sui `3` pacchetti prepagati, webhook firmato idempotente, portafoglio crediti su Firestore, email transazionali di recupero crediti (Resend/Brevo) ed eventuale anteprima gratuita con watermark.
