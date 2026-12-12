import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Send, Star } from 'lucide-react';
import {
  FEEDBACK_COMMENT_MAX_LENGTH,
  FEEDBACK_GENERAL_MAX_LENGTH,
  FEEDBACK_MAX_RATING,
  FEEDBACK_MIN_RATING,
} from '../../../shared/config';
import {
  submitFeedbackApi,
  type FeedbackGenerationContext,
  type FeedbackSource,
  type SubmitFeedbackResponse,
} from '../modules/feedback';
import { UiButton, UiCard, UiIcon, UiTextarea } from './ui';

const RATING_LABELS: Record<number, string> = {
  1: 'Da migliorare',
  2: 'Così così',
  3: 'Buona',
  4: 'Molto bella',
  5: 'Perfetta!',
};

const RATING_VALUES = [1, 2, 3, 4, 5] as const;

export interface FeedbackFormProps {
  variant: FeedbackSource;
  generationContext?: FeedbackGenerationContext | null;
  autoFocusFirstField?: boolean;
  headingId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  onSubmitted?: (res: SubmitFeedbackResponse) => void;
  onClose?: () => void;
}

type ValidationTarget = 'rating' | 'photoComment' | 'generalFeedback';

/**
 * Shared anonymous feedback form used inline post-generation and inside the landing feedback dialog.
 */
