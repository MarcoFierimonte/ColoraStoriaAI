import { ORDER_CONFIG } from './orderConfig.ts';

export type LegalRouteSlug = 'contatti' | 'privacy' | 'condizioni' | 'recesso';

export const LEGAL_ROUTES: Record<
  LegalRouteSlug,
  { path: `/${LegalRouteSlug}`; label: string; title: string; paragraphs: string[] }
> = {
  contatti: {
    path: '/contatti',
    label: 'Contatti',
    title: 'Contatti',
    paragraphs: [
      `Per richiedere un codice invito alla beta privata, segnalare problemi tecnici o inviare feedback puoi scriverci all’indirizzo ${ORDER_CONFIG.supportEmail}.`,
      'Rispondiamo dal lunedì al venerdì, dalle 9:00 alle 18:00.',
      `Titolare del trattamento (Beta privata): Marco Fierimonte (Italia) — email di contatto: ${ORDER_CONFIG.supportEmail}. I dettagli completi sono disponibili nell’Informativa sulla Privacy.`,
    ],
  },
  privacy: {
    path: '/privacy',
    label: 'Privacy',
    title: 'Informativa sulla Privacy',
    paragraphs: [
      `Titolare del trattamento: Marco Fierimonte (Italia) — per qualsiasi richiesta relativa ai dati personali puoi scrivere a ${ORDER_CONFIG.supportEmail}.`,
      'Le fotografie caricate durante la beta privata vengono elaborate esclusivamente nella memoria RAM del server: i metadati EXIF e GPS vengono rimossi e l’immagine viene ridimensionata in memoria, poi trasmessa in memoria alla Google Gemini API al solo scopo di generare la pagina da colorare richiesta e infine scartata immediatamente senza alcun salvataggio o archiviazione su disco o database.',
      'Per mantenere attiva la sessione di accesso su invito utilizziamo esclusivamente il cookie tecnico HttpOnly cs_invite (con attributo SameSite=Lax e Secure in produzione), strettamente necessario alla verifica del codice invito. Non utilizziamo cookie di profilazione, tracciamento o pubblicità.',
      'I font tipografici sono ospitati direttamente sul nostro server: nessuna richiesta verso Google Fonts o reti pubblicitarie di terze parti viene effettuata durante la navigazione. Quando attivo, il controllo anti-bot Cloudflare Turnstile protegge il servizio da richieste automatizzate.',
      'Su Cloud Firestore vengono conservati esclusivamente i metadati tecnici degli inviti beta (codice, etichetta e conteggio delle generazioni), i contatori aggregati del limite giornaliero, i feedback volontari e completamente anonimi inviati dagli utenti (privi di identificativi personali o immagini) e la telemetria tecnica amministrativa, senza alcuna immagine degli utenti.',
    ],
  },
  condizioni: {
    path: '/condizioni',
    label: 'Condizioni',
    title: 'Condizioni di Servizio',
    paragraphs: [
      'Durante la fase di beta privata chiusa, il servizio è offerto gratuitamente (previo codice invito valido nei limiti delle generazioni assegnate, oltre ai libri da colorare gratuiti già disponibili nella sezione dedicata) per trasformare singole fotografie in pagine A4 pronte per la stampa.',
      'L’utente dichiara di avere almeno 18 anni e di possedere i diritti d’uso delle immagini caricate nonché il consenso delle persone ritratte, in particolare dei minori eventualmente presenti.',
      `Ogni generazione accetta una singola fotografia nei formati ${ORDER_CONFIG.acceptedExtensionsLabel}, con peso massimo ${ORDER_CONFIG.maxFileSizeMb} MB e risoluzione minima ${ORDER_CONFIG.minWidthPx}×${ORDER_CONFIG.minHeightPx} px.`,
      'Trattandosi di una beta privata sperimentale gratuita, il servizio è fornito così com’è e può essere aggiornato, limitato o sospeso in qualsiasi momento.',
    ],
  },
  recesso: {
    path: '/recesso',
    label: 'Informazioni sul recesso',
    title: 'Informazioni sul diritto di recesso',
    paragraphs: [
      'Durante l’attuale fase di beta privata chiusa l’accesso e l’utilizzo del servizio sono interamente gratuiti e non prevedono acquisti, pagamenti o contratti a titolo oneroso.',
      'In assenza di pagamenti o corrispettivi economici non si applica la disciplina sul diritto di recesso per gli acquisti a distanza. Eventuali futuri piani a pagamento saranno accompagnati da condizioni contrattuali e informative aggiornate prima dell’attivazione.',
    ],
  },
};

export function parseLegalSlugFromPathname(
  pathname: string
): LegalRouteSlug | null {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  switch (normalized) {
    case '/contatti':
      return 'contatti';
    case '/privacy':
      return 'privacy';
    case '/condizioni':
      return 'condizioni';
    case '/recesso':
      return 'recesso';
    default:
      return null;
  }
}
