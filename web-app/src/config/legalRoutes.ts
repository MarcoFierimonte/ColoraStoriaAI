import { ORDER_CONFIG } from './orderConfig.ts';

export type LegalRouteSlug = 'contatti' | 'privacy' | 'condizioni';

export const LEGAL_ROUTES: Record<
  LegalRouteSlug,
  { path: `/${LegalRouteSlug}`; label: string; title: string; paragraphs: string[] }
> = {
  contatti: {
    path: '/contatti',
    label: 'Contatti',
    title: 'Contatti',
    paragraphs: [
      `Per domande, supporto o per richiedere un accesso alla beta privata puoi scrivere a ${ORDER_CONFIG.supportEmail}.`,
      'Titolare del trattamento: Marco Fierimonte (Italia).',
    ],
  },
  privacy: {
    path: '/privacy',
    label: 'Privacy',
    title: 'Informativa sulla Privacy',
    paragraphs: [
      `Titolare del trattamento: Marco Fierimonte (Italia) — per qualsiasi richiesta sui dati personali scrivi a ${ORDER_CONFIG.supportEmail}.`,
      'Le foto caricate vengono elaborate temporaneamente in memoria per generare la pagina da colorare tramite Google Gemini API (senza metadati EXIF) e vengono scartate subito dopo, senza essere salvate.',
      'Usiamo esclusivamente cookie tecnici strettamente necessari (cs_invite per l’accesso su invito e cs_trial per la prova gratuita della beta pubblica) e Cloudflare Turnstile contro gli abusi automatici. Per limitare gli abusi sulla prova gratuita trattiamo un hash crittografico non reversibile (HMAC-SHA256) della connessione per al massimo 7 giorni, senza memorizzare indirizzi IP in chiaro. Nessun cookie di profilazione o pubblicità; eventuali feedback inviati sono anonimi.',
      `L’iscrizione alla lista di attesa (waitlist) lasciando la propria email dopo la prova è interamente facoltativa, richiede consenso esplicito e serve esclusivamente per inviare una singola comunicazione quando i pacchetti a pagamento saranno attivati. Puoi chiedere in ogni momento la cancellazione della tua email scrivendo a ${ORDER_CONFIG.supportEmail}.`,
    ],
  },
  condizioni: {
    path: '/condizioni',
    label: 'Condizioni',
    title: 'Condizioni di Servizio',
    paragraphs: [
      'ColoraRicordi è attualmente in beta pubblica di validazione: i pacchetti e i prezzi mostrati nella pagina hanno scopo dimostrativo e informativo e non comportano alcun pagamento o addebito reale. Cliccando sul pulsante di scelta del pacchetto non vengono richiesti dati di carte né effettuati incassi, e il sito regala fino a 1 pagina da colorare gratuita senza obbligo di registrazione né email.',
      'Il servizio è fornito così com’è in questa fase beta e può essere modificato, limitato o sospeso in qualsiasi momento.',
      'L’utente dichiara di avere almeno 18 anni e di disporre dei diritti d’uso e del consenso delle persone ritratte nelle foto caricate, in particolare per eventuali minori.',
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
    default:
      return null;
  }
}
