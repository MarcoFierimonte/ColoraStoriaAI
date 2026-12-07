import type { ComponentPropsWithRef } from 'react';

export interface UiTextareaProps extends ComponentPropsWithRef<'textarea'> {
  autoGrow?: boolean;
  invalid?: boolean;
}

/**
 * Standardized neo-brutalist `<textarea>` with optional CSS `field-sizing: content` auto-grow.
 */
export function UiTextarea({
  autoGrow = true,
  invalid = false,
  className = '',
  'aria-invalid': ariaInvalidProp,
  ...props
}: UiTextareaProps) {
  const classes = [
    'cs-input',
    autoGrow ? 'cs-textarea-autogrow' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (invalid ? 'true' : undefined);

  return (
    <textarea
      className={classes}
      aria-invalid={resolvedAriaInvalid}
      {...props}
    />
  );
}
