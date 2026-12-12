import { Check, CreditCard, Sparkles } from 'lucide-react';
import { SITE_TEMPLATE } from '../config/siteTemplate.ts';
import {
  CREDIT_PACKAGES,
  type CreditPackageOption,
  type FakeDoorPackageId,
} from '../modules/fake-door/index.ts';
import { UiBadge, UiButton, UiCard, UiIcon } from './ui/index.ts';

export interface FakeDoorPackagesPickerProps {
  packages?: readonly CreditPackageOption[];
  selectedPackageId: FakeDoorPackageId;
  onSelectPackage: (packageId: FakeDoorPackageId) => void;
  onClickPay: (packageId: FakeDoorPackageId) => void;
  canProceed: boolean;
  preconditionReason?: string | null;
  isSubmitting?: boolean;
  errorMessage?: string | null;
}

export function FakeDoorPackagesPicker({
  packages = CREDIT_PACKAGES,
  selectedPackageId,
  onSelectPackage,
  onClickPay,
  canProceed,
  preconditionReason,
  isSubmitting = false,
  errorMessage,
}: FakeDoorPackagesPickerProps) {
  const copy = SITE_TEMPLATE.fakeDoor;
  const activePackage =
    packages.find((pkg) => pkg.id === selectedPackageId) ?? packages[0];

  return (
    <div className="space-y-3">
      <div className="space-y-1 text-left">
        <h3 className="text-sm font-black uppercase tracking-wide text-[var(--cs-ink)]">
          {copy.sectionHeading}
        </h3>
        <p className="text-xs font-medium text-[var(--cs-ink-muted)]">
          {copy.sectionHint}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label={copy.sectionHeading}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
      >
        {packages.map((pkg) => {
          const isSelected = pkg.id === activePackage.id;
          return (
            <button
              key={pkg.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectPackage(pkg.id)}
              className="cursor-pointer text-left rounded-[14px] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
            >
              <UiCard
                tone={isSelected ? 'yellow' : 'surface'}
                padding="compact"
                elevation={isSelected ? 'sm' : 'flat'}
                className="h-full transition-transform"
              >
                <div className="flex flex-col justify-between gap-2 h-full">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5 min-h-[22px]">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${
                            isSelected
                              ? 'border-[var(--cs-border)] bg-[var(--cs-ink)] text-[var(--cs-surface)]'
                              : 'border-[var(--cs-border)]/40 bg-[var(--cs-surface)]'
                          }`}
                        >
                          {isSelected ? (
                            <UiIcon
                              icon={Check}
                              size="xs"
                              className="h-2.5 w-2.5"
                            />
                          ) : null}
                        </span>
                        <span className="text-xs font-black uppercase tracking-wide text-[var(--cs-ink)] truncate">
                          {pkg.name}
                        </span>
                      </span>
                      {pkg.badge ? (
                        <UiBadge tone={isSelected ? 'white' : 'mint'} size="default">
                          <UiIcon icon={Sparkles} size="xs" />
                          <span>{pkg.badge}</span>
                        </UiBadge>
                      ) : null}
                    </div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-lg font-black text-[var(--cs-ink)]">
                        {pkg.credits} pagine
                      </span>
                      <span className="text-base font-black text-[var(--cs-ink)] font-mono-num">
                        {pkg.priceLabel}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[var(--cs-ink)]">
                      {pkg.unitPriceLabel}
                    </p>
                  </div>
                  <p className="text-[11px] font-medium text-[var(--cs-ink-muted)] leading-snug">
                    {pkg.description}
                  </p>
                </div>
              </UiCard>
            </button>
          );
        })}
      </div>

      <div className="space-y-2 pt-1">
        <UiButton
          type="button"
          variant="yellow"
          className="w-full justify-center"
          disabled={!canProceed || isSubmitting}
          loading={isSubmitting}
          onClick={() => onClickPay(activePackage.id)}
        >
          {!isSubmitting ? <UiIcon icon={CreditCard} size="sm" /> : null}
          <span>
            {isSubmitting
              ? copy.payButtonSubmitting
              : `${copy.payButtonPrefix} ${activePackage.priceLabel} (${activePackage.credits} pagine)`}
          </span>
        </UiButton>

        {!canProceed ? (
          <p className="text-xs font-medium text-[var(--cs-ink-muted)] text-center">
            {preconditionReason || copy.preconditionsNote}
          </p>
        ) : null}

        {errorMessage ? (
          <UiCard
            tone="danger"
            padding="compact"
            elevation="flat"
            role="alert"
            className="border-2 rounded-[10px] text-xs font-bold text-center"
          >
            {errorMessage}
          </UiCard>
        ) : null}
      </div>
    </div>
  );
}
