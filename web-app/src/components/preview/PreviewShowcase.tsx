import { useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, ZoomIn } from 'lucide-react';
import type { ExampleTrioSlot } from '../../config/siteTemplate';
import { ModalDialog } from '../ui';
import { PREVIEW_COPY } from './previewCopy';

interface ZoomedAsset {
  label: string;
  src: string;
  alt: string;
}

export interface PreviewShowcaseProps {
  items: readonly ExampleTrioSlot[];
}

export function PreviewShowcase({ items }: PreviewShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedStyle, setSelectedStyle] = useState<'faithful' | 'creative'>(
    'faithful'
  );
  const [zoomed, setZoomed] = useState<ZoomedAsset | null>(null);

  if (items.length === 0) {
    return null;
  }

  const safeIndex = Math.max(0, Math.min(items.length - 1, activeIndex));
  const item = items[safeIndex]!;

  const hasFaithful = Boolean(item.faithfulSrc);
  const hasCreative = Boolean(item.creativeSrc);
  const showStyleToggle = hasFaithful && hasCreative;

  const effectiveStyle: 'faithful' | 'creative' =
    selectedStyle === 'creative' && hasCreative
      ? 'creative'
      : hasFaithful
        ? 'faithful'
        : 'creative';

  const activeDrawingSrc =
    effectiveStyle === 'creative' ? item.creativeSrc : item.faithfulSrc;
  const activeDrawingAlt =
    effectiveStyle === 'creative'
      ? item.creativeAlt ?? 'Pagina da colorare creativa'
      : item.faithfulAlt ?? 'Pagina da colorare fedele';
  const creativeLabel = item.creativeThemeLabel
    ? `${PREVIEW_COPY.showcase.creativeToggleLabel} · ${item.creativeThemeLabel}`
    : PREVIEW_COPY.showcase.creativeToggleLabel;

  const stepIndex = (delta: number) => {
    setActiveIndex(
      (prev) => ((prev + delta) % items.length + items.length) % items.length
    );
  };

  return (
    <section
      className="cs-p-showcase-card min-w-0 w-full space-y-3"
      aria-label="Esempio interattivo prima e dopo"
    >
      {/* Top Stage: Polaroid Photo -> Arrow -> Style Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {item.photoSrc ? (
            <button
              type="button"
              onClick={() =>
                setZoomed({
                  label: `${PREVIEW_COPY.showcase.photoLabel}${
                    item.title ? ` · ${item.title}` : ''
                  }`,
                  src: item.photoSrc!,
                  alt: item.photoAlt ?? 'Foto originale',
                })
              }
              aria-label={`Ingrandisci foto originale${
                item.title ? `: ${item.title}` : ''
              }`}
              className="cs-p-polaroid group shrink-0"
            >
              <img
                src={item.photoSrc}
                alt={item.photoAlt ?? 'Foto originale'}
                width={item.photoWidth ?? 960}
                height={item.photoHeight ?? 720}
                decoding="async"
                className="block w-full aspect-[4/3] rounded-[6px] object-cover"
              />
              <span className="mt-1 flex items-center justify-between px-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cs-p-muted)]">
                <span>{PREVIEW_COPY.showcase.photoLabel}</span>
                <ZoomIn
                  className="cs-p-zoom-pill h-3 w-3 text-[var(--cs-p-ink)]"
                  aria-hidden="true"
                />
              </span>
            </button>
          ) : null}

          {item.photoSrc && activeDrawingSrc ? (
            <svg
              width="38"
              height="26"
              viewBox="0 0 38 26"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-[var(--cs-p-ink)]"
            >
              <path
                d="M3 16 C 12 6, 22 6, 33 14"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M27 8 L 34 15 L 25 18"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </div>

        {showStyleToggle ? (
          <div
            role="group"
            aria-label="Stile dell'esempio"
            className="cs-p-segmented"
          >
            <button
              type="button"
              aria-pressed={effectiveStyle === 'faithful'}
              onClick={() => setSelectedStyle('faithful')}
              className="cs-p-segmented-btn"
            >
              <span>{PREVIEW_COPY.showcase.faithfulToggleLabel}</span>
            </button>
            <button
              type="button"
              aria-pressed={effectiveStyle === 'creative'}
              onClick={() => setSelectedStyle('creative')}
              className="cs-p-segmented-btn"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{creativeLabel}</span>
            </button>
          </div>
        ) : (
          <span className="rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-2.5 py-1 text-xs font-bold">
            {PREVIEW_COPY.showcase.drawingLabel}
          </span>
        )}
      </div>

      {/* Main Centerpiece: Single Large A4 Sheet */}
      {activeDrawingSrc ? (
        <div className="cs-p-sheet-stack mx-auto max-w-[360px] lg:max-w-[390px]">
          <button
            type="button"
            onClick={() =>
              setZoomed({
                label: showStyleToggle
                  ? effectiveStyle === 'creative'
                    ? creativeLabel
                    : PREVIEW_COPY.showcase.faithfulToggleLabel
                  : PREVIEW_COPY.showcase.drawingLabel,
                src: activeDrawingSrc,
                alt: activeDrawingAlt,
              })
            }
            aria-label="Ingrandisci la pagina da colorare"
            className="cs-p-sheet-btn"
          >
            <img
              src={activeDrawingSrc}
              alt={activeDrawingAlt}
              width={item.drawingWidth ?? 720}
              height={item.drawingHeight ?? 960}
              fetchPriority={safeIndex === 0 ? 'high' : undefined}
              decoding="async"
              className="block w-full aspect-[3/4] rounded-[8px] bg-white object-contain"
            />
            <span
              aria-hidden="true"
              className="cs-p-zoom-pill absolute right-3.5 bottom-3.5 inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-bg)] px-2 py-1 text-[11px] font-bold text-[var(--cs-p-ink)] shadow-[2px_2px_0_var(--cs-p-border)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
              <span>Ingrandisci</span>
            </span>
          </button>
        </div>
      ) : null}

      {/* Bottom Picker Strip: Direct Photo Thumbnails */}
      {items.length > 1 ? (
        <div className="flex items-center gap-2 pt-0.5">
          {items.length > 6 ? (
            <button
              type="button"
              onClick={() => stepIndex(-1)}
              aria-label="Esempio precedente"
              className="cs-p-btn-ghost !min-h-[40px] !px-2 shrink-0"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}

          <div
            role="group"
            aria-label={PREVIEW_COPY.showcase.thumbsLabel}
            className="cs-p-thumb-strip flex-1 justify-start sm:justify-center"
          >
            {items.map((thumb, idx) => {
              const isSelected = idx === safeIndex;
              const thumbLabel = thumb.title ?? `Esempio ${idx + 1}`;
              return (
                <button
                  key={thumb.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`Mostra esempio ${thumbLabel}`}
                  title={thumbLabel}
                  onClick={() => setActiveIndex(idx)}
                  className="cs-p-thumb-btn"
                >
                  {thumb.photoSrc ? (
                    <img
                      src={thumb.photoSrc}
                      alt=""
                      width={96}
                      height={72}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full rounded-[7px] object-cover"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-[11px] font-bold font-mono-num">
                      {idx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {items.length > 6 ? (
            <button
              type="button"
              onClick={() => stepIndex(1)}
              aria-label="Esempio successivo"
              className="cs-p-btn-ghost !min-h-[40px] !px-2 shrink-0"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      <ModalDialog
        open={zoomed !== null}
        size="examples"
        title={zoomed?.label ?? PREVIEW_COPY.showcase.drawingLabel}
        closeLabel={PREVIEW_COPY.showcase.zoomCloseLabel}
        onRequestClose={() => setZoomed(null)}
      >
        {zoomed ? (
          <div className="space-y-3 px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1">
            <img
              src={zoomed.src}
              alt={zoomed.alt}
              className="mx-auto max-h-[75dvh] w-auto max-w-full rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white"
            />
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
