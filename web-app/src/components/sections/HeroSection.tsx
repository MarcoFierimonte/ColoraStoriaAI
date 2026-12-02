import type { RefObject } from 'react';
import {
  Mountain,
  PawPrint,
  Puzzle,
  ShieldCheck,
  Ticket,
  User,
} from 'lucide-react';
import {
  SITE_TEMPLATE,
  type CategoryTagItem,
  type ExampleTrioSlot,
} from '../../config/siteTemplate';
import type { AccessSessionResponse } from '../../modules/beta-access';
import { UiBadge } from '../ui';
import { ExamplesCarousel } from './ExamplesCarousel';

const TAG_BG_CLASSES: Record<CategoryTagItem['tone'], string> = {
  yellow: 'bg-[var(--cs-yellow)]',
  pink: 'bg-[var(--cs-pink)]',
  mint: 'bg-[var(--cs-mint)]',
  lavender: 'bg-[var(--cs-lavender)]',
};

function renderCategoryIcon(tone: CategoryTagItem['tone']) {
  switch (tone) {
    case 'yellow':
      return <PawPrint className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'pink':
      return <Puzzle className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'mint':
      return <Mountain className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'lavender':
      return <User className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export interface HeroSectionProps {
  isAdmin: boolean;
  accessSession: AccessSessionResponse | null;
  examplesItems?: readonly ExampleTrioSlot[];
  activeSlideIndex: number;
  activeCategoryLabel?: string;
  carouselScrollRequest: { index: number; seq: number } | null;
  carouselSectionRef: RefObject<HTMLElement | null>;
  onActiveSlideChange: (index: number) => void;
  onSelectCategory: (label: string) => void;
}

export function HeroSection({
  isAdmin,
  accessSession,
  examplesItems,
  activeSlideIndex,
  activeCategoryLabel,
  carouselScrollRequest,
  carouselSectionRef,
  onActiveSlideChange,
  onSelectCategory,
}: HeroSectionProps) {
  const { hero, categories, creator } = SITE_TEMPLATE;
  const activeInvite =
    accessSession?.accessSource === 'invite' ? accessSession.invite : null;

  return (
    <div className="cs-wrap">
      <section className="cs-hero">
        <div className="min-w-0">
          {isAdmin ? (
            <div className="mb-2.5">
              <UiBadge
                tone="mint"
                className="inline-flex items-center gap-1.5 !py-1 !px-2.5"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin</span>
              </UiBadge>
            </div>
          ) : activeInvite ? (
            <div className="mb-2.5">
              <UiBadge
                tone="mint"
                className="inline-flex items-center gap-1.5 font-mono-num !py-1 !px-2.5"
              >
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Invito: {activeInvite.label} ·{' '}
                  {activeInvite.remainingGenerations}/
                  {activeInvite.maxGenerations}
                </span>
              </UiBadge>
            </div>
          ) : accessSession?.inviteRequired ? (
            <div className="mb-2.5">
              <UiBadge
                tone="yellow"
                className="inline-flex items-center gap-1.5 !py-1 !px-2.5"
              >
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{creator.inviteGateTitle}</span>
              </UiBadge>
            </div>
          ) : null}

          <h1 className="text-[clamp(1.85rem,7.8vw,3.5rem)] font-bold leading-[1.03] tracking-[-0.03em]">
            {hero.titleStart}
            <span className="cs-mk">{hero.titleHighlight}</span>
          </h1>
          <p className="mt-3 sm:mt-4 max-w-[40ch] text-[1rem] sm:text-[1.08rem] leading-snug">
            <strong className="font-bold">{categories.title}</strong>{' '}
            {hero.subtitle}
          </p>

          <div
            role="group"
            aria-label={categories.title}
            className="mt-3.5 flex flex-wrap gap-2"
          >
            {categories.tags.map((tag) => {
              const isSelected = activeCategoryLabel === tag.label;
              return (
                <button
                  key={tag.label}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectCategory(tag.label)}
                  className={`cs-cat-btn ${TAG_BG_CLASSES[tag.tone]}`}
                >
                  {renderCategoryIcon(tag.tone)}
                  <span>{tag.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-xs sm:text-[0.85rem] text-[var(--cs-ink-muted)]">
            {categories.note}
          </p>
        </div>

        <ExamplesCarousel
          items={examplesItems}
          activeIndex={activeSlideIndex}
          scrollRequest={carouselScrollRequest}
          sectionRef={carouselSectionRef}
          onActiveIndexChange={onActiveSlideChange}
        />
      </section>
    </div>
  );
}
