import type { ColoringAgeGroup, ColoringStyleMode, PrintPdfLayout } from '../modules/coloring-api';

// Source photos from Wikimedia Commons:
// - CC BY-SA 4.0: doll-girl-photo.jpg (Nina Veiga — Boneca Waldorf)
// - CC BY 4.0: mountain-landscape-photo.jpg (Ergaki, Artists' Lake and pine trees, Sayan Mountains)
// - CC0: toy-boy-photo.jpg, cute-dog-photo.jpg, cute-cat-photo.jpg, toddler-playing-photo.jpg
import cuteCatCreative from '../assets/images/examples/cute-cat-creative.webp';
import cuteCatFaithful from '../assets/images/examples/cute-cat-faithful.webp';
import cuteCatPhoto from '../assets/images/examples/cute-cat-photo.jpg';
import cuteDogCreative from '../assets/images/examples/cute-dog-creative.webp';
import cuteDogFaithful from '../assets/images/examples/cute-dog-faithful.webp';
import cuteDogPhoto from '../assets/images/examples/cute-dog-photo.jpg';
import dollGirlCreative from '../assets/images/examples/doll-girl-creative.webp';
import dollGirlFaithful from '../assets/images/examples/doll-girl-faithful.webp';
import dollGirlPhoto from '../assets/images/examples/doll-girl-photo.jpg';
import mountainLandscapeCreative from '../assets/images/examples/mountain-landscape-creative.webp';
import mountainLandscapeFaithful from '../assets/images/examples/mountain-landscape-faithful.webp';
import mountainLandscapePhoto from '../assets/images/examples/mountain-landscape-photo.jpg';
import toddlerPlayingCreative from '../assets/images/examples/toddler-playing-creative.webp';
import toddlerPlayingFaithful from '../assets/images/examples/toddler-playing-faithful.webp';
import toddlerPlayingPhoto from '../assets/images/examples/toddler-playing-photo.jpg';
import toyBoyCreative from '../assets/images/examples/toy-boy-creative.webp';
import toyBoyFaithful from '../assets/images/examples/toy-boy-faithful.webp';
import toyBoyPhoto from '../assets/images/examples/toy-boy-photo.jpg';

export interface ExampleTrioSlot {
  id: string;
  title?: string;
  categoryLabel?: string;
  categoryTone?: CategoryTagItem['tone'];
  creativeThemeLabel?: string;
  ariaLabel: string;
  photoLabel: string;
  faithfulLabel: string;
  creativeLabel: string;
  photoSrc?: string;
  photoAlt?: string;
  faithfulSrc?: string;
  faithfulAlt?: string;
  creativeSrc?: string;
  creativeAlt?: string;
  placeholderText?: string;
  width?: number;
  height?: number;
  photoWidth?: number;
  photoHeight?: number;
  drawingWidth?: number;
  drawingHeight?: number;
}

export interface CategoryTagItem {
  label: string;
  tone: 'yellow' | 'pink' | 'mint' | 'lavender';
}

export interface HowItWorksStepItem {
  number: string;
  title: string;
  description: string;
}

export interface ModeTemplateOption {
  id: ColoringStyleMode;
  label: string;
  description: string;
}

export interface AgeTemplateOption {
  id: ColoringAgeGroup;
  label: string;
}

export interface PdfLayoutTemplateOption {
  id: PrintPdfLayout;
  label: string;
}

