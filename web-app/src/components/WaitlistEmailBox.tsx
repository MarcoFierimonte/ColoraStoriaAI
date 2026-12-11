import { useId, useState, type FormEvent } from 'react';
import { Bell, CheckCircle2 } from 'lucide-react';
import { SITE_TEMPLATE } from '../config/siteTemplate.ts';
import {
  fakeDoorApiClient,
  type FakeDoorPackageId,
  type FakeDoorWaitlistSource,
} from '../modules/fake-door/index.ts';
import { UiBadge, UiButton, UiCard, UiIcon, UiInput } from './ui/index.ts';

export interface WaitlistEmailBoxProps {
  selectedPackageId?: FakeDoorPackageId | null;
  source: FakeDoorWaitlistSource;
  utmSource?: string;
  compact?: boolean;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function WaitlistEmailBox({
  selectedPackageId,
  source,
  utmSource,
  compact = false,
}: WaitlistEmailBoxProps) {
  const headingId = useId();
  const emailId = useId();
  const hintId = useId();
  const errorId = useId();
  const consentId = useId();
  const statusId = useId();

  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [website, setWebsite] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    alreadySubscribed: boolean;
  } | null>(null);

  const copy = SITE_TEMPLATE.fakeDoor.waitlist;
  const trimmedEmail = email.trim();
  const hasValidFormat = SIMPLE_EMAIL_PATTERN.test(trimmedEmail);
  const showFieldError =
    (touched || submittedAttempt) && trimmedEmail.length > 0 && !hasValidFormat;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittedAttempt(true);
    setErrorMessage(null);

    if (!hasValidFormat) {
      setErrorMessage('Inserisci un indirizzo email valido (es. nome@esempio.it).');
      return;
    }
    if (!consentAccepted) {
      setErrorMessage(
        'Conferma la casella di consenso per ricevere la notifica al lancio.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fakeDoorApiClient.subscribeWaitlist({
        email: trimmedEmail,
        consentAccepted: true,
        selectedPackageId: selectedPackageId ?? undefined,
        source,
        utmSource,
        website,
      });
      setSuccessInfo({ alreadySubscribed: response.alreadySubscribed });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Impossibile salvare la tua email in questo momento.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (successInfo) {
    return (
      <UiCard
        tone="mint"
        padding={compact ? 'compact' : 'default'}
        elevation="sm"
        aria-labelledby={headingId}
      >
        <div id={statusId} role="status" aria-live="polite" className="flex items-start gap-2.5">
          <UiIcon icon={CheckCircle2} size="sm" className="shrink-0 mt-0.5" />
          <div className="space-y-1 text-left">
            <p id={headingId} className="text-sm font-black text-black">
              {successInfo.alreadySubscribed
                ? copy.alreadySubscribedBanner
                : copy.successBanner}
            </p>
            <p className="text-xs font-medium text-neutral-800">
              Nessuno spam: useremo il tuo indirizzo solo per avvisarti all’apertura dei pagamenti.
            </p>
          </div>
        </div>
      </UiCard>
    );
  }

  return (
    <UiCard
      tone="surface"
      padding={compact ? 'compact' : 'default'}
      elevation="flat"
      aria-labelledby={headingId}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-3 text-left">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <UiBadge tone="blue" size="default">
              <UiIcon icon={Bell} size="xs" />
              <span>Facoltativo</span>
            </UiBadge>
            <h3 id={headingId} className="text-base font-black text-black">
              {copy.title}
            </h3>
          </div>
          <p className="text-xs font-medium text-neutral-700">{copy.subtitle}</p>
        </div>

        {/* Honeypot field */}
        <div className="sr-only" aria-hidden="true">
          <label htmlFor={`${emailId}-website`}>Sito web</label>
          <input
            id={`${emailId}-website`}
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={emailId} className="block text-sm font-bold text-black">
            {copy.emailLabel}
          </label>
          <p id={hintId} className="text-xs font-medium text-neutral-600">
            {copy.emailFormatHint}
          </p>
          <UiInput
            id={emailId}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder={copy.emailPlaceholder}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            onBlur={() => setTouched(true)}
            aria-describedby={showFieldError || errorMessage ? `${hintId} ${errorId}` : hintId}
            aria-invalid={showFieldError ? 'true' : undefined}
            required
          />
          {showFieldError ? (
            <p className="text-xs font-bold text-red-700">
              Controlla il formato dell’indirizzo email.
            </p>
          ) : null}
        </div>

        <label
          htmlFor={consentId}
          className="flex items-start gap-2.5 text-xs font-medium text-neutral-800 cursor-pointer select-none"
        >
          <input
            id={consentId}
            type="checkbox"
            checked={consentAccepted}
            onChange={(e) => {
              setConsentAccepted(e.target.checked);
              if (errorMessage) setErrorMessage(null);
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-black cursor-pointer"
          />
          <span>
            {copy.consentLabel}{' '}
            <a
              href="/privacy"
              className="font-bold underline underline-offset-2 text-black"
            >
              Informativa privacy
            </a>
            .
          </span>
        </label>

        {errorMessage ? (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-bold text-red-700 bg-red-50 border-2 border-red-700 rounded-md px-2.5 py-1.5"
          >
            {errorMessage}
          </p>
        ) : null}

        <UiButton
          type="submit"
          variant="secondary"
          size="compact"
          loading={isSubmitting}
          disabled={isSubmitting}
        >
          {isSubmitting ? copy.submittingLabel : copy.submitLabel}
        </UiButton>
      </form>
    </UiCard>
  );
}
