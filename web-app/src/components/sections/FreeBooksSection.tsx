import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Maximize2,
} from 'lucide-react';
import {
  freeBooksClient,
  type FreeBookAccentTone,
  type FreeBookPageSummary,
  type FreeBookPublicDto,
  type PrintPdfLayout,
} from '../../modules/free-books';
import { SITE_TEMPLATE } from '../../config/siteTemplate';
import { ModalDialog, UiBadge, UiButton, UiCard, UiChip } from '../ui';

const BOOK_COVER_BG: Record<FreeBookAccentTone, string> = {
  yellow: 'bg-[var(--cs-yellow)]',
  mint: 'bg-[var(--cs-mint)]',
  pink: 'bg-[var(--cs-pink)]',
  lavender: 'bg-[var(--cs-lavender)]',
  sky: 'bg-[var(--cs-sky)]',
};

const PAGE_MODE_LABELS: Record<string, string> = {
  fedele: 'Fedele',
  pirati: 'Pirati',
  unicorni: 'Unicorni',
  draghi: 'Draghi',
  spazio: 'Spazio',
  dinosauri: 'Dinosauri',
  principessa: 'Principessa',
};

function formatPageBadge(page: FreeBookPageSummary): string {
  if (page.mode === 'creativa' && page.themeId) {
    return PAGE_MODE_LABELS[page.themeId] ?? 'Creativa';
  }
  return 'Fedele';
}

