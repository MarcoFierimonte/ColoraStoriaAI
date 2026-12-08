import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  CalendarClock,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Globe,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  PINTEREST_CREATE_PIN_URL,
  PINTEREST_SEO_BOARDS,
} from '../../../shared/config/index.ts';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiIcon,
  UiToast,
  type UiToastVariant,
} from './ui';

const PROFILE_NAME_SUGGESTION = 'ColoraRicordi · Disegni da colorare';
const PROFILE_BIO_SUGGESTION =
  'Trasforma le tue foto in disegni da colorare A4 in pochi secondi + disegni gratis in PDF per bambini';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface AdminPinterestGuidePanelProps {
  onOpenSocial?: () => void;
}

/**
 * Admin-only operational guide & step-by-step tutorial for Pinterest organic marketing,
 * covering search-engine fundamentals, domain/beta prerequisites, Business setup,
 * publishing workflow, cadence, and privacy rules.
 */
export function AdminPinterestGuidePanel({
  onOpenSocial,
}: AdminPinterestGuidePanelProps) {
  const [toast, setToast] = useState<{
    message: string;
    variant: UiToastVariant;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback(
    (message: string, variant: UiToastVariant = 'success') => {
      setToast({ message, variant });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  const handleCopy = async (label: string, value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      showToast(`${label} copiato negli appunti!`, 'success');
    } else {
      showToast(`Copia manuale richiesta per ${label}.`, 'warning');
    }
  };

  return (
    <section
      aria-label="Guida e Tutorial Pinterest Marketing"
      className="cs-card space-y-6"
    >
      <UiToast
        message={toast?.message ?? null}
        variant={toast?.variant ?? 'success'}
        onDismiss={() => setToast(null)}
      />

      {/* Header + Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[var(--cs-border)]/15 pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <UiBadge tone="mint">
              <UiIcon icon={BookMarked} size="xs" />
              <span>Guida Operativa</span>
            </UiBadge>
            <UiBadge tone="yellow">Pinterest Marketing da Zero</UiBadge>
            <UiBadge tone="white">Costo 0 € · Organico</UiBadge>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-[var(--cs-ink)]">
            Tutorial &amp; Guida Pinterest per ColoraRicordi
          </h3>
          <p className="text-xs sm:text-sm text-[var(--cs-ink-muted)] max-w-3xl">
            Tutto quello che serve per usare Pinterest anche senza averlo mai
            aperto: come ragiona l’algoritmo, cosa sistemare prima di lanciare
            pubblicamente e i passaggi rapidi per pubblicare ogni Pin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSocial ? (
            <UiButton variant="mint" size="compact" onClick={onOpenSocial}>
              <UiIcon icon={Sparkles} size="sm" />
              <span>Vai al Preparatore Pin</span>
            </UiButton>
          ) : null}
          <a
            href={PINTEREST_CREATE_PIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="cs-btn cs-btn-yellow cs-btn-compact"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>Apri Pinterest (Crea Pin)</span>
          </a>
        </div>
      </div>

      {/* Section 1: Concetto base (Motore di ricerca visivo) */}
      <UiCard tone="surface" padding="default" elevation="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UiIcon icon={Search} size="md" />
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              1. Il concetto base: Pinterest è un motore di ricerca visivo (non
              Instagram)
            </h4>
          </div>
          <UiBadge tone="blue">Funziona da 0 follower</UiBadge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs sm:text-sm">
          <UiCard tone="sky" padding="compact" elevation="flat" className="space-y-1">
            <p className="font-bold text-[var(--cs-ink)]">Zero follower richiesti</p>
            <p className="text-[var(--cs-ink-muted)] leading-relaxed">
              Le persone digitano nella barra di ricerca ciò che cercano
              (es. <em>«disegni gatti da colorare A4»</em>). Non devi mostrare
              la faccia né fare balletti.
            </p>
          </UiCard>

          <UiCard tone="sky" padding="compact" elevation="flat" className="space-y-1">
            <p className="font-bold text-[var(--cs-ink)]">Link diretto su ogni Pin</p>
            <p className="text-[var(--cs-ink-muted)] leading-relaxed">
              A differenza di Instagram, ogni singola immagine su Pinterest
              incorpora un link cliccabile diretto verso la tua app (
              <code className="font-mono-num">/#crea</code> o{' '}
              <code className="font-mono-num">/#libri-gratuiti</code>).
            </p>
          </UiCard>

          <UiCard tone="sky" padding="compact" elevation="flat" className="space-y-1">
            <p className="font-bold text-[var(--cs-ink)]">Durata di mesi o anni</p>
            <p className="text-[var(--cs-ink-muted)] leading-relaxed">
              Un post su Instagram sparisce in 24–48 ore; un Pin ben fatto
              cresce piano ma porta visite gratuite e salvataggi per mesi o
              anni.
            </p>
          </UiCard>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
            I 3 segnali SEO letti dall’algoritmo Pinterest
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs sm:text-sm">
            <UiCard tone="surface" padding="compact" elevation="flat" className="space-y-1">
              <p className="font-bold text-[var(--cs-ink)]">
                A. Testo sull’immagine (OCR)
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                Pinterest legge automaticamente le parole stampate dentro al
                Pin. I badge e il titolo grande generati dal nostro{' '}
                <em>Preparatore Pin</em> servono proprio a questo.
              </p>
            </UiCard>

            <UiCard tone="surface" padding="compact" elevation="flat" className="space-y-1">
              <p className="font-bold text-[var(--cs-ink)]">
                B. Titolo e Descrizione SEO naturali
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                Usa frasi naturali con le parole che cercano davvero genitori e
                maestre. <strong>Evita</strong> lunghi muri di{' '}
                <code className="font-mono-num">#hashtag</code> in fondo al testo.
              </p>
            </UiCard>

            <UiCard tone="surface" padding="compact" elevation="flat" className="space-y-1">
              <p className="font-bold text-[var(--cs-ink)]">
                C. Nome Bacheca &amp; Salvataggi
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                La cartella (<em>Board</em>) dà contesto al Pin. Quando un
                genitore clicca <strong>Salva</strong>, l’algoritmo rilancia
                il Pin a utenti con gli stessi interessi.
              </p>
            </UiCard>
          </div>
        </div>
      </UiCard>

      {/* Section 2: Prerequisiti importanti prima del traffico pubblico */}
      <UiCard tone="yellow" padding="default" elevation="sm" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UiIcon icon={Globe} size="md" />
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              2. Cosa controllare prima di portare traffico pubblico (Dominio,
              robots.txt &amp; Beta)
            </h4>
          </div>
          <UiBadge tone="white">Importante pre-lancio</UiBadge>
        </div>

        <div className="space-y-3 text-xs sm:text-sm text-[var(--cs-ink)] leading-relaxed">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">
                1. Dominio proprio (coloraricordi.it) al posto dell’URL{' '}
                <code className="font-mono-num">*.run.app</code>
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                Un indirizzo tecnico come{' '}
                <code className="font-mono-num">...-ew.a.run.app</code> riduce
                la fiducia dei genitori, stona con la firma{' '}
                <code className="font-mono-num">coloraricordi.it</code> stampata
                sul Pin, impedisce la rivendicazione ufficiale del sito e resta
                bloccato nei Pin salvati da altri utenti anche dopo un cambio
                dominio. Un dominio <code className="font-mono-num">.it</code>{' '}
                costa <strong>~6–15 €/anno</strong> e su Cloud Run (
                <code className="font-mono-num">europe-west1</code>) il{' '}
                <em>Domain Mapping</em> è gratuito. Se vuoi solo fare pratica
                oggi a <strong>0 €</strong>, crea l’account e carica i Pin di
                prova in una <strong>bacheca segreta</strong> visibile solo a
                te.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">
                2. Sblocco di <code className="font-mono-num">robots.txt</code>{' '}
                al lancio pubblico
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                Finché siamo in beta privata,{' '}
                <code className="font-mono-num">web-app/public/robots.txt</code>{' '}
                imposta <code className="font-mono-num">Disallow: /</code>,
                bloccando sia Google sia <strong>Pinterestbot</strong>. Prima di
                pubblicare i Pin definitivi, andrà aperto con{' '}
                <code className="font-mono-num">Allow: /</code> (mantenendo
                esclusi solo <code className="font-mono-num">/admin</code> e{' '}
                <code className="font-mono-num">/api</code>) e configurata la
                variabile <code className="font-mono-num">APP_BASE_URL</code>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">
                3. Coerenza con lo stato Beta su invito (
                <code className="font-mono-num">inviteRequired</code>)
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                Finché <code className="font-mono-num">/#crea</code> richiede
                un codice invito, chi clicca un Pin <em>Prima → Dopo</em>{' '}
                aspettandosi <em>«prova subito gratis»</em> troverà il blocco
                invito. In questa fase i Pin{' '}
                <strong>Disegno Gratuito</strong> verso{' '}
                <code className="font-mono-num">/#libri-gratuiti</code> (già
                aperto a tutti senza invito) convertono senza attrito; per i Pin{' '}
                <em>Prima → Dopo</em> conviene modificare la descrizione
                scrivendo onestamente{' '}
                <em>«Richiedi l’accesso gratuito alla beta»</em>.
              </p>
            </div>
          </div>
        </div>
      </UiCard>

      {/* Section 3: Setup iniziale una tantum (~15 minuti) */}
      <UiCard tone="surface" padding="default" elevation="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UiIcon icon={Compass} size="md" />
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              3. Setup iniziale una tantum (~15 minuti, meglio da PC)
            </h4>
          </div>
          <UiBadge tone="mint">Solo alla prima configurazione</UiBadge>
        </div>

        <ol className="space-y-3 text-xs sm:text-sm text-[var(--cs-ink)]">
          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3 space-y-1">
            <p className="font-bold">
              Step 1 · Crea (o converti) un account Pinterest Business gratuito
            </p>
            <p className="text-[var(--cs-ink-muted)]">
              L’account Business è sempre gratuito e sblocca le{' '}
              <strong>Analytics</strong> (Salvataggi e Clic in uscita) oltre
              allo scheduler nativo gratuito fino a 30 giorni avanti.
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3 space-y-2">
            <p className="font-bold">Step 2 · Compila nome profilo, logo e bio SEO</p>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cs-border)] bg-white px-2.5 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase text-[var(--cs-ink-muted)]">
                    Nome profilo
                  </p>
                  <p className="font-bold truncate">{PROFILE_NAME_SUGGESTION}</p>
                </div>
                <UiButton
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void handleCopy('Nome profilo', PROFILE_NAME_SUGGESTION)
                  }
                  className="shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copia</span>
                </UiButton>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cs-border)] bg-white px-2.5 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase text-[var(--cs-ink-muted)]">
                    Bio consigliata
                  </p>
                  <p className="text-xs font-medium">{PROFILE_BIO_SUGGESTION}</p>
                </div>
                <UiButton
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void handleCopy('Bio profilo', PROFILE_BIO_SUGGESTION)
                  }
                  className="shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copia</span>
                </UiButton>
              </div>
            </div>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3 space-y-1">
            <p className="font-bold">
              Step 3 · Rivendica il sito web appena attivo il dominio
            </p>
            <p className="text-[var(--cs-ink-muted)]">
              Su Pinterest vai in{' '}
              <em>Impostazioni → Account rivendicati → Siti web</em> e verifica{' '}
              <code className="font-mono-num">coloraricordi.it</code> con il tag
              HTML o il record DNS (mostra il nome ColoraRicordi su tutti i Pin e
              sblocca le statistiche di dominio).
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3 space-y-2">
            <div>
              <p className="font-bold">
                Step 4 · Crea le 4 Bacheche SEO iniziali (allineate all’app)
              </p>
              <p className="text-[var(--cs-ink-muted)]">
                Più bacheche stagionali da pubblicare in anticipo (Natale,
                Carnevale, Pasqua, Estate):
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PINTEREST_SEO_BOARDS.map((board) => (
                <div
                  key={board}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cs-border)] bg-white px-2.5 py-1.5"
                >
                  <span className="text-xs font-bold text-[var(--cs-ink)]">
                    {board}
                  </span>
                  <UiButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopy('Nome bacheca', board)}
                    className="shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copia</span>
                  </UiButton>
                </div>
              ))}
            </div>
          </li>
        </ol>
      </UiCard>

      {/* Section 4: Tutorial passo passo per pubblicare un Pin */}
      <UiCard tone="surface" padding="default" elevation="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UiIcon icon={CheckCircle2} size="md" />
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              4. Tutorial passo passo: come pubblicare un Pin (~1 minuto)
            </h4>
          </div>
          {onOpenSocial ? (
            <UiButton variant="secondary" size="sm" onClick={onOpenSocial}>
              <span>Apri Social Pinterest</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </UiButton>
          ) : null}
        </div>

        <ol className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs sm:text-sm">
          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
            <span className="font-bold">1. Prepara o apri il Pin in </span>
            <code className="font-mono-num font-bold">/admin?tab=social</code>
            <p className="mt-1 text-[var(--cs-ink-muted)]">
              Scegli la formula (<em>Prima → Dopo</em> o{' '}
              <em>Disegno Gratuito</em>), seleziona l’immagine e spunta la
              conferma privacy per generare Pin <code className="font-mono-num">1000×1500</code>{' '}
              e bozze SEO.
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
            <span className="font-bold">2. Scarica l’immagine del Pin</span>
            <p className="mt-1 text-[var(--cs-ink-muted)]">
              Clicca <strong>Scarica Pin (1000×1500)</strong> (o usa{' '}
              <em>Ricomponi grafica</em> se stai aggiornando un vecchio Pin al
              nuovo foglio verticale A4).
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
            <span className="font-bold">3. Apri il composer ufficiale Pinterest</span>
            <p className="mt-1 text-[var(--cs-ink-muted)]">
              Clicca <strong>Apri Pinterest (Crea Pin)</strong> dal pannello e
              carica il file <code className="font-mono-num">.jpg</code> appena
              scaricato.
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
            <span className="font-bold">4. Incolla i 3 campi in 1 clic</span>
            <p className="mt-1 text-[var(--cs-ink-muted)]">
              Usa i pulsanti <strong>Copia</strong> di{' '}
              <em>Titolo SEO</em>, <em>Descrizione SEO</em> e{' '}
              <em>Link di destinazione</em> senza aggiungere elenchi di{' '}
              <code className="font-mono-num">#hashtag</code>.
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
            <span className="font-bold">5. Scegli Bacheca + Argomenti correlati</span>
            <p className="mt-1 text-[var(--cs-ink-muted)]">
              Seleziona la Bacheca suggerita e aggiungi{' '}
              <strong>2–4 argomenti correlati</strong> dal menu a tendina di
              Pinterest (es. <em>Disegni da colorare</em>, <em>Gatti</em>,{' '}
              <em>Attività per bambini</em>).
            </p>
          </li>

          <li className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
            <span className="font-bold">
              6. Pubblica o programma + aggiorna lo storico
            </span>
            <p className="mt-1 text-[var(--cs-ink-muted)]">
              Clicca <strong>Pubblica</strong> (o programma in una data
              successiva), poi torna in <code className="font-mono-num">/admin?tab=social</code>{' '}
              e clicca <strong>Segna come pubblicato</strong> per non ripetere
              lo stesso soggetto.
            </p>
          </li>
        </ol>
      </UiCard>

      {/* Section 5: 4 Regole d'oro & Privacy ferrea */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <UiCard tone="surface" padding="default" elevation="sm" className="space-y-3">
          <div className="flex items-center gap-2">
            <UiIcon icon={CalendarClock} size="md" />
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              5. Ritmo, alternanza &amp; numeri giusti
            </h4>
          </div>

          <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--cs-ink-muted)]">
            <li className="flex items-start gap-2">
              <TrendingUp className="h-4 w-4 mt-0.5 shrink-0 text-[var(--cs-ink)]" aria-hidden="true" />
              <span>
                <strong className="text-[var(--cs-ink)]">2–3 Pin a settimana:</strong>{' '}
                costanza batte quantità. Puoi prepararli e programmarli tutti la
                domenica in ~15 minuti nello scheduler gratis di Pinterest (fino
                a 30 giorni avanti).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <TrendingUp className="h-4 w-4 mt-0.5 shrink-0 text-[var(--cs-ink)]" aria-hidden="true" />
              <span>
                <strong className="text-[var(--cs-ink)]">Alternanza 50% / 50%:</strong>{' '}
                metà <em>Disegno Gratuito</em> (<code className="font-mono-num">/#libri-gratuiti</code>, calamita senza barriere) e metà <em>Prima → Dopo</em> (<code className="font-mono-num">/#crea</code>).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <TrendingUp className="h-4 w-4 mt-0.5 shrink-0 text-[var(--cs-ink)]" aria-hidden="true" />
              <span>
                <strong className="text-[var(--cs-ink)]">Stagionalità 30–45 giorni prima:</strong>{' '}
                Natale a inizio novembre, Carnevale a gennaio, Pasqua a
                febbraio/marzo.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <TrendingUp className="h-4 w-4 mt-0.5 shrink-0 text-[var(--cs-ink)]" aria-hidden="true" />
              <span>
                <strong className="text-[var(--cs-ink)]">Orizzonte 3–6 settimane:</strong>{' '}
                all’inizio poche visualizzazioni sono normali; controlla nelle
                Analytics soprattutto <strong>Salvataggi</strong> e{' '}
                <strong>Clic in uscita</strong> verso il sito.
              </span>
            </li>
          </ul>
        </UiCard>

        <UiCard tone="pink" padding="default" elevation="sm" className="space-y-3">
          <div className="flex items-center gap-2">
            <UiIcon icon={ShieldAlert} size="md" />
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              Regola ferrea sulla privacy (non negoziabile)
            </h4>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm font-medium text-[var(--cs-ink)]">
            <li>
              • <strong>MAI</strong> usare foto caricate dagli utenti dell’app
              (restano esclusivamente in RAM e spariscono subito).
            </li>
            <li>
              • <strong>MAI</strong> mostrare volti di minori reali sui canali
              social pubblici.
            </li>
            <li>
              • Usa <strong>solo</strong> foto tue o con licenza libera
              verificata (<code className="font-mono-num">CC0 / CC BY</code>) di
              animali, giocattoli, veicoli e paesaggi, oppure disegni B/N dei
              Libri Gratuiti.
            </li>
          </ul>
        </UiCard>
      </div>
    </section>
  );
}
