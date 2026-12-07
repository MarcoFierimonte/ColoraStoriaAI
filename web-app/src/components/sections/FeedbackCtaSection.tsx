import { useId, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { SITE_TEMPLATE } from '../../config/siteTemplate';
import { FeedbackForm } from '../FeedbackForm';
import { ModalDialog, UiBadge, UiButton, UiCard, UiIcon } from '../ui';

/**
 * Landing-page bottom CTA card opening a native modal with the shared anonymous feedback form.
 */
export function FeedbackCtaSection() {
  const { feedback } = SITE_TEMPLATE;
  const headingId = useId();
  const [open, setOpen] = useState(false);

  return (
    <section
      id={feedback.landingId}
      className="cs-sec scroll-mt-20"
      aria-labelledby={headingId}
    >
      <div className="cs-wrap">
        <UiCard
          padding="relaxed"
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1.5 max-w-2xl">
            <UiBadge tone="lavender">{feedback.landingBadge}</UiBadge>
            <h2 id={headingId} className="cs-text-h2">
              {feedback.landingTitle}
            </h2>
            <p className="text-sm sm:text-base text-[var(--cs-ink-muted)]">
              {feedback.landingSubtitle}
            </p>
          </div>

          <UiButton
            variant="yellow"
            size="compact"
            onClick={() => setOpen(true)}
            className="shrink-0"
          >
            <UiIcon icon={MessageSquarePlus} size="sm" />
            <span>{feedback.landingButtonCta}</span>
          </UiButton>
        </UiCard>
      </div>

      <ModalDialog
        open={open}
        title={feedback.modalTitle}
        titleAs="h1"
        closeLabel="Chiudi modulo feedback"
        onRequestClose={() => setOpen(false)}
      >
        {open ? (
          <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1">
            <FeedbackForm
              variant="landing_generic"
              autoFocusFirstField
              onClose={() => setOpen(false)}
            />
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
