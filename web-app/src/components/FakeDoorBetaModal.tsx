import { Sparkles, Wand2 } from 'lucide-react';
import { SITE_TEMPLATE } from '../config/siteTemplate.ts';
import { ModalDialog, UiBadge, UiButton, UiCard, UiIcon } from './ui/index.ts';

export interface FakeDoorBetaModalProps {
  open: boolean;
  onConfirmGenerate: () => void;
  onRequestClose: () => void;
}

export function FakeDoorBetaModal({
  open,
  onConfirmGenerate,
  onRequestClose,
}: FakeDoorBetaModalProps) {
  const copy = SITE_TEMPLATE.fakeDoor.betaModal;

  return (
    <ModalDialog
      open={open}
      title={copy.title}
      titleAs="h1"
      closedByMode="closerequest"
      closeLabel="Chiudi finestra prova beta"
      onRequestClose={onRequestClose}
    >
      {open ? (
        <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1 space-y-4 text-left">
          <div className="space-y-2">
            <UiBadge tone="yellow" size="md">
              <UiIcon icon={Sparkles} size="xs" />
              <span>{copy.badge}</span>
            </UiBadge>
            <p className="text-sm font-semibold text-[var(--cs-ink)] leading-relaxed">
              {copy.lead}
            </p>
          </div>

          <UiCard tone="mint" padding="compact" elevation="sm">
            <p className="text-sm font-black text-[var(--cs-ink)] leading-relaxed">
              {copy.giftHighlight}
            </p>
          </UiCard>

          <p className="text-xs font-medium text-[var(--cs-ink-muted)] leading-relaxed">
            {copy.feedbackHint}
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <UiButton
              type="button"
              variant="yellow"
              autoFocus
              onClick={onConfirmGenerate}
              className="flex-1 justify-center"
            >
              <UiIcon icon={Wand2} size="sm" />
              <span>{copy.ctaGenerate}</span>
            </UiButton>
            <UiButton
              type="button"
              variant="secondary"
              size="compact"
              onClick={onRequestClose}
            >
              {copy.ctaDismiss}
            </UiButton>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
