import { useLayoutEffect, useRef, useState } from 'react';
import { ZoomIn } from 'lucide-react';
import type { ExampleTrioSlot } from '../../config/siteTemplate';

/** Shared `<symbol>` id rendered once by `ExamplesCarousel` (see `TransitionArrowSymbol`). */
export const TRANSITION_ARROW_SYMBOL_ID = 'cs-example-transition-arrow';

export const EXAMPLE_PHOTO_CAPTION = 'Foto originale';
export const EXAMPLE_DRAWING_CAPTION = 'Foto da colorare';

export interface ExampleTilePreview {
  label: string;
  src: string;
  alt: string;
}

export interface ExampleTrioProps {
  item: ExampleTrioSlot;
  priority?: 'lcp' | 'hidden-slide' | 'default';
  onTileClick?: (tile: ExampleTilePreview) => void;
}

/**
 * Inline SVG sprite with the playful curved "photo → drawing" arrow.
 * Render it once per page and reference it with `<use href>` in every slide.
 */
export function TransitionArrowSymbol() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: 'absolute', overflow: 'hidden' }}
    >
      <symbol id={TRANSITION_ARROW_SYMBOL_ID} viewBox="0 0 72 48">
        {/* Swooping hand-drawn style curve */}
        <path
          d="M14 4 C 2 18, 18 30, 34 26 S 52 30, 44 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Arrow head pointing down */}
        <path
          d="M35 37 L 44 44 L 50 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Little sparkle */}
        <path
          d="M60 8 L 62 14 L 68 16 L 62 18 L 60 24 L 58 18 L 52 16 L 58 14 Z"
          fill="var(--cs-yellow)"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="54" cy="30" r="2.2" fill="var(--cs-pink-strong)" />
      </symbol>
    </svg>
  );
}

function Caption({ children }: { children: string }) {
  return (
    <figcaption className="text-center text-xs font-extrabold uppercase tracking-wider text-[var(--cs-ink-muted)]">
      {children}
    </figcaption>
  );
}

interface ExampleImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  loading?: 'lazy';
  fetchPriority?: 'high' | 'low';
  aspectClassName: string;
  imgClassName: string;
  placeholderClassName?: string;
}

function ExampleImage({
  src,
  alt,
  width,
  height,
  loading,
  fetchPriority,
  aspectClassName,
  imgClassName,
  placeholderClassName = 'rounded-[8px]',
}: ExampleImageProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  return (
    <span
      className={`relative block w-full overflow-hidden ${aspectClassName} ${loaded ? 'bg-white' : ''}`}
    >
      {!loaded ? (
        <span
          aria-hidden="true"
          className={`cs-skeleton pointer-events-none absolute inset-0 ${placeholderClassName}`}
        />
      ) : null}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`relative block h-full w-full ${imgClassName}`}
      />
    </span>
  );
}

interface DrawingTileProps {
  src: string;
  alt: string;
  styleLabel?: string;
  showStyleLabel?: boolean;
  loading?: 'lazy';
  fetchPriority?: 'high' | 'low';
  width?: number;
  height?: number;
  onClick?: (tile: ExampleTilePreview) => void;
}

function DrawingTile({
  src,
  alt,
  styleLabel,
  showStyleLabel = false,
  loading,
  fetchPriority,
  width,
  height,
  onClick,
}: DrawingTileProps) {
  const tileCaption = styleLabel
    ? `${EXAMPLE_DRAWING_CAPTION} · ${styleLabel}`
    : EXAMPLE_DRAWING_CAPTION;
  const tileAriaLabel = styleLabel
    ? `Ingrandisci disegno ${styleLabel.toLowerCase()}`
    : `Ingrandisci ${EXAMPLE_DRAWING_CAPTION.toLowerCase()}`;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => onClick?.({ label: tileCaption, src, alt })}
        aria-label={tileAriaLabel}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-[14px] border-[3px] border-[var(--cs-border)] bg-white p-1.5 shadow-[5px_5px_0_var(--cs-border)] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
      >
        <ExampleImage
          key={src}
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={loading}
          fetchPriority={fetchPriority}
          aspectClassName="aspect-[3/4] rounded-[8px]"
          imgClassName="object-contain"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-2 inline-grid h-7 w-7 place-items-center rounded-[7px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)]/95 opacity-75 transition-opacity group-hover:opacity-100"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </span>
      </button>
      {showStyleLabel && styleLabel ? (
        <span className="mt-1.5 block text-center text-xs font-bold text-[var(--cs-ink-muted)]">
          {styleLabel}
        </span>
      ) : null}
    </div>
  );
}