export const SITE_TEMPLATE = {
  brand: {
    name: 'ColoraRicordi',
    footerTagline: 'Da foto a pagina A4 da colorare pronta per la stampa.',
  },
  fakeDoor: {
    heroPillLabel: 'Beta aperta · 1 pagina gratis in prova',
    heroExhaustedPillLabel: 'Beta in preparazione · Prova completata',
    sectionHeading: 'Scegli il pacchetto di pagine',
    sectionHint: 'Scegli quante pagine generare dalle tue foto: zero abbonamenti.',
    mostPopularLabel: 'Più scelto',
    payButtonPrefix: 'Paga',
    payButtonSubmitting: 'Apertura prova beta…',
    preconditionsNote:
      'Carica prima una foto, controlla le opzioni e spunta la dichiarazione sui diritti qui sopra per abilitare il pagamento.',
    alreadyUnlockedNotice:
      'Prova gratuita attiva: ti resta 1 pagina gratis da generare con la tua foto, senza costi.',
    betaModal: {
      badge: 'Beta in preparazione',
      title: 'ColoraRicordi è ancora in beta',
      lead: 'I pagamenti online non sono ancora attivi perché stiamo aprendo l’attività: non ti è stato addebitato nulla.',
      giftHighlight:
        'Per ringraziarti dell’interesse ti regaliamo subito 1 pagina da colorare gratis sulla foto che hai appena caricato, senza email né registrazione.',
      feedbackHint:
        'Dopo aver scaricato il disegno, se ti va, lasciaci un breve feedback: ci aiuterà tantissimo a migliorare il servizio.',
      ctaGenerate: 'Crea ora la mia pagina gratis',
      ctaDismiss: 'Annulla',
    },
    exhaustedCard: {
      badge: 'Prova gratuita completata',
      title: 'Hai già utilizzato la tua prova gratuita',
      body: 'I pacchetti a pagamento non sono ancora attivi. Se vuoi ricevere una sola email quando apriremo gli acquisti, puoi lasciarla qui sotto (facoltativo).',
    },
    waitlist: {
      title: 'Vuoi essere avvisato quando apriamo i pagamenti?',
      subtitle:
        'Completamente facoltativo: nessuna newsletter o spam, ti scriviamo una sola volta al lancio.',
      emailLabel: 'Indirizzo email',
      emailFormatHint: 'Formato richiesto: nome@dominio.it',
      emailPlaceholder: 'nome@esempio.it',
      consentLabel:
        'Acconsento a ricevere una sola email di notifica quando i pacchetti a pagamento saranno attivi (vedi Privacy).',
      submitLabel: 'Avvisami al lancio',
      submittingLabel: 'Salvataggio…',
      successBanner:
        'Perfetto! Abbiamo salvato la tua email e ti avviseremo al lancio.',
      alreadySubscribedBanner:
        'Questa email è già in lista: ti avviseremo appena apriremo i pagamenti.',
    },
    inviteDiscreetLink: 'Hai già un codice invito?',
    inviteModalTitle: 'Attiva il tuo codice invito',
  },
  hero: {
    titleStart: 'Una foto, una pagina ',
    titleHighlight: 'da colorare',
    subtitle:
      'Trasforma i tuoi scatti in disegni A4 in bianco e nero pronti da stampare.',
  },
  categories: {
    title: 'Se lo vedi, lo puoi colorare.',
    tags: [
      { label: 'Animali', tone: 'yellow' },
      { label: 'Giocattoli', tone: 'pink' },
      { label: 'Paesaggi', tone: 'mint' },
      { label: 'Persone', tone: 'lavender' },
    ] satisfies CategoryTagItem[],
  },
  examplesGallery: {
    id: 'esempi',
    title: 'Esempi reali',
    carouselAriaLabel: 'Galleria scorrevole di 6 esempi reali',
    prevLabel: 'Esempio precedente',
    nextLabel: 'Esempio successivo',
    sliderHint: 'Scorri di lato per tutti i 6 esempi · Tocca per ingrandire',
    zoomCloseLabel: 'Chiudi anteprima',
    items: [
      {
        id: 'cute-cat',
        title: 'Gattino',
        categoryLabel: 'Animali',
        categoryTone: 'yellow',
        creativeThemeLabel: 'Unicorni',
        ariaLabel: 'Esempio gattino: foto originale con pagina fedele e creativa a tema unicorni',
        photoLabel: 'Foto',
        faithfulLabel: 'Fedele',
        creativeLabel: 'Creativa · Unicorni',
        photoSrc: cuteCatPhoto,
        photoAlt: 'Foto reale di un piccolo gattino tigrato che guarda in camera',
        faithfulSrc: cuteCatFaithful,
        faithfulAlt: 'Pagina da colorare fedele del gattino tigrato in bianco e nero',
        creativeSrc: cuteCatCreative,
        creativeAlt: 'Pagina da colorare creativa con il gattino accanto a un unicorno e arcobaleno',
        photoWidth: 960,
        photoHeight: 720,
        drawingWidth: 720,
        drawingHeight: 960,
      },
      {
        id: 'cute-dog',
        title: 'Cagnolino',
        categoryLabel: 'Animali',
        categoryTone: 'yellow',
        creativeThemeLabel: 'Pirati',
        ariaLabel: 'Esempio cagnolino: foto originale con pagina fedele e creativa a tema pirati',
        photoLabel: 'Foto',
        faithfulLabel: 'Fedele',
        creativeLabel: 'Creativa · Pirati',
        photoSrc: cuteDogPhoto,
        photoAlt: 'Foto reale di un cucciolo di golden retriever sorridente tra i fiori viola',
        faithfulSrc: cuteDogFaithful,
        faithfulAlt: 'Pagina da colorare fedele del cucciolo di golden retriever nell’erba fiorita',
        creativeSrc: cuteDogCreative,
        creativeAlt: 'Pagina da colorare creativa con il cucciolo su una spiaggia pirata con veliero e pappagallo',
        photoWidth: 960,
        photoHeight: 720,
        drawingWidth: 720,
        drawingHeight: 960,
      },
      {
        id: 'toy-boy',
        title: 'Giocattolo',
        categoryLabel: 'Giocattoli',
        categoryTone: 'pink',
        creativeThemeLabel: 'Spazio',
        ariaLabel: 'Esempio giocattolo: foto reale con pagina fedele e creativa a tema spazio',
        photoLabel: 'Foto',
        faithfulLabel: 'Fedele',
        creativeLabel: 'Creativa · Spazio',
        photoSrc: toyBoyPhoto,
        photoAlt: 'Foto reale di una locomotiva giocattolo gialla sui binari',
        faithfulSrc: toyBoyFaithful,
        faithfulAlt: 'Pagina da colorare fedele della locomotiva giocattolo sui binari',
        creativeSrc: toyBoyCreative,
        creativeAlt: 'Pagina da colorare creativa con il trenino giocattolo nello spazio tra pianeti, razzo e alieno',
        photoWidth: 960,
        photoHeight: 720,
        drawingWidth: 720,
        drawingHeight: 960,
      },
      {
        id: 'doll-girl',
        title: 'Bambola',
        categoryLabel: 'Giocattoli',
        categoryTone: 'pink',
        creativeThemeLabel: 'Principessa',
        ariaLabel: 'Esempio bambola: foto reale con pagina fedele e creativa a tema principessa',
        photoLabel: 'Foto',
        faithfulLabel: 'Fedele',
        creativeLabel: 'Creativa · Principessa',
        photoSrc: dollGirlPhoto,
        photoAlt: 'Foto reale di una bambola di stoffa bionda con vestitino rosa a fiori e farfalline tra i capelli',
        faithfulSrc: dollGirlFaithful,
        faithfulAlt: 'Pagina da colorare fedele della bambola seduta sul tessuto con il vestito a fiori',
        creativeSrc: dollGirlCreative,
        creativeAlt: 'Pagina da colorare creativa con la bambola nel giardino reale davanti a un castello e una carrozza',
        photoWidth: 960,
        photoHeight: 720,
        drawingWidth: 720,
        drawingHeight: 960,
      },
      {
        id: 'mountain-landscape',
        title: 'Montagna con alberi',
        categoryLabel: 'Paesaggi',
        categoryTone: 'mint',
        creativeThemeLabel: 'Draghi',
        ariaLabel: 'Esempio paesaggio di montagna con alberi: foto reale con pagina fedele e creativa a tema draghi',
        photoLabel: 'Foto',
        faithfulLabel: 'Fedele',
        creativeLabel: 'Creativa · Draghi',
        photoSrc: mountainLandscapePhoto,
        photoAlt: 'Foto reale di un paesaggio alpino con pini, lago e cime montuose soleggiate',
        faithfulSrc: mountainLandscapeFaithful,
        faithfulAlt: 'Pagina da colorare fedele delle montagne con pini e riflesso sul lago',
        creativeSrc: mountainLandscapeCreative,
        creativeAlt: 'Pagina da colorare creativa del paesaggio montano con un drago amichevole, caverna di gemme e castello',
        photoWidth: 960,
        photoHeight: 720,
        drawingWidth: 720,
        drawingHeight: 960,
      },
      {
        id: 'toddler-playing',
        title: 'Bimbo di 2 anni che gioca',
        categoryLabel: 'Persone',
        categoryTone: 'lavender',
        creativeThemeLabel: 'Dinosauri',
        ariaLabel: 'Esempio bimbo che gioca: foto reale con pagina fedele e creativa a tema dinosauri',
        photoLabel: 'Foto',
        faithfulLabel: 'Fedele',
        creativeLabel: 'Creativa · Dinosauri',
        photoSrc: toddlerPlayingPhoto,
        photoAlt: 'Foto reale di un bambino piccolo con cappellino che gioca sulla sabbia con un camioncino colorato',
        faithfulSrc: toddlerPlayingFaithful,
        faithfulAlt: 'Pagina da colorare fedele del bambino con cappellino mentre gioca sulla spiaggia con il camioncino',
        creativeSrc: toddlerPlayingCreative,
        creativeAlt: 'Pagina da colorare creativa con il bambino che gioca con il camioncino tra dinosauri amichevoli e felci',
        photoWidth: 960,
        photoHeight: 720,
        drawingWidth: 720,
        drawingHeight: 960,
      },
    ] satisfies ExampleTrioSlot[],
  },
  howItWorks: {
    title: 'Come funziona',
    steps: [
      {
        number: '1',
        title: 'Carica una foto',
        description: 'Dal telefono o dal computer.',
      },
      {
        number: '2',
        title: 'Scegli lo stile',
        description: 'Fedele alla foto o in un mondo fantasy.',
      },
      {
        number: '3',
        title: 'Scarica e stampa',
        description: 'PDF A4 pronto da colorare.',
      },
    ] satisfies HowItWorksStepItem[],
  },
  creator: {
    id: 'crea',
    titleCreate: 'Crea la tua pagina',
    titleReady: 'La tua pagina è pronta',
    sheetAriaLabel: 'Anteprima della pagina A4 da colorare',
    emptyCanvasLabel: 'Scegli o trascina qui la tua foto',
    uploadHint: 'Meglio uno scatto chiaro, con il soggetto ben visibile.',
    uploadCta: 'Scegli una foto',
    changePhotoCta: 'Cambia foto',
    removePhotoCta: 'Rimuovi',
    modeLabel: 'Come la vuoi?',
    modeOptions: [
      {
        id: 'fedele',
        label: 'Fedele',
        description: 'Solo la tua foto, in bianco e nero',
      },
      {
        id: 'creativa',
        label: 'Creativa',
        description: 'Dentro uno scenario fantasy',
      },
    ] satisfies ModeTemplateOption[],
    themeLabel: 'Ambiente',
    ageLabel: 'Età di chi colora',
    ageOptions: [
      { id: '1-2', label: '1-2' },
      { id: '3-4', label: '3-4' },
      { id: '5-7', label: '5-7' },
      { id: '8+', label: '8+' },
    ] satisfies AgeTemplateOption[],
    defaultAgeGroup: '3-4' as ColoringAgeGroup,
    rightsLabel:
      'Ho almeno 18 anni, ho il diritto di usare questa foto e il consenso delle persone ritratte.',
    rightsPrivacyNote:
      'Le immagini non vengono salvate dall’app, né usate per addestrare un’intelligenza artificiale (AI).',
    generateCta: 'Crea la pagina',
    generatingCta: 'Sto disegnando…',
    showPdfLayoutSelector: false,
    pdfLayoutLabel: 'Formato stampa A4',
    pdfLayouts: [
      { id: '1-up', label: '1 pagina A4' },
      { id: '2-up', label: '2 su A4' },
      { id: '4-up', label: '4 su A4' },
    ] satisfies PdfLayoutTemplateOption[],
    downloadPdfCta: 'Scarica PDF',
    exportingPdfCta: 'Preparo il PDF…',
    downloadPngCta: 'Salva come immagine',
    retrySamePhotoCta: 'Prova un altro stile',
    resetCta: 'Usa un’altra foto',
    inviteGateTitle: 'Accesso su invito',
    inviteGateHint:
      'Inserisci il tuo codice invito per caricare una foto e creare la tua pagina.',
    inviteExhaustedPrefix: 'Hai usato tutte le generazioni dell’invito',
    inviteExhaustedHint:
      'Inserisci un nuovo codice qui sotto per continuare.',
    inviteInputLabel: 'Codice invito',
    inviteInputPlaceholder: 'es. MARCO-BETA',
    inviteUnlockCta: 'Sblocca',
    inviteUnlockingCta: 'Verifica…',
    inviteLogoutCta: 'Cambia invito',
    inviteAlternativeHint:
      'Non hai un codice invito o hai finito le generazioni? Puoi scaricare i libri gratuiti qui sotto oppure richiedere un invito.',
    inviteBrowseFreeBooksCta: 'Sfoglia i libri gratuiti',
    inviteRequestEmailCta: 'Richiedi un invito',
    inviteRequestMailSubject: 'Richiesta invito Beta ColoraRicordi',
  },
  feedback: {
    postGenBadge: 'Feedback anonimo',
    postGenTitle: 'Com’è venuto il disegno?',
    postGenSubtitle:
      'Aiutaci a migliorare: dacci un voto veloce o lascia un suggerimento.',
    landingId: 'feedback',
    landingBadge: 'La tua opinione conta',
    landingTitle: 'Hai un suggerimento per ColoraRicordi?',
    landingSubtitle:
      'Raccontaci cosa ti piace, cosa manca o cosa possiamo migliorare. Il feedback è completamente anonimo.',
    landingButtonCta: 'Lascia un feedback',
    modalTitle: 'Invia un feedback',
  },
} as const;

export const BUNDLED_EXAMPLE_SLOTS_BY_ID: Readonly<
  Record<string, ExampleTrioSlot>
> = Object.fromEntries(
  SITE_TEMPLATE.examplesGallery.items.map((item) => [item.id, item])
);
