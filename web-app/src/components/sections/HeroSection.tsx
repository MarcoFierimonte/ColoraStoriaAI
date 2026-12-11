import {
  Mountain,
  PawPrint,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
} from 'lucide-react';
import {
  SITE_TEMPLATE,
  type CategoryTagItem,
  type ExampleTrioSlot,
} from '../../config/siteTemplate';
import type { AccessSessionResponse } from '../../modules/beta-access';
import { UiBadge, UiIcon } from '../ui';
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
      return <UiIcon icon={PawPrint} size="sm" />;
    case 'pink':
      return <UiIcon icon={Puzzle} size="sm" />;
    case 'mint':
      return <UiIcon icon={Mountain} size="sm" />;
    case 'lavender':
      return <UiIcon icon={User} size="sm" />;
  }
}

export interface HeroSectionProps {
  isAdmin: boolean;
  accessSession: AccessSessionResponse | null;
  examplesItems?: readonly ExampleTrioSlot[];
  isExamplesLoading?: boolean;
  activeSlideIndex: number;
  onActiveSlideChange: (index: number) => void;
}

export function HeroSection({
  isAdmin,
  accessSession,
  examplesItems,
  isExamplesLoading = false,
  activeSlideIndex,
  onActiveSlideChange,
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
              <UiBadge tone="mint" size="md">
                <UiIcon icon={ShieldCheck} size="xs" />
                <span>Admin</span>
              </UiBadge>
            </div>
          ) : activeInvite ? (
            <div className="mb-2.5">
              <UiBadge tone="mint" size="md" className="font-mono-num">
                <UiIcon icon={Ticket} size="xs" />
                <span>
                  Invito: {activeInvite.label} ·{' '}
                  {activeInvite.remainingGenerations}/
                  {activeInvite.maxGenerations}
                </span>
              </UiBadge>
            </div>
          ) : accessSession?.fakeDoorEnabled ? (
            <div className="mb-2.5">
              <UiBadge
                tone={
                  accessSession.fakeDoorTrial?.status === 'exhausted'
                    ? 'yellow'
                    : 'mint'
                }
                size="md"
              >
                <UiIcon icon={Sparkles} size="xs" />
                <span>
                  {accessSession.fakeDoorTrial?.status === 'exhausted'
                    ? SITE_TEMPLATE.fakeDoor.heroExhaustedPillLabel
                    : SITE_TEMPLATE.fakeDoor.heroPillLabel}
                </span>
              </UiBadge>
            </div>
          ) : accessSession?.inviteRequired ? (
            <div className="mb-2.5">
              <UiBadge tone="yellow" size="md">
                <UiIcon icon={Ticket} size="xs" />
                <span>{creator.inviteGateTitle}</span>
              </UiBadge>
            </div>
          ) : null}

          <h1 className="cs-text-display">
            {hero.titleStart}
            <span className="cs-mk">{hero.titleHighlight}</span>
          </h1>
          <p className="mt-3 sm:mt-4 max-w-[40ch] text-[1rem] sm:text-[1.08rem] leading-snug">
            <strong className="font-bold">{categories.title}</strong>{' '}
            {hero.subtitle}
          </p>

          <ul
            aria-label={categories.title}
            className="mt-3.5 flex flex-wrap gap-2 list-none p-0 m-0"
          >
            {categories.tags.map((tag) => (
              <li
                key={tag.label}
                className={`cs-cat-pill ${TAG_BG_CLASSES[tag.tone]}`}
              >
                {renderCategoryIcon(tag.tone)}
                <span>{tag.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <ExamplesCarousel
          items={examplesItems}
          loading={isExamplesLoading}
          activeIndex={activeSlideIndex}
          onActiveIndexChange={onActiveSlideChange}
        />
      </section>
    </div>
  );
}