export function FreeBooksSection() {
  const [books, setBooks] = useState<FreeBookPublicDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [zoomPage, setZoomPage] = useState<{
    book: FreeBookPublicDto;
    page: FreeBookPageSummary;
    index: number;
  } | null>(null);
  const [zoomPdfLayout, setZoomPdfLayout] = useState<PrintPdfLayout>('1-up');
  const [shelfAnnouncement, setShelfAnnouncement] = useState('');

  const trackRef = useRef<HTMLDivElement>(null);
  const lastAnnouncementRef = useRef('');

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await freeBooksClient.listPublicBooks();
      setBooks(list);
      setSelectedBookId((prev) => {
        if (prev && list.some((b) => b.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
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

  const handleShelfSettle = useCallback(() => {
    const track = trackRef.current;
    if (!track || books.length === 0) return;
    const firstSlide = track.firstElementChild as HTMLElement | null;
    const stepWidth = firstSlide ? firstSlide.offsetWidth + 16 : 284;
    const idx = Math.max(
      0,
      Math.min(books.length - 1, Math.round(track.scrollLeft / stepWidth))
    );
    const book = books[idx];
    if (!book) return;
    const nextText = `Libro ${idx + 1} di ${books.length}: ${book.title}`;
    if (nextText !== lastAnnouncementRef.current) {
      lastAnnouncementRef.current = nextText;
      setShelfAnnouncement(nextText);
    }
  }, [books]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || books.length <= 1) return;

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
  }, [books.length, handleShelfSettle]);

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
    try {
      await freeBooksClient.downloadFile(url, fallbackFilename);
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

  const selectedBook =
    books.find((book) => book.id === selectedBookId) ?? books[0] ?? null;

  if (!loading && !loadError && books.length === 0) {
    return null;
  }

  return (
    <section
      id="libri-gratuiti"
      className="cs-sec scroll-mt-20"
      aria-labelledby="libri-gratuiti-heading"
    >
      <div className="cs-wrap space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <UiBadge tone="mint">100% Gratis · Senza invito</UiBadge>
            </div>
            <h2
              id="libri-gratuiti-heading"
              className="text-[1.8rem] font-bold leading-[1.08] tracking-[-0.02em]"
            >
              Libri da colorare gratuiti
            </h2>
            <p className="text-sm sm:text-base text-[var(--cs-ink-muted)] max-w-2xl">
              Scegli un libro tematico dalla copertina, guarda le 4 pagine da colorare e scarica gratis il PDF A4 pronto da stampare.
            </p>
          </div>

          {books.length > 1 ? (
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
          <UiCard tone="yellow" className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold">{loadError}</p>
            <UiButton
              variant="secondary"
              size="compact"
              onClick={() => void loadBooks()}
            >
              Riprova
            </UiButton>
          </UiCard>
        ) : selectedBook ? (
          <>
            {/* Book Covers Sliding Shelf */}
            <div
              role="region"
              aria-roledescription="carousel"
              aria-label="Sfoglia le copertine dei libri tematici gratuiti"
            >
              <div ref={trackRef} className="cs-books-track">
                {books.map((book, idx) => {
                  const isSelected = book.id === selectedBook.id;
                  const coverBg = BOOK_COVER_BG[book.accentTone] ?? BOOK_COVER_BG.yellow;

                  return (
                    <div
                      key={book.id}
                      role="group"
                      aria-roledescription="slide"
                      aria-label={`${idx + 1} di ${books.length}: ${book.title}`}
                      className="cs-book-slide"
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedBookId(book.id);
                          setDownloadError(null);
                        }}
                        className={`group w-full text-left flex overflow-hidden rounded-[14px] border-[3px] border-[var(--cs-border)] ${coverBg} cursor-pointer touch-manipulation transition-[translate,box-shadow] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-[3px] ${
                          isSelected
                            ? 'translate-x-[2px] translate-y-[2px] shadow-[2px_2px_0_var(--cs-border)] ring-2 ring-[var(--cs-border)] ring-offset-2 ring-offset-[var(--cs-bg)]'
                            : 'shadow-[5px_5px_0_var(--cs-border)] hover:-translate-y-0.5'
                        }`}
                      >
                        {/* Book Binding Spine */}
                        <span
                          aria-hidden="true"
                          className="w-3.5 shrink-0 border-r-[3px] border-[var(--cs-border)] bg-white/45"
                        />

                        {/* Book Cover Face */}
                        <span className="flex-1 p-3.5 space-y-2.5">
                          <span className="flex items-center justify-between gap-2">
                            <UiBadge tone="white" className="font-mono-num">
                              {book.pages.length}{' '}
                              {book.pages.length === 1 ? 'pagina' : 'pagine'}
                            </UiBadge>
                            {isSelected ? (
                              <UiBadge tone="mint" className="inline-flex items-center gap-1">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Aperto</span>
                              </UiBadge>
                            ) : (
                              <UiBadge tone="white">Gratis</UiBadge>
                            )}
                          </span>

                          <span className="block aspect-[1/1.28] w-full overflow-hidden rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white p-1.5 shadow-[2px_2px_0_var(--cs-border)]">
                            {book.coverPreviewDataUrl ? (
                              <img
                                src={book.coverPreviewDataUrl}
                                alt={`Copertina da colorare: ${book.title}`}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-contain bg-white"
                              />
                            ) : (
                              <span className="grid h-full w-full place-items-center text-xs font-bold text-[var(--cs-ink-muted)]">
                                <BookOpen className="h-6 w-6" aria-hidden="true" />
                              </span>
                            )}
                          </span>

                          <span className="block font-display text-base font-bold leading-snug text-[var(--cs-ink)] line-clamp-2">
                            {book.title}
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="sr-only" role="status" aria-live="polite">
                {shelfAnnouncement}
              </p>
            </div>

            {/* Active Book Details & 4 Pages Grid */}
            <UiCard className="space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b-2 border-[var(--cs-border)]/15 pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <UiBadge tone="yellow" className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Libro selezionato</span>
                    </UiBadge>
                    <UiBadge tone="white" className="font-mono-num">
                      {selectedBook.pages.length} pagine A4 · 300 DPI
                    </UiBadge>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold leading-tight text-[var(--cs-ink)]">
                    {selectedBook.title}
                  </h3>
                  {selectedBook.description ? (
                    <p className="text-sm text-[var(--cs-ink-muted)]">
                      {selectedBook.description}
                    </p>
                  ) : null}
                </div>

                <UiButton
                  variant="mint"
                  size="compact"
                  disabled={downloadingKey === `book:${selectedBook.id}`}
                  onClick={() =>
                    void triggerDownload(
                      `book:${selectedBook.id}`,
                      freeBooksClient.getBookPdfUrl(selectedBook.id),
                      `colorastoria-${selectedBook.slug}.pdf`
                    )
                  }
                  className="shrink-0"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {downloadingKey === `book:${selectedBook.id}`
                      ? 'Preparo il libro PDF…'
                      : `Scarica libro completo (${selectedBook.pages.length} pag. PDF)`}
                  </span>
                </UiButton>
              </div>

              {downloadError ? (
                <UiCard
                  tone="danger"
                  className="!p-3 text-xs font-bold"
                  role="alert"
                >
                  {downloadError}
                </UiCard>
              ) : null}

              <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4 md:gap-4">
                {selectedBook.pages.map((page, pageIdx) => {
                  const pdfKey = `page-pdf:${selectedBook.id}:${page.id}`;
                  const pngKey = `page-png:${selectedBook.id}:${page.id}`;
                  return (
                    <article
                      key={page.id}
                      className="flex flex-col justify-between gap-2.5 rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-bg)]/55 p-2.5 shadow-[3px_3px_0_var(--cs-border)]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="rounded-[6px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)] px-1.5 py-0.5 text-[11px] font-bold font-mono-num">
                            Pag. {pageIdx + 1}
                          </span>
                          <span className="text-[11px] font-bold text-[var(--cs-ink-muted)] truncate">
                            {formatPageBadge(page)}
                          </span>
                        </div>

                        <button
                          type="button"
                          aria-label={`Ingrandisci e stampa ${page.title}`}
                          onClick={() => {
                            setZoomPdfLayout('1-up');
                            setZoomPage({
                              book: selectedBook,
                              page,
                              index: pageIdx,
                            });
                          }}
                          className="group relative block aspect-[1/1.414] w-full overflow-hidden rounded-[8px] border-2 border-[var(--cs-border)] bg-white cursor-pointer touch-manipulation focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
                        >
                          <img
                            src={page.previewDataUrl}
                            alt={`Disegno da colorare: ${page.title}`}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-contain bg-white p-1"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1.5 right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-[6px] border-2 border-[var(--cs-border)] bg-white/95 text-[var(--cs-ink)] shadow-[2px_2px_0_var(--cs-border)]"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </span>
                        </button>

                        <h4 className="text-sm font-bold leading-snug text-[var(--cs-ink)] line-clamp-2">
                          {page.title}
                        </h4>
                      </div>

                      {/* Always-visible page download actions (no hover-only controls) */}
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          disabled={downloadingKey === pdfKey}
                          onClick={() =>
                            void triggerDownload(
                              pdfKey,
                              freeBooksClient.getPagePdfUrl(
                                selectedBook.id,
                                page.id,
                                '1-up'
                              ),
                              `colorastoria-${selectedBook.slug}-pagina-${pageIdx + 1}.pdf`
                            )
                          }
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-mint)] px-2 text-xs font-bold text-[var(--cs-ink)] cursor-pointer touch-manipulation hover:bg-[var(--cs-yellow)] disabled:opacity-60"
                        >
                          <FileDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{downloadingKey === pdfKey ? '…' : 'PDF A4'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={downloadingKey === pngKey}
                          onClick={() =>
                            void triggerDownload(
                              pngKey,
                              freeBooksClient.getPagePngUrl(
                                selectedBook.id,
                                page.id
                              ),
                              `colorastoria-${selectedBook.slug}-pagina-${pageIdx + 1}.png`
                            )
                          }
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2 text-xs font-bold text-[var(--cs-ink)] cursor-pointer touch-manipulation hover:bg-[var(--cs-sky)] disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{downloadingKey === pngKey ? '…' : 'PNG'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </UiCard>
          </>
        ) : null}
      </div>

      {/* Lightbox Modal for single coloring page + PDF layout choice */}
      <ModalDialog
        open={Boolean(zoomPage)}
        size="examples"
        title={
          zoomPage
            ? `${zoomPage.page.title} (Pag. ${zoomPage.index + 1})`
            : 'Anteprima disegno'
        }
        closeLabel="Chiudi anteprima"
        onRequestClose={() => setZoomPage(null)}
      >
        {zoomPage ? (
          <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] space-y-4">
            <div className="mx-auto max-w-[340px] aspect-[1/1.414] overflow-hidden rounded-[12px] border-[3px] border-[var(--cs-border)] bg-white shadow-[4px_4px_0_var(--cs-border)]">
              <img
                src={zoomPage.page.previewDataUrl}
                alt={`Anteprima disegno da colorare: ${zoomPage.page.title}`}
                className="h-full w-full object-contain bg-white p-2"
              />
            </div>

            <fieldset className="border-0 p-0 m-0 space-y-1.5">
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

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UiButton
                variant="mint"
                size="compact"
                disabled={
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
                    `colorastoria-${zoomPage.book.slug}-pagina-${zoomPage.index + 1}-${zoomPdfLayout}.pdf`
                  )
                }
              >
                <FileDown className="h-4 w-4" aria-hidden="true" />
                <span>Scarica PDF ({zoomPdfLayout})</span>
              </UiButton>
              <UiButton
                variant="secondary"
                size="compact"
                disabled={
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
                    `colorastoria-${zoomPage.book.slug}-pagina-${zoomPage.index + 1}.png`
                  )
                }
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Scarica PNG</span>
              </UiButton>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
