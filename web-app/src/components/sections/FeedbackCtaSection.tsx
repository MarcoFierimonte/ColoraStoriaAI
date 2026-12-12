import { useEffect, useId, useRef, useState } from 'react';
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
  const discardHintId = useId();
  const [open, setOpen] = useState(false);
  const [isFormDirty, setIsFormDirty] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const keepWritingBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (showDiscardConfirm) {
      keepWritingBtnRef.current?.focus();
    }
  }, [showDiscardConfirm]);

  const closeImmediately = () => {
    setOpen(false);
    setIsFormDirty(false);
    setShowDiscardConfirm(false);
  };

  const handleRequestClose = () => {
    if (isFormDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    closeImmediately();
  };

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
        closedByMode={isFormDirty ? 'none' : 'any'}
        closeLabel="Chiudi modulo feedback"
        onRequestClose={handleRequestClose}
        onBlockedDismiss={() => setShowDiscardConfirm(true)}
      >
        {open ? (
          <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1 space-y-3">
            {showDiscardConfirm ? (
              <UiCard
                tone="yellow"
                padding="compact"
                elevation="flat"
                className="border-2 rounded-[10px] space-y-2.5"
                role="alert"
              >
                <p
                  id={discardHintId}
                  className="text-xs sm:text-sm font-bold text-[var(--cs-ink)] leading-snug"
                >
                  Hai del testo non ancora inviato. Vuoi continuare a scrivere o chiudere e scartarlo?
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <UiButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={closeImmediately}
                  >
                    Scarta e chiudi
                  </UiButton>
                  <button
                    ref={keepWritingBtnRef}
                    type="button"
                    aria-describedby={discardHintId}
                    onClick={() => setShowDiscardConfirm(false)}
                    className="cs-btn cs-btn-mint cs-btn-sm"
                  >
                    Continua a scrivere
                  </button>
                </div>
              </UiCard>
            ) : null}

            <FeedbackForm
              variant="landing_generic"
              autoFocusFirstField
              onDirtyChange={(dirty) => {
                setIsFormDirty(dirty);
                if (!dirty) {
                  setShowDiscardConfirm(false);
                }
              }}
              onClose={handleRequestClose}
            />
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
