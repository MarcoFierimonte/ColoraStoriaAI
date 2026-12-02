import type {
  ColoringAgeGroup,
  ColoringStyleMode,
  PrintPdfLayout,
} from '../../modules/coloring-api';

export interface PreviewAgeOption {
  id: ColoringAgeGroup;
  yearsLabel: string;
  detailLabel: string;
}

export interface PreviewPrintLayoutOption {
  id: PrintPdfLayout;
  label: string;
}

export const PREVIEW_COPY = {
  bannerBadge: 'Nuovo design UX',
  bannerPath: '/preview',
  switchToCurrentLabel: 'Versione attuale (/)',
  brandName: 'ColoraStoria',
  nav: {
    createLabel: 'Crea',
    freeBooksLabel: 'Libri gratis',
    menuOpenLabel: 'Apri menu di navigazione',
    menuCloseLabel: 'Chiudi menu di navigazione',
    switchItemLabel: 'Versione attuale (/)',
  },
  hero: {
    titleStart: 'Una foto, una pagina ',
    titleHighlight: 'da colorare',
    subtitle:
      'Carichi una foto di animali, giocattoli, paesaggi o persone e scarichi il PDF A4 pronto da stampare.',
    steps: [
      { number: '1', label: 'Carica foto' },
      { number: '2', label: 'Fedele o Creativa' },
      { number: '3', label: 'Stampa A4' },
    ],
  },
  showcase: {
    photoLabel: 'Foto',
    drawingLabel: 'Da colorare',
    faithfulToggleLabel: 'Fedele',
    creativeToggleLabel: 'Creativa',
    thumbsLabel: 'Scegli un esempio',
    zoomCloseLabel: 'Chiudi anteprima',
  },
  dropzone: {
    title: 'Carica la tua foto',
    cta: 'Scegli o trascina una foto',
    checkingCta: 'Controllo la foto…',
    trustHint: 'JPG, PNG, WebP · foto nitida · elaborata solo in memoria, mai salvata',
  },
  invite: {
    badge: 'Beta privata',
    title: 'Inserisci il codice invito per creare',
    inputLabel: 'Codice invito',
    inputPlaceholder: 'es. MARCO-BETA',
    unlockCta: 'Sblocca',
    unlockingCta: 'Verifica…',
    logoutCta: 'Cambia invito',
    exhaustedPrefix: 'Hai esaurito le generazioni per l’invito',
    exhaustedHint: 'Inserisci un nuovo codice qui sotto per continuare.',
    freeBooksShortcut: 'Non hai un invito? Scarica subito i libri gratis ↓',
  },
  studio: {
    title: 'Personalizza la tua pagina',
    changePhotoCta: 'Cambia foto',
    removePhotoCta: 'Rimuovi foto',
    modeLabel: 'Come la vuoi?',
    modes: [
      {
        id: 'fedele' as ColoringStyleMode,
        label: 'Fedele alla foto',
        description: 'Linee nitide fedeli allo scatto originale',
      },
      {
        id: 'creativa' as ColoringStyleMode,
        label: 'Creativa',
        description: 'Il soggetto dentro un’avventura fantasy',
      },
    ],
    themeLabel: 'Ambiente fantasy',
    ageLabel: 'Età di chi colora',
    ages: [
      { id: '1-2', yearsLabel: '1–2 anni', detailLabel: 'Tratti grandi' },
      { id: '3-4', yearsLabel: '3–4 anni', detailLabel: 'Semplice' },
      { id: '5-7', yearsLabel: '5–7 anni', detailLabel: 'Dettagli' },
      { id: '8+', yearsLabel: '8+ anni', detailLabel: 'Ricco' },
    ] satisfies readonly PreviewAgeOption[],
    defaultAgeGroup: '3-4' as ColoringAgeGroup,
    adminDisclosureLabel: 'Controlli Admin · prompt & provider',
    rightsLabel: 'Ho più di 18 anni e ho il diritto di usare questa foto.',
    generateCta: 'Crea la pagina da colorare',
    generatingCta: 'Sto disegnando la tua pagina…',
  },
  result: {
    readyBadge: 'Pronta da stampare!',
    title: 'La tua pagina è pronta',
    viewDrawingLabel: 'Disegno',
    viewPhotoLabel: 'Foto originale',
    pdfLayoutLabel: 'Formato stampa A4',
    pdfLayouts: [
      { id: '1-up', label: '1 grande' },
      { id: '2-up', label: '2 affiancate' },
      { id: '4-up', label: '4 mini' },
    ] satisfies readonly PreviewPrintLayoutOption[],
    downloadPdfCta: 'Scarica PDF A4',
    exportingPdfCta: 'Preparo il PDF…',
    shareCta: 'Condividi',
    downloadPngCta: 'Salva PNG',
    retrySamePhotoCta: 'Prova un altro stile',
    resetCta: 'Nuova foto',
  },
  footer: {
    privacyNote: 'Le tue foto vengono elaborate solo in memoria e mai salvate.',
  },
} as const;