export function FeedbackForm({
  variant,
  generationContext = null,
  autoFocusFirstField = false,
  headingId,
  onDirtyChange,
  onSubmitted,
  onClose,
}: FeedbackFormProps) {
  const formId = useId();
  const ratingGroupId = `${formId}-rating`;
  const ratingHintId = `${formId}-rating-hint`;
  const photoCommentId = `${formId}-photo-comment`;
  const photoCommentHintId = `${formId}-photo-comment-hint`;
  const generalId = `${formId}-general`;
  const generalCountId = `${formId}-general-count`;
  const errorId = `${formId}-error`;

  const [photoRating, setPhotoRating] = useState<number | null>(null);
  const [photoComment, setPhotoComment] = useState('');
  const [generalFeedback, setGeneralFeedback] = useState('');
  const [website, setWebsite] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [invalidTarget, setInvalidTarget] = useState<ValidationTarget | null>(
    null
  );
  const [submittedResponse, setSubmittedResponse] =
    useState<SubmitFeedbackResponse | null>(null);

  const firstRadioRef = useRef<HTMLInputElement | null>(null);
  const photoCommentRef = useRef<HTMLTextAreaElement | null>(null);
  const generalTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isDirty =
    !submittedResponse &&
    (variant === 'landing_generic'
      ? generalFeedback.trim().length > 0
      : photoRating !== null ||
        photoComment.trim().length > 0 ||
        generalFeedback.trim().length > 0);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const clearValidationError = () => {
    if (errorMsg) setErrorMsg(null);
    if (invalidTarget) setInvalidTarget(null);
  };

  const resetFormForAnother = () => {
    setPhotoRating(null);
    setPhotoComment('');
    setGeneralFeedback('');
    setWebsite('');
    setErrorMsg(null);
    setInvalidTarget(null);
    setSubmittedResponse(null);
  };

  const focusTarget = (target: ValidationTarget) => {
    if (target === 'rating') {
      firstRadioRef.current?.focus();
    } else if (target === 'photoComment') {
      photoCommentRef.current?.focus();
    } else {
      generalTextareaRef.current?.focus();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedComment = photoComment.trim();
    const trimmedGeneral = generalFeedback.trim();

    if (variant === 'landing_generic') {
      if (!trimmedGeneral) {
        setErrorMsg('Scrivi il tuo feedback prima di inviare.');
        setInvalidTarget('generalFeedback');
        focusTarget('generalFeedback');
        return;
      }
      if (trimmedGeneral.length > FEEDBACK_GENERAL_MAX_LENGTH) {
        setErrorMsg(
          `Il feedback generico può contenere al massimo ${FEEDBACK_GENERAL_MAX_LENGTH} caratteri.`
        );
        setInvalidTarget('generalFeedback');
        focusTarget('generalFeedback');
        return;
      }
    } else {
      if (trimmedComment && photoRating === null) {
        setErrorMsg(
          'Seleziona anche un voto da 1 a 5 per accompagnare il commento sul disegno.'
        );
        setInvalidTarget('rating');
        focusTarget('rating');
        return;
      }
      if (photoRating === null && !trimmedGeneral) {
        setErrorMsg(
          'Seleziona un voto da 1 a 5 oppure scrivi un feedback generico prima di inviare.'
        );
        setInvalidTarget('rating');
        focusTarget('rating');
        return;
      }
      if (
        photoRating !== null &&
        (photoRating < FEEDBACK_MIN_RATING || photoRating > FEEDBACK_MAX_RATING)
      ) {
        setErrorMsg('Seleziona un voto intero da 1 a 5.');
        setInvalidTarget('rating');
        focusTarget('rating');
        return;
      }
      if (trimmedComment.length > FEEDBACK_COMMENT_MAX_LENGTH) {
        setErrorMsg(
          `Il commento sul disegno può contenere al massimo ${FEEDBACK_COMMENT_MAX_LENGTH} caratteri.`
        );
        setInvalidTarget('photoComment');
        focusTarget('photoComment');
        return;
      }
      if (trimmedGeneral.length > FEEDBACK_GENERAL_MAX_LENGTH) {
        setErrorMsg(
          `Il feedback generico può contenere al massimo ${FEEDBACK_GENERAL_MAX_LENGTH} caratteri.`
        );
        setInvalidTarget('generalFeedback');
        focusTarget('generalFeedback');
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setInvalidTarget(null);

    try {
      const response = await submitFeedbackApi(
        variant === 'landing_generic'
          ? {
              source: 'landing_generic',
              generalFeedback: trimmedGeneral,
              website,
            }
          : {
              source: 'post_generation',
              photoRating,
              photoComment: trimmedComment || null,
              generalFeedback: trimmedGeneral || null,
              generationContext: generationContext ?? null,
              website,
            }
      );

      setSubmittedResponse(response);
      onSubmitted?.(response);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile inviare il feedback. Riprova tra poco.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedResponse) {
    return (
      <UiCard tone="mint" role="status" className="p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <UiIcon
            icon={CheckCircle2}
            size="md"
            className="text-[var(--cs-ink)] mt-0.5"
          />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--cs-ink)]">
              Grazie per il tuo feedback anonimo! Ci aiuterà a migliorare
              ColoraRicordi.
            </p>
            <p className="text-xs text-[var(--cs-ink-muted)]">
              Nessun dato personale o immagine è stato salvato.
            </p>
          </div>
        </div>
        {variant === 'landing_generic' ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onClose ? (
              <UiButton
                type="button"
                variant="secondary"
                size="compact"
                onClick={onClose}
              >
                Chiudi
              </UiButton>
            ) : null}
            <button
              type="button"
              onClick={resetFormForAnother}
              className="text-xs font-bold underline underline-offset-2 text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] cursor-pointer"
            >
              Invia un altro feedback
            </button>
          </div>
        ) : null}
      </UiCard>
    );
  }

  const hasRatingError = invalidTarget === 'rating' && Boolean(errorMsg);
  const hasPhotoCommentError =
    invalidTarget === 'photoComment' && Boolean(errorMsg);
  const hasGeneralError =
    invalidTarget === 'generalFeedback' && Boolean(errorMsg);

  return (
    <form
      method="POST"
      action="/api/feedback"
      aria-labelledby={headingId}
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      className="flex flex-col gap-4"
    >
      {/* Anti-spam honeypot hidden from users and assistive tech */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        className="cs-honeypot"
      />

      {variant === 'post_generation' ? (
        <>
          <fieldset
            className="min-w-0 border-0 p-0 space-y-2"
            aria-describedby={
              hasRatingError ? `${ratingHintId} ${errorId}` : ratingHintId
            }
          >
            <legend className="text-sm font-bold text-[var(--cs-ink)]">
              Quanto ti piace questa pagina da colorare?
            </legend>

            <div
              id={ratingGroupId}
              className="grid grid-cols-5 gap-2"
            >
              {RATING_VALUES.map((value) => {
                const inputId = `${formId}-rate-${value}`;
                const selected = photoRating === value;
                const filled = photoRating !== null && value <= photoRating;
                return (
                  <div key={value} className="relative">
                    <input
                      ref={value === 1 ? firstRadioRef : undefined}
                      id={inputId}
                      type="radio"
                      name="photoRating"
                      value={value}
                      checked={selected}
                      disabled={isSubmitting}
                      aria-invalid={hasRatingError ? 'true' : 'false'}
                      onChange={() => {
                        setPhotoRating(value);
                        clearValidationError();
                      }}
                      className="cs-rating-input"
                    />
                    <label
                      htmlFor={inputId}
                      data-selected={selected ? 'true' : undefined}
                      data-filled={filled ? 'true' : undefined}
                      className="cs-rating-option"
                    >
                      <UiIcon
                        icon={Star}
                        size="md"
                        className={
                          filled
                            ? 'fill-[var(--cs-ink)] text-[var(--cs-ink)]'
                            : 'text-[var(--cs-ink-muted)]'
                        }
                      />
                      <span className="font-mono-num text-xs leading-none">
                        {value}
                      </span>
                      <span className="sr-only">
                        {value} su 5: {RATING_LABELS[value]}
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>

            <p
              id={ratingHintId}
              className="text-xs font-medium text-[var(--cs-ink-muted)]"
            >
              {photoRating !== null
                ? `Voto scelto: ${photoRating}/5 — ${RATING_LABELS[photoRating]}`
                : 'Tocca una stella da 1 a 5'}
            </p>
          </fieldset>

          <div className="space-y-1.5">
            <label
              htmlFor={photoCommentId}
              className="block text-sm font-bold text-[var(--cs-ink)]"
            >
              Commento sul disegno{' '}
              <span className="font-normal text-[var(--cs-ink-muted)]">
                (opzionale)
              </span>
            </label>
            {photoRating === null ? (
              <p
                id={photoCommentHintId}
                className="text-xs font-medium text-[var(--cs-ink-muted)]"
              >
                Per commentare il disegno seleziona anche un voto da 1 a 5 qui sopra.
              </p>
            ) : null}
            <UiTextarea
              ref={photoCommentRef}
              id={photoCommentId}
              name="photoComment"
              maxLength={FEEDBACK_COMMENT_MAX_LENGTH}
              disabled={isSubmitting}
              invalid={hasPhotoCommentError}
              aria-describedby={
                [
                  photoRating === null ? photoCommentHintId : null,
                  hasPhotoCommentError ? errorId : null,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              placeholder="Linee troppo sottili, dettagli mancanti, somiglianza…"
              value={photoComment}
              onChange={(event) => {
                setPhotoComment(event.target.value);
                clearValidationError();
              }}
            />
          </div>

          <div className="border-t-2 border-[var(--cs-border)]/15 pt-3 space-y-1.5">
            <label
              htmlFor={generalId}
              className="block text-sm font-bold text-[var(--cs-ink)]"
            >
              Feedback generico sull’app{' '}
              <span className="font-normal text-[var(--cs-ink-muted)]">
                (opzionale)
              </span>
            </label>
            <UiTextarea
              ref={generalTextareaRef}
              id={generalId}
              name="generalFeedback"
              maxLength={FEEDBACK_GENERAL_MAX_LENGTH}
              disabled={isSubmitting}
              invalid={hasGeneralError}
              aria-describedby={
                hasGeneralError
                  ? `${generalCountId} ${errorId}`
                  : generalCountId
              }
              placeholder="Un’idea, un tema che vorresti vedere o qualcosa da migliorare…"
              value={generalFeedback}
              onChange={(event) => {
                setGeneralFeedback(event.target.value);
                clearValidationError();
              }}
            />
            <p
              id={generalCountId}
              className="text-[11px] font-mono-num text-[var(--cs-ink-muted)]"
            >
              {generalFeedback.length}/{FEEDBACK_GENERAL_MAX_LENGTH} caratteri
            </p>
          </div>
        </>
      ) : (
        <div className="space-y-1.5">
          <label
            htmlFor={generalId}
            className="block text-sm font-bold text-[var(--cs-ink)]"
          >
            Il tuo feedback o suggerimento{' '}
            <span aria-hidden="true" className="text-[var(--cs-danger-ink)]">
              *
            </span>
          </label>
          <UiTextarea
            ref={generalTextareaRef}
            id={generalId}
            name="generalFeedback"
            required
            autoFocus={autoFocusFirstField}
            maxLength={FEEDBACK_GENERAL_MAX_LENGTH}
            disabled={isSubmitting}
            invalid={hasGeneralError}
            aria-describedby={
              hasGeneralError
                ? `${generalCountId} ${errorId}`
                : generalCountId
            }
            placeholder="Cosa ti piace di ColoraRicordi? Cosa miglioreresti o vorresti vedere?"
            value={generalFeedback}
            onChange={(event) => {
              setGeneralFeedback(event.target.value);
              clearValidationError();
            }}
          />
          <p
            id={generalCountId}
            className="text-[11px] font-mono-num text-[var(--cs-ink-muted)]"
          >
            {generalFeedback.length}/{FEEDBACK_GENERAL_MAX_LENGTH} caratteri
          </p>
        </div>
      )}

      {errorMsg ? (
        <UiCard
          id={errorId}
          tone="danger"
          padding="compact"
          className="text-xs sm:text-sm font-bold"
          role="alert"
        >
          {errorMsg}
        </UiCard>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-[var(--cs-ink-muted)]">
          100% anonimo: non salviamo né la foto né dati personali.
        </p>

        <div className="flex items-center gap-2 shrink-0">
          {variant === 'landing_generic' && onClose ? (
            <UiButton
              type="button"
              variant="secondary"
              size="compact"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Annulla
            </UiButton>
          ) : null}
          <UiButton
            type="submit"
            variant="yellow"
            size="compact"
            loading={isSubmitting}
          >
            {!isSubmitting ? <UiIcon icon={Send} size="sm" /> : null}
            <span>{isSubmitting ? 'Invio…' : 'Invia feedback'}</span>
          </UiButton>
        </div>
      </div>
    </form>
  );
}
