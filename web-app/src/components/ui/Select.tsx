import type { ComponentPropsWithRef } from 'react';
import type { UiControlSize } from './Input';

export interface UiSelectProps extends ComponentPropsWithRef<'select'> {
  controlSize?: UiControlSize;
  invalid?: boolean;
}

/**
 * Standardized neo-brutalist native `<select>` control using `.cs-input` tokens.
 */
export function UiSelect({
  controlSize = 'default',
  invalid = false,
  className = '',
  'aria-invalid': ariaInvalidProp,
  children,
  ...props
}: UiSelectProps) {
  const classes = ['cs-input', 'cs-select', className]
    .filter(Boolean)
    .join(' ');
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (invalid ? 'true' : undefined);

  return (
    <select
      className={classes}
      data-size={controlSize !== 'default' ? controlSize : undefined}
      aria-invalid={resolvedAriaInvalid}
      {...props}
    >
      {children}
    </select>
  );
}
