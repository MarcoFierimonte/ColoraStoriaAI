import type { ComponentPropsWithRef } from 'react';

export type UiControlSize = 'default' | 'sm' | 'lg';

export interface UiInputProps extends ComponentPropsWithRef<'input'> {
  controlSize?: UiControlSize;
  invalid?: boolean;
  mono?: boolean;
}

/**
 * Standardized neo-brutalist text/number input using `.cs-input` tokens and states.
 */
export function UiInput({
  controlSize = 'default',
  invalid = false,
  mono = false,
  className = '',
  'aria-invalid': ariaInvalidProp,
  ...props
}: UiInputProps) {
  const classes = ['cs-input', mono ? 'font-mono-num' : '', className]
    .filter(Boolean)
    .join(' ');
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (invalid ? 'true' : undefined);

  return (
    <input
      className={classes}
      data-size={controlSize !== 'default' ? controlSize : undefined}
      aria-invalid={resolvedAriaInvalid}
      {...props}
    />
  );
}
