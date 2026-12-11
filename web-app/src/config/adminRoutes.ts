export type AdminServiceTab =
  | 'prompt-lab'
  | 'free-books'
  | 'social'
  | 'pinterest-guide'
  | 'invites'
  | 'fake-door'
  | 'feedback'
  | 'telemetry';

export const ADMIN_BASE_PATH = '/admin';

export const ADMIN_TABS: Array<{
  id: AdminServiceTab;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'prompt-lab',
    label: 'Laboratorio Prompt & Batch API',
    shortLabel: 'Prompt & Batch',
    description:
      'Testa i prompt su più immagini con API Standard o Batch (-50%), scarica i risultati, ricevi email e salva note.',
  },
  {
    id: 'free-books',
    label: 'Libri Gratuiti & Esempi Landing',
    shortLabel: 'Libri Free & Esempi',
    description:
      'Scegli i disegni dal catalogo o dalle foto, assegnali ai libri tematici gratuiti o agli esempi della landing page.',
  },
  {
    id: 'social',
    label: 'Preparatore Post Social (Pinterest)',
    shortLabel: 'Social Pinterest',
    description:
      'Componi Pin verticali 1000×1500 con bozze Titolo/Descrizione SEO pronte per la pubblicazione manuale su Pinterest.',
  },
  {
    id: 'pinterest-guide',
    label: 'Guida & Tutorial Pinterest',
    shortLabel: 'Guida Pinterest',
    description:
      'Concetti base del marketing su Pinterest, setup profilo Business, regole su dominio/beta e tutorial passo passo per pubblicare i Pin.',
  },
  {
    id: 'invites',
    label: 'Gestione Inviti Beta',
    shortLabel: 'Inviti Beta',
    description:
      'Crea codici personali, gestisci quote di generazioni, scadenze e link rapidi.',
  },
  {
    id: 'fake-door',
    label: 'Fake Door',
    shortLabel: 'Fake Door',
    description:
      'Analizza intenti sui pacchetti, modalità scelte, origini UTM e prove gratuite da 1 pagina.',
  },
  {
    id: 'feedback',
    label: 'Feedback Utenti (Anonimi)',
    shortLabel: 'Feedback',
    description:
      'Analizza le valutazioni 1–5 sui disegni generati, i commenti e i feedback generici anonimi.',
  },
  {
    id: 'telemetry',
    label: 'Telemetria & Costi',
    shortLabel: 'Telemetria',
    description:
      'Consulta i costi delle singole generazioni, la stima libro e lo storico su Firestore.',
  },
];

export function getVisibleAdminTabs(options: {
  betaInvitesEnabled: boolean;
}) {
  return options.betaInvitesEnabled
    ? ADMIN_TABS
    : ADMIN_TABS.filter((tab) => tab.id !== 'invites');
}

export function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  return normalized === ADMIN_BASE_PATH;
}

export function parseAdminTabFromSearch(search: string): AdminServiceTab {
  const params = new URLSearchParams(search);
  const raw = params.get('tab')?.trim().toLowerCase();
  if (
    raw === 'free-books' ||
    raw === 'social' ||
    raw === 'pinterest-guide' ||
    raw === 'invites' ||
    raw === 'fake-door' ||
    raw === 'feedback' ||
    raw === 'telemetry' ||
    raw === 'prompt-lab'
  ) {
    return raw;
  }
  return 'prompt-lab';
}

export function parseAdminRunIdFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('run')?.trim();
  return raw || null;
}

export function buildAdminUrl(
  tab: AdminServiceTab,
  runId?: string | null
): string {
  const params = new URLSearchParams();
  params.set('tab', tab);
  if (tab === 'prompt-lab' && runId) {
    params.set('run', runId);
  }
  return `${ADMIN_BASE_PATH}?${params.toString()}`;
}
