import { CreditCard, Sparkles } from 'lucide-react';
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
        <h3 className="text-sm font-black uppercase tracking-wide text-black">
          {copy.sectionHeading}
        </h3>
        <p className="text-xs font-medium text-neutral-700">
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
              className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black rounded-lg"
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
                      <span className="text-xs font-black uppercase tracking-wide text-black">
                        {pkg.name}
                      </span>
                      {pkg.badge ? (
                        <UiBadge tone={isSelected ? 'white' : 'mint'} size="default">
                          <UiIcon icon={Sparkles} size="xs" />
                          <span>{pkg.badge}</span>
                        </UiBadge>
                      ) : null}
                    </div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-lg font-black text-black">
                        {pkg.credits} pagine
                      </span>
                      <span className="text-base font-black text-black">
                        {pkg.priceLabel}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-neutral-800">
                      {pkg.unitPriceLabel}
                    </p>
                  </div>
                  <p className="text-[11px] font-medium text-neutral-700 leading-snug">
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
          <UiIcon icon={CreditCard} size="sm" />
          <span>
            {isSubmitting
              ? copy.payButtonSubmitting
              : `${copy.payButtonPrefix} ${activePackage.priceLabel} (${activePackage.credits} pagine)`}
          </span>
        </UiButton>

        {!canProceed ? (
          <p className="text-xs font-medium text-neutral-700 text-center">
            {preconditionReason || copy.preconditionsNote}
          </p>
        ) : null}

        {errorMessage ? (
          <p
            role="alert"
            className="text-xs font-bold text-red-700 bg-red-50 border-2 border-red-700 rounded-md px-3 py-2 text-center"
          >
            {errorMessage}
          </p>
        ) : null}
      </div>
    </div>
  );
}
