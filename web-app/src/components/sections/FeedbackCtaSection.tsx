import { useId, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { SITE_TEMPLATE } from '../../config/siteTemplate';
import { FeedbackForm } from '../FeedbackForm';
import { ModalDialog, UiBadge, UiButton, UiCard } from '../ui';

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
        <UiCard className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between !p-5 sm:!p-6">
          <div className="space-y-1.5 max-w-2xl">
            <UiBadge tone="lavender">{feedback.landingBadge}</UiBadge>
            <h2
              id={headingId}
              className="text-[1.45rem] sm:text-[1.7rem] font-bold leading-[1.12] tracking-[-0.02em]"
            >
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
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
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
