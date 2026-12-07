import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SITE_TEMPLATE, type ExampleTrioSlot } from '../../config/siteTemplate';
import { ModalDialog } from '../ui';
import {
  ExampleTrio,
  EXAMPLE_DRAWING_CAPTION,
  EXAMPLE_PHOTO_CAPTION,
  TRANSITION_ARROW_SYMBOL_ID,
  TransitionArrowSymbol,
  type ExampleTilePreview,
} from './ExampleTrio';

interface PendingScrollTarget {
  index: number;
  startLeft: number;
}

export interface ExamplesCarouselProps {
  items?: readonly ExampleTrioSlot[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  loading?: boolean;
}

export function ExamplesCarousel({
  items: providedItems,
  activeIndex,
  onActiveIndexChange,
  loading = false,
}: ExamplesCarouselProps) {
  const { examplesGallery } = SITE_TEMPLATE;
  const items =
    providedItems && providedItems.length > 0
      ? providedItems
      : examplesGallery.items;

  const [settledAnnouncement, setSettledAnnouncement] = useState('');
  const [zoomedTile, setZoomedTile] = useState<ExampleTilePreview | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<PendingScrollTarget | null>(null);
  const lastSettledIndexRef = useRef(0);

  const commitSettledSlide = useCallback(
    (settledIdx: number) => {
      pendingScrollRef.current = null;
      onActiveIndexChange(settledIdx);
      if (settledIdx !== lastSettledIndexRef.current) {
        lastSettledIndexRef.current = settledIdx;
        setSettledAnnouncement(
          `Esempio ${settledIdx + 1} di ${items.length}`
        );
      }
    },
    [items, onActiveIndexChange]
  );

  const scrollToIndex = useCallback(
    (nextIndex: number) => {
      const wrapped = ((nextIndex % items.length) + items.length) % items.length;
      onActiveIndexChange(wrapped);

      const track = trackRef.current;
      if (!track || track.clientWidth <= 0) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const targetLeft = wrapped * track.clientWidth;

      if (prefersReducedMotion || Math.abs(track.scrollLeft - targetLeft) < 2) {
        if (Math.abs(track.scrollLeft - targetLeft) >= 2) {
          track.scrollTo({ left: targetLeft, behavior: 'auto' });
        }
        commitSettledSlide(wrapped);
        return;
      }

      pendingScrollRef.current = { index: wrapped, startLeft: track.scrollLeft };
      track.scrollTo({
        left: targetLeft,
        behavior: 'smooth',
      });
    },
    [commitSettledSlide, items.length, onActiveIndexChange]
  );

  useEffect(() => {
    if (loading) return;
    const track = trackRef.current;
    if (!track) return;

    const handleSettled = () => {
      if (track.clientWidth <= 0) return;

      const pending = pendingScrollRef.current;
      const rawIdx = Math.round(track.scrollLeft / track.clientWidth);
      const clampedIdx = Math.max(0, Math.min(items.length - 1, rawIdx));

      if (
        pending &&
        Math.abs(track.scrollLeft - pending.startLeft) < 2 &&
        clampedIdx !== pending.index
      ) {
        return;
      }

      commitSettledSlide(clampedIdx);
    };

    const supportsScrollEnd = 'onscrollend' in window;
    if (supportsScrollEnd) {
      track.addEventListener('scrollend', handleSettled);
      return () => {
        track.removeEventListener('scrollend', handleSettled);
      };
    }

    let debounceTimer: number | null = null;
    const onFallbackScroll = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(handleSettled, 150);
    };

    track.addEventListener('scroll', onFallbackScroll, { passive: true });
    return () => {
      track.removeEventListener('scroll', onFallbackScroll);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
    };
  }, [commitSettledSlide, items.length, loading]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const safeActiveIndex = Math.max(0, Math.min(items.length - 1, activeIndex));

  const stepSlide = (delta: number) => {
    const baseIndex = pendingScrollRef.current?.index ?? safeActiveIndex;
    scrollToIndex(baseIndex + delta);
  };

  const handleScroll = () => {
    if (pendingScrollRef.current !== null) return;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }

    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      const track = trackRef.current;
      if (!track || track.clientWidth <= 0) return;

      const rawIdx = Math.round(track.scrollLeft / track.clientWidth);
      const clampedIdx = Math.max(0, Math.min(items.length - 1, rawIdx));
      if (clampedIdx !== safeActiveIndex) {
        onActiveIndexChange(clampedIdx);
      }
    });
  };

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepSlide(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepSlide(-1);
    }
  };

  if (loading) {
    return (
      <section
        id={examplesGallery.id}
        className="min-w-0 w-full max-w-[540px] justify-self-center space-y-2.5 scroll-mt-20"
        aria-label={examplesGallery.title}
        aria-busy="true"
      >
        <TransitionArrowSymbol />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
            {examplesGallery.title}
          </span>
          <span
            aria-hidden="true"
            className="cs-skeleton inline-block h-5 w-11 shrink-0 rounded-[6px]"
          />
        </div>

        <div className="cs-carousel-track rounded-[12px]" aria-hidden="true">
          <div className="cs-carousel-slide">
            <div className="grid justify-items-center gap-1">
              <figure className="m-0 grid w-full justify-items-center gap-1.5">
                <figcaption className="text-center text-xs font-extrabold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                  {EXAMPLE_PHOTO_CAPTION}
                </figcaption>
                <div className="block w-[150px] sm:w-[188px] -rotate-2 overflow-hidden rounded-[12px] border-[3px] border-[var(--cs-border)] bg-white p-1 shadow-[3px_3px_0_var(--cs-border)]">
                  <div className="cs-skeleton block w-full aspect-[4/3] rounded-[8px]" />
                </div>
              </figure>

              <div aria-hidden="true" className="text-[var(--cs-ink)] translate-x-3">
                <svg width="60" height="40">
                  <use href={`#${TRANSITION_ARROW_SYMBOL_ID}`} />
                </svg>
              </div>

              <figure className="m-0 grid w-full justify-items-center gap-1.5">
                <figcaption className="text-center text-xs font-extrabold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                  {EXAMPLE_DRAWING_CAPTION}
                </figcaption>
                <div className="grid w-full grid-cols-2 gap-2.5 sm:gap-3.5">
                  <div className="block w-full overflow-hidden rounded-[14px] border-[3px] border-[var(--cs-border)] bg-white p-1.5 shadow-[5px_5px_0_var(--cs-border)]">
                    <div className="cs-skeleton block w-full aspect-[3/4] rounded-[8px]" />
                  </div>
                  <div className="block w-full overflow-hidden rounded-[14px] border-[3px] border-[var(--cs-border)] bg-white p-1.5 shadow-[5px_5px_0_var(--cs-border)]">
                    <div className="cs-skeleton block w-full aspect-[3/4] rounded-[8px]" />
                  </div>
                </div>
              </figure>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            disabled
            className="cs-carousel-nav"
            aria-label={examplesGallery.prevLabel}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div aria-hidden="true" className="flex min-h-[28px] items-center gap-2">
            <span className="cs-skeleton inline-block h-3 w-7 rounded-full" />
            <span className="cs-skeleton inline-block h-3 w-3 rounded-full" />
            <span className="cs-skeleton inline-block h-3 w-3 rounded-full" />
            <span className="cs-skeleton inline-block h-3 w-3 rounded-full" />
          </div>

          <button
            type="button"
            disabled
            className="cs-carousel-nav"
            aria-label={examplesGallery.nextLabel}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p
          aria-hidden="true"
          className="flex min-h-4 items-center justify-center"
        >
          <span className="cs-skeleton inline-block h-3.5 w-56 max-w-full rounded-[6px]" />
        </p>
      </section>
    );
  }

  return (
    <section
      id={examplesGallery.id}
      className="min-w-0 w-full max-w-[540px] justify-self-center space-y-2.5 scroll-mt-20"
      aria-roledescription="carousel"
      aria-label={examplesGallery.title}
    >
      <TransitionArrowSymbol />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
          {examplesGallery.title}
        </span>
        <span className="font-mono-num shrink-0 text-sm font-bold text-[var(--cs-ink-muted)]">
          {safeActiveIndex + 1} / {items.length}
        </span>
      </div>

      <div
        ref={trackRef}
        onScroll={handleScroll}
        onKeyDown={handleTrackKeyDown}
        tabIndex={0}
        role="group"
        className="cs-carousel-track rounded-[12px] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
        aria-label={`Galleria scorrevole di ${items.length} esempi reali`}
      >
        {items.map((item, index) => (
          <div
            key={item.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} di ${items.length}`}
            className="cs-carousel-slide"
          >
            <ExampleTrio
              item={item}
              priority={index === 0 ? 'lcp' : 'hidden-slide'}
              onTileClick={setZoomedTile}
            />
          </div>
        ))}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {settledAnnouncement}
      </p>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          className="cs-carousel-nav"
          aria-label={examplesGallery.prevLabel}
          onClick={() => stepSlide(-1)}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <nav
          aria-label="Scegli un esempio"
          className="flex items-center gap-0.5 sm:gap-1"
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className="cs-carousel-dot"
              aria-label={`Mostra esempio ${index + 1}`}
              aria-current={index === safeActiveIndex ? 'true' : undefined}
              onClick={() => scrollToIndex(index)}
            />
          ))}
        </nav>

        <button
          type="button"
          className="cs-carousel-nav"
          aria-label={examplesGallery.nextLabel}
          onClick={() => stepSlide(1)}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <p className="text-center text-xs font-medium text-[var(--cs-ink-muted)]">
        {items.length === 6
          ? examplesGallery.sliderHint
          : `Scorri di lato per tutti i ${items.length} esempi · Tocca per ingrandire`}
      </p>

      <ModalDialog
        open={zoomedTile !== null}
        size="examples"
        title={zoomedTile?.label ?? examplesGallery.title}
        closeLabel={examplesGallery.zoomCloseLabel}
        onRequestClose={() => setZoomedTile(null)}
      >
        {zoomedTile ? (
          <div className="space-y-3 px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1">
            <img
              src={zoomedTile.src}
              alt={zoomedTile.alt}
              className="mx-auto max-h-[75dvh] w-auto max-w-full rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white"
            />
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
