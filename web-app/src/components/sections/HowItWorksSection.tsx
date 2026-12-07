import { FileDown, Sparkles, Upload } from 'lucide-react';
import { SITE_TEMPLATE } from '../../config/siteTemplate';
import { UiCard, UiIcon } from '../ui';

const STEP_ICONS = [Upload, Sparkles, FileDown] as const;

export function HowItWorksSection() {
  const { howItWorks } = SITE_TEMPLATE;

  return (
    <section
      id="come-funziona"
      className="cs-sec cs-sec-compact scroll-mt-16"
    >
      <div className="cs-wrap">
        <h2 className="cs-text-h2 mb-3">{howItWorks.title}</h2>
        <div className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
          {howItWorks.steps.map((step, idx) => {
            const Icon = STEP_ICONS[idx] ?? Sparkles;
            return (
              <UiCard
                key={step.number}
                padding="compact"
                elevation="sm"
                className="flex items-start gap-2.5"
              >
                <span className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-full border-[2.5px] border-[var(--cs-border)] bg-[var(--cs-lavender)] text-sm font-bold">
                  {step.number}
                </span>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-1.5 text-[0.98rem] font-bold leading-tight">
                    <UiIcon icon={Icon} size="sm" />
                    <span>{step.title}</span>
                  </h3>
                  <p className="mt-0.5 text-xs sm:text-[0.84rem] leading-snug text-[var(--cs-ink-muted)]">
                    {step.description}
                  </p>
                </div>
              </UiCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}
