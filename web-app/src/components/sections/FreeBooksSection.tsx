import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Maximize2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  freeBooksClient,
  type FreeBookAccentTone,
  type FreeBookPageSummary,
  type FreeBookPublicDto,
  type PrintPdfLayout,
} from '../../modules/free-books';
import { SITE_TEMPLATE } from '../../config/siteTemplate';
import { ModalDialog, UiBadge, UiButton, UiCard, UiChip, UiIcon } from '../ui';

const BOOK_COVER_BG: Record<FreeBookAccentTone, string> = {
  yellow: 'bg-[var(--cs-yellow)]',
  mint: 'bg-[var(--cs-mint)]',
  pink: 'bg-[var(--cs-pink)]',
  lavender: 'bg-[var(--cs-lavender)]',
  sky: 'bg-[var(--cs-sky)]',
};

let supportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) {
    return supportsDisplayTransition;
  }
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText =
    'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

function isPointerOutsideElement(
  event: PointerEvent<HTMLDialogElement>,
  el: HTMLElement
): boolean {
  const rect = el.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export interface FreeBooksSectionProps {
  betaInvitesEnabled?: boolean;
}

export function FreeBooksSection({
  betaInvitesEnabled = false,
}: FreeBooksSectionProps) {
  const [books, setBooks] = useState<FreeBookPublicDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openBook, setOpenBook] = useState<FreeBookPublicDto | null>(null);
  const [renderedBook, setRenderedBook] = useState<FreeBookPublicDto | null>(
    null
  );

  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const [zoomPage, setZoomPage] = useState<{
    book: FreeBookPublicDto;
    page: FreeBookPageSummary;
    index: number;
  } | null>(null);
  const [zoomPdfLayout, setZoomPdfLayout] = useState<PrintPdfLayout>('1-up');
  const [shelfAnnouncement, setShelfAnnouncement] = useState('');

  const trackRef = useRef<HTMLDivElement>(null);
  const lastAnnouncementRef = useRef('');
  const bookDialogRef = useRef<HTMLDialogElement>(null);
  const bookShellRef = useRef<HTMLDivElement>(null);
  const pressedOutsideRef = useRef(false);
  const closingRef = useRef(false);
  const downloadNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (downloadNoticeTimerRef.current !== null) {
        window.clearTimeout(downloadNoticeTimerRef.current);
      }
    };
  }, []);

  const showDownloadNotice = useCallback((message: string) => {
    setDownloadNotice(message);
    if (downloadNoticeTimerRef.current !== null) {
      window.clearTimeout(downloadNoticeTimerRef.current);
    }
    downloadNoticeTimerRef.current = window.setTimeout(() => {
      setDownloadNotice(null);
    }, 3500);
  }, []);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await freeBooksClient.listPublicBooks();
      setBooks(list);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare i libri da colorare gratuiti.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const totalShelfSlides = books.length + 1;

  const handleShelfSettle = useCallback(() => {
    const track = trackRef.current;
    if (!track || totalShelfSlides === 0) return;
    const firstSlide = track.firstElementChild as HTMLElement | null;
    const stepWidth = firstSlide ? firstSlide.offsetWidth + 16 : 284;
    const idx = Math.max(
      0,
      Math.min(totalShelfSlides - 1, Math.round(track.scrollLeft / stepWidth))
    );
    const label =
      idx < books.length
        ? books[idx]?.title ?? `Libro ${idx + 1}`
        : 'Altri libri gratis in arrivo';
    const nextText = `Libro ${idx + 1} di ${totalShelfSlides}: ${label}`;
    if (nextText !== lastAnnouncementRef.current) {
      lastAnnouncementRef.current = nextText;
      setShelfAnnouncement(nextText);
    }
  }, [books, totalShelfSlides]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || totalShelfSlides <= 1) return;

    const supportsScrollEnd = 'onscrollend' in window;
    if (supportsScrollEnd) {
      track.addEventListener('scrollend', handleShelfSettle);
      return () => track.removeEventListener('scrollend', handleShelfSettle);
    }

    let timer: number | null = null;
    const onScroll = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(handleShelfSettle, 150);
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      track.removeEventListener('scroll', onScroll);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [handleShelfSettle, totalShelfSlides]);

  useEffect(() => {
    const dialog = bookDialogRef.current;
    if (!dialog) return;

    if (openBook) {
      setRenderedBook(openBook);
      dialog.removeAttribute('data-closing');
      closingRef.current = false;
      if (!dialog.open) {
        dialog.showModal();
      }
      if (bookShellRef.current) {
        bookShellRef.current.scrollTop = 0;
      }
      return;
    }

    if (dialog.open) {
      dialog.close();
    }
    const clearTimer = window.setTimeout(() => {
      if (!dialog.open) {
        setRenderedBook(null);
      }
    }, 380);
    return () => window.clearTimeout(clearTimer);
  }, [openBook]);

  const requestCloseBookDialog = useCallback(async () => {
    const dialog = bookDialogRef.current;
    if (!dialog || closingRef.current) {
      setOpenBook(null);
      return;
    }

    if (!dialog.open) {
      setOpenBook(null);
      return;
    }

    closingRef.current = true;
    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((anim) => anim.finished)),
          new Promise<void>((resolve) => window.setTimeout(resolve, 600)),
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) {
        closingRef.current = false;
        return;
      }
      dialog.removeAttribute('data-closing');
    }

    if (dialog.open) {
      dialog.close();
    }
    closingRef.current = false;
    setOpenBook(null);
    setDownloadError(null);
    setDownloadNotice(null);
  }, []);

  const scrollShelf = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const firstSlide = track.firstElementChild as HTMLElement | null;
    const step = firstSlide ? firstSlide.offsetWidth + 16 : 284;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const maxScroll = track.scrollWidth - track.clientWidth;

    let targetLeft = track.scrollLeft + direction * step;
    if (maxScroll > 8) {
      if (direction === 1 && track.scrollLeft >= maxScroll - 8) {
        targetLeft = 0;
      } else if (direction === -1 && track.scrollLeft <= 8) {
        targetLeft = maxScroll;
      }
    }

    track.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  const triggerDownload = async (
    key: string,
    url: string,
    fallbackFilename: string
  ) => {
    setDownloadingKey(key);
    setDownloadError(null);
    setDownloadNotice(null);
    try {
      await freeBooksClient.downloadFile(url, fallbackFilename);
      showDownloadNotice('Download avviato!');
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Impossibile completare il download.'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  if (!loading && !loadError && books.length === 0) {
    return null;
  }

  return (
    <section
      id="libri-gratuiti"
      className="cs-sec scroll-mt-20"
      aria-labelledby="libri-gratuiti-heading"
    >
      <div className="cs-wrap space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <UiBadge tone="mint">
                {betaInvitesEnabled
                  ? '100% Gratis · Senza invito'
                  : '100% Gratis · Pronti da stampare'}
              </UiBadge>
            </div>
            <h2 id="libri-gratuiti-heading" className="cs-text-h1">
              Libri da colorare gratuiti
            </h2>
            <p className="text-sm sm:text-base text-[var(--cs-ink-muted)] max-w-2xl">
              Scorri gli album tematici, clicca su una copertina per aprirlo e scarica gratis tutti i disegni in un unico PDF A4 pronto da stampare.
            </p>
          </div>

          {totalShelfSlides > 1 ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                className="cs-carousel-nav"
                aria-label="Libro precedente"
                onClick={() => scrollShelf(-1)}
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="cs-carousel-nav"
                aria-label="Libro successivo"
                onClick={() => scrollShelf(1)}
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        {loading ? (
          <UiCard className="py-8 text-center text-sm font-bold text-[var(--cs-ink-muted)]">
            Caricamento dei libri gratuiti in corso…
          </UiCard>
        ) : loadError ? (
          <UiCard
            tone="yellow"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-sm font-bold">{loadError}</p>
            <UiButton
              variant="secondary"
              size="compact"
              onClick={() => void loadBooks()}
            >
              Riprova
            </UiButton>
          </UiCard>
        ) : (
          <div
            role="region"
            aria-roledescription="carousel"
            aria-label="Sfoglia le copertine dei libri tematici gratuiti"
          >
            <div ref={trackRef} className="cs-books-track">
              {books.map((book, idx) => {
                const coverBg =
                  BOOK_COVER_BG[book.accentTone] ?? BOOK_COVER_BG.yellow;
                return (
                  <div
                    key={book.id}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${idx + 1} di ${totalShelfSlides}: ${book.title}`}
                    className="cs-book-slide"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDownloadError(null);
                        setDownloadNotice(null);
                        setOpenBook(book);
                      }}
                      className={`group relative w-full text-left flex overflow-hidden rounded-[14px] border-[3px] border-[var(--cs-border)] ${coverBg} cursor-pointer touch-manipulation shadow-[5px_5px_0_var(--cs-border)] transition-[translate,box-shadow] hover:-translate-y-1 hover:shadow-[7px_7px_0_var(--cs-border)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--cs-border)] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-[3px]`}
                    >
                      {/* Hardcover Left Spine */}
                      <span
                        aria-hidden="true"
                        className="w-3.5 shrink-0 border-r-[3px] border-[var(--cs-border)] bg-white/45"
                      />

                      {/* Front Cover Face */}
                      <span className="flex-1 p-3.5 space-y-2.5">
                        <span className="flex items-center justify-between gap-2">
                          <UiBadge tone="white" className="font-mono-num">
                            {book.pages.length}{' '}
                            {book.pages.length === 1 ? 'pagina' : 'pagine'}
                          </UiBadge>
                          <UiBadge tone="mint">Gratis</UiBadge>
                        </span>

                        <span className="block aspect-[1/1.28] w-full overflow-hidden rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white p-1.5 shadow-[2px_2px_0_var(--cs-border)]">
                          {book.coverPreviewDataUrl ? (
                            <img
                              src={book.coverPreviewDataUrl}
                              alt={`Copertina da colorare: ${book.title}`}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-contain bg-white transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <span className="grid h-full w-full place-items-center text-xs font-bold text-[var(--cs-ink-muted)]">
                              <BookOpen className="h-6 w-6" aria-hidden="true" />
                            </span>
                          )}
                        </span>

                        <span className="block space-y-1">
                          <span className="block font-display text-base font-bold leading-snug text-[var(--cs-ink)] line-clamp-2">
                            {book.title}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--cs-ink-muted)] group-hover:text-[var(--cs-ink)]">
                            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sfoglia e scarica gratis →</span>
                          </span>
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}

              {/* Always-present final Coming Soon book slide */}
              <div
                role="group"
                aria-roledescription="slide"
                aria-label={`${totalShelfSlides} di ${totalShelfSlides}: Altri libri gratis in arrivo`}
                className="cs-book-slide"
              >
                <div className="h-full flex overflow-hidden rounded-[14px] border-[3px] border-dashed border-[var(--cs-border)]/75 bg-[var(--cs-surface)]/85 text-[var(--cs-ink)]">
                  <span
                    aria-hidden="true"
                    className="w-3.5 shrink-0 border-r-[3px] border-dashed border-[var(--cs-border)]/60 bg-[var(--cs-lavender)]/45"
                  />
                  <div className="flex-1 p-3.5 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <UiBadge tone="lavender">Prossimamente</UiBadge>
                    </div>

                    <div className="aspect-[1/1.28] w-full rounded-[10px] border-2 border-dashed border-[var(--cs-border)]/45 bg-[var(--cs-bg)]/65 p-4 flex flex-col items-center justify-center text-center gap-2.5">
                      <span className="inline-grid h-12 w-12 place-items-center rounded-full border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)]">
                        <Sparkles className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <p className="font-display text-sm font-bold leading-snug">
                        Altri libri gratis in arrivo
                      </p>
                      <p className="text-xs text-[var(--cs-ink-muted)] leading-relaxed">
                        Nuovi album tematici pronti da colorare e stampare.
                      </p>
                    </div>

                    <span className="block text-xs font-bold text-[var(--cs-ink-muted)]">
                      Torna a trovarci presto!
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <p className="sr-only" role="status" aria-live="polite">
              {shelfAnnouncement}
            </p>
          </div>
        )}
      </div>

      {/* Book-Opening Top-Layer Dialog */}
      <dialog
        ref={bookDialogRef}
        closedby="closerequest"
        className="cs-book-dialog"
        aria-labelledby="open-book-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          void requestCloseBookDialog();
        }}
        onClose={() => {
          if (openBook) {
            setOpenBook(null);
            setDownloadError(null);
            setDownloadNotice(null);
          }
        }}
        onPointerDown={(event) => {
          const shell = bookShellRef.current;
          pressedOutsideRef.current = shell
            ? isPointerOutsideElement(event, shell)
            : false;
        }}
        onPointerUp={(event) => {
          const wasOutside = pressedOutsideRef.current;
          pressedOutsideRef.current = false;
          const shell = bookShellRef.current;
          if (wasOutside && shell && isPointerOutsideElement(event, shell)) {
            void requestCloseBookDialog();
          }
        }}
      >
        {renderedBook ? (
          <div className="relative">
            {/* Decorative Hardcover Opening Leaf (compositor-only, suppressed in reduced motion) */}
            <div
              aria-hidden="true"
              className={`cs-book-opening-cover flex-col items-center justify-center gap-3 rounded-[16px] border-[3px] border-[var(--cs-border)] ${
                BOOK_COVER_BG[renderedBook.accentTone] ?? BOOK_COVER_BG.yellow
              } p-6 shadow-[8px_8px_0_var(--cs-border)]`}
            >
              {renderedBook.coverPreviewDataUrl ? (
                <div className="w-40 aspect-[1/1.28] rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white p-2 overflow-hidden">
                  <img
                    src={renderedBook.coverPreviewDataUrl}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : null}
              <p className="font-display text-lg font-bold text-center text-[var(--cs-ink)]">
                {renderedBook.title}
              </p>
            </div>

            {/* Open Hardcover Book Spread */}
            <div
              ref={bookShellRef}
              className={`cs-open-book-shell rounded-[18px] border-[3px] border-[var(--cs-border)] ${
                BOOK_COVER_BG[renderedBook.accentTone] ?? BOOK_COVER_BG.yellow
              } p-2.5 sm:p-4 shadow-[8px_8px_0_var(--cs-border)] max-h-[calc(100dvh-28px)] overflow-y-auto`}
            >
              <div className="rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-surface)] p-4 sm:p-6 space-y-5">
                {/* Book Top Bar */}
                <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--cs-border)]/15 pb-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <UiBadge tone="mint">100% Gratis</UiBadge>
                      <UiBadge tone="yellow" className="font-mono-num">
                        {renderedBook.pages.length}{' '}
                        {renderedBook.pages.length === 1 ? 'pagina' : 'pagine'}{' '}
                        A4 · 300 DPI
                      </UiBadge>
                    </div>
                    <h3
                      id="open-book-dialog-title"
                      className="font-display text-xl sm:text-2xl font-bold leading-tight text-[var(--cs-ink)]"
                    >
                      {renderedBook.title}
                    </h3>
                    {renderedBook.description ? (
                      <p className="text-sm text-[var(--cs-ink-muted)]">
                        {renderedBook.description}
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    className="cs-close-btn"
                    aria-label="Chiudi libro"
                    onClick={() => void requestCloseBookDialog()}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                {!zoomPage && downloadNotice ? (
                  <UiCard
                    tone="mint"
                    padding="compact"
                    className="text-xs font-bold"
                    role="status"
                  >
                    {downloadNotice}
                  </UiCard>
                ) : null}

                {!zoomPage && downloadError ? (
                  <UiCard
                    tone="danger"
                    padding="compact"
                    className="text-xs font-bold"
                    role="alert"
                  >
                    {downloadError}
                  </UiCard>
                ) : null}

                {/* Open Book Pages Grid (Drawings Only) */}
                <div className="relative rounded-[12px] border-2 border-[var(--cs-border)]/20 bg-[var(--cs-bg)]/45 p-3 sm:p-4">
                  <div
                    aria-hidden="true"
                    className="hidden md:block pointer-events-none absolute inset-y-3 left-1/2 w-[2px] -translate-x-1/2 bg-[var(--cs-border)]/15"
                  />
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                    {renderedBook.pages.map((page, pageIdx) => (
                      <article
                        key={page.id}
                        className="flex flex-col gap-2 rounded-[10px] border-2 border-[var(--cs-border)] bg-white p-2 shadow-[3px_3px_0_var(--cs-border)]"
                      >
                        <span className="self-start rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-yellow)] px-1.5 py-0.5 text-[11px] font-bold font-mono-num">
                          Pag. {pageIdx + 1}
                        </span>

                        <button
                          type="button"
                          aria-label={`Ingrandisci pagina ${pageIdx + 1}`}
                          onClick={() => {
                            setDownloadError(null);
                            setDownloadNotice(null);
                            setZoomPdfLayout('1-up');
                            setZoomPage({
                              book: renderedBook,
                              page,
                              index: pageIdx,
                            });
                          }}
                          className="relative block aspect-[1/1.414] w-full overflow-hidden rounded-[6px] border border-[var(--cs-border)] bg-white cursor-zoom-in touch-manipulation focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
                        >
                          <img
                            src={page.previewDataUrl}
                            alt={`Pagina ${pageIdx + 1} da colorare`}
                            className="h-full w-full object-contain bg-white p-1"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-[5px] border border-[var(--cs-border)] bg-white/95 text-[var(--cs-ink)]"
                          >
                            <Maximize2 className="h-3 w-3" />
                          </span>
                        </button>

                      </article>
                    ))}
                  </div>
                </div>

                {/* Single Primary Book Download Footer */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t-2 border-[var(--cs-border)]/15 pt-4">
                  <p className="text-xs sm:text-sm text-[var(--cs-ink-muted)]">
                    Stampa subito l’intero album in formato A4 oppure tocca un disegno per ingrandirlo o scaricarlo singolarmente.
                  </p>
                  <UiButton
                    variant="mint"
                    loading={downloadingKey === `book:${renderedBook.id}`}
                    onClick={() =>
                      void triggerDownload(
                        `book:${renderedBook.id}`,
                        freeBooksClient.getBookPdfUrl(renderedBook.id),
                        `coloraricordi-${renderedBook.slug}.pdf`
                      )
                    }
                    className="sm:w-auto sm:min-w-[280px] shrink-0"
                  >
                    {downloadingKey !== `book:${renderedBook.id}` ? (
                      <UiIcon icon={FileDown} size="sm" />
                    ) : null}
                    <span>
                      {downloadingKey === `book:${renderedBook.id}`
                        ? 'Preparo il PDF unico…'
                        : `Scarica tutto in un unico PDF (${renderedBook.pages.length} pag. A4)`}
                    </span>
                  </UiButton>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>

      {/* Lightbox Modal for zoomed single drawing + optional single-page PDF/PNG */}
      <ModalDialog
        open={Boolean(zoomPage)}
        size="examples"
        title={
          zoomPage
            ? `Pagina ${zoomPage.index + 1}`
            : 'Anteprima disegno'
        }
        closeLabel="Chiudi anteprima"
        onRequestClose={() => {
          setZoomPage(null);
          setDownloadError(null);
          setDownloadNotice(null);
        }}
      >
        {zoomPage ? (
          <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] space-y-4">
            <div className="mx-auto max-w-[340px] aspect-[1/1.414] overflow-hidden rounded-[12px] border-[3px] border-[var(--cs-border)] bg-white shadow-[4px_4px_0_var(--cs-border)]">
              <img
                src={zoomPage.page.previewDataUrl}
                alt={`Anteprima pagina ${zoomPage.index + 1} da colorare`}
                className="h-full w-full object-contain bg-white p-2"
              />
            </div>

            {SITE_TEMPLATE.creator.showPdfLayoutSelector ? (
              <fieldset className="min-w-0 border-0 p-0 space-y-1.5">
                <legend className="text-xs font-bold uppercase tracking-wide text-[var(--cs-ink-muted)]">
                  {SITE_TEMPLATE.creator.pdfLayoutLabel}
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {SITE_TEMPLATE.creator.pdfLayouts.map((opt) => (
                    <UiChip
                      key={opt.id}
                      centered
                      pressed={zoomPdfLayout === opt.id}
                      onClick={() => setZoomPdfLayout(opt.id)}
                    >
                      {opt.label}
                    </UiChip>
                  ))}
                </div>
              </fieldset>
            ) : null}

            {downloadNotice ? (
              <UiCard
                tone="mint"
                padding="compact"
                className="text-xs font-bold"
                role="status"
              >
                {downloadNotice}
              </UiCard>
            ) : null}

            {downloadError ? (
              <UiCard
                tone="danger"
                padding="compact"
                className="text-xs font-bold"
                role="alert"
              >
                {downloadError}
              </UiCard>
            ) : null}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UiButton
                variant="mint"
                size="compact"
                loading={
                  downloadingKey ===
                  `zoom-pdf:${zoomPage.book.id}:${zoomPage.page.id}`
                }
                onClick={() =>
                  void triggerDownload(
                    `zoom-pdf:${zoomPage.book.id}:${zoomPage.page.id}`,
                    freeBooksClient.getPagePdfUrl(
                      zoomPage.book.id,
                      zoomPage.page.id,
                      zoomPdfLayout
                    ),
                    SITE_TEMPLATE.creator.showPdfLayoutSelector
                      ? `coloraricordi-${zoomPage.book.slug}-pagina-${zoomPage.index + 1}-${zoomPdfLayout}.pdf`
                      : `coloraricordi-${zoomPage.book.slug}-pagina-${zoomPage.index + 1}.pdf`
                  )
                }
              >
                {downloadingKey !==
                `zoom-pdf:${zoomPage.book.id}:${zoomPage.page.id}` ? (
                  <UiIcon icon={FileDown} size="sm" />
                ) : null}
                <span>
                  {SITE_TEMPLATE.creator.showPdfLayoutSelector
                    ? `Scarica pagina PDF (${zoomPdfLayout})`
                    : 'Scarica pagina PDF'}
                </span>
              </UiButton>
              <UiButton
                variant="secondary"
                size="compact"
                loading={
                  downloadingKey ===
                  `zoom-png:${zoomPage.book.id}:${zoomPage.page.id}`
                }
                onClick={() =>
                  void triggerDownload(
                    `zoom-png:${zoomPage.book.id}:${zoomPage.page.id}`,
                    freeBooksClient.getPagePngUrl(
                      zoomPage.book.id,
                      zoomPage.page.id
                    ),
                    `coloraricordi-${zoomPage.book.slug}-pagina-${zoomPage.index + 1}.png`
                  )
                }
              >
                {downloadingKey !==
                `zoom-png:${zoomPage.book.id}:${zoomPage.page.id}` ? (
                  <UiIcon icon={Download} size="sm" />
                ) : null}
                <span>Scarica pagina PNG</span>
              </UiButton>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
