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
      'Usiamo esclusivamente un cookie tecnico (cs_invite) necessario per mantenere l’accesso su invito e Cloudflare Turnstile contro gli abusi automatici. Nessun cookie di profilazione o pubblicità; eventuali feedback inviati sono anonimi.',
    ],
  },
  condizioni: {
    path: '/condizioni',
    label: 'Condizioni',
    title: 'Condizioni di Servizio',
    paragraphs: [
      'ColoraRicordi è attualmente in beta privata gratuita: il servizio è fornito così com’è e può essere modificato o sospeso in qualsiasi momento.',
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