/**
 * One example slide: "Foto originale" → curved arrow → "Foto da colorare".
 * Clean visual transition with concise Fedele/Creativa labels below side-by-side drawings.
 */
export function ExampleTrio({
  item,
  priority = 'default',
  onTileClick,
}: ExampleTrioProps) {
  const isHidden = priority === 'hidden-slide';
  const loading: 'lazy' | undefined = priority === 'lcp' ? undefined : 'lazy';
  const lowPriority: 'low' | undefined = isHidden ? 'low' : undefined;

  const drawings = [
    item.faithfulSrc
      ? {
          src: item.faithfulSrc,
          alt: item.faithfulAlt ?? 'Disegno da colorare fedele',
          styleLabel: item.faithfulLabel || 'Fedele',
        }
      : null,
    item.creativeSrc
      ? {
          src: item.creativeSrc,
          alt: item.creativeAlt ?? 'Disegno da colorare creativo',
          styleLabel: 'Creativa',
        }
      : null,
  ].filter(
    (d): d is { src: string; alt: string; styleLabel: string } => d !== null
  );

  const photoAlt = item.photoAlt ?? EXAMPLE_PHOTO_CAPTION;

  return (
    <div className="grid justify-items-center gap-1" aria-label={item.ariaLabel} role="group">
      {item.photoSrc ? (
        <figure className="m-0 grid w-full justify-items-center gap-1.5">
          <Caption>{EXAMPLE_PHOTO_CAPTION}</Caption>
          <button
            type="button"
            onClick={() =>
              onTileClick?.({
                label: EXAMPLE_PHOTO_CAPTION,
                src: item.photoSrc!,
                alt: photoAlt,
              })
            }
            aria-label={`Ingrandisci ${EXAMPLE_PHOTO_CAPTION.toLowerCase()}`}
            className="block w-[150px] sm:w-[188px] -rotate-2 cursor-zoom-in overflow-hidden rounded-[12px] border-[3px] border-[var(--cs-border)] bg-white p-1 shadow-[3px_3px_0_var(--cs-border)] transition-transform hover:rotate-0 focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
          >
            <ExampleImage
              key={item.photoSrc}
              src={item.photoSrc}
              alt={photoAlt}
              width={item.photoWidth ?? item.width}
              height={item.photoHeight ?? item.height}
              loading={loading}
              fetchPriority={lowPriority}
              aspectClassName="aspect-[4/3] rounded-[8px]"
              imgClassName="object-cover"
            />
          </button>
        </figure>
      ) : null}

      {item.photoSrc && drawings.length > 0 ? (
        <div aria-hidden="true" className="text-[var(--cs-ink)] translate-x-3">
          <svg width="60" height="40">
            <use href={`#${TRANSITION_ARROW_SYMBOL_ID}`} />
          </svg>
        </div>
      ) : null}

      {drawings.length > 0 ? (
        <figure className="m-0 grid w-full justify-items-center gap-1.5">
          <Caption>{EXAMPLE_DRAWING_CAPTION}</Caption>
          <div
            className={
              drawings.length > 1
                ? 'grid w-full grid-cols-2 gap-2.5 sm:gap-3.5'
                : 'w-full max-w-[250px] sm:max-w-[290px]'
            }
          >
            {drawings.map((drawing, idx) => (
              <DrawingTile
                key={drawing.src}
                src={drawing.src}
                alt={drawing.alt}
                styleLabel={drawing.styleLabel}
                showStyleLabel={drawings.length > 1}
                loading={loading}
                fetchPriority={
                  priority === 'lcp' && idx === 0 ? 'high' : lowPriority
                }
                width={item.drawingWidth ?? item.width}
                height={item.drawingHeight ?? item.height}
                onClick={onTileClick}
              />
            ))}
          </div>
        </figure>
      ) : null}
    </div>
  );
}
