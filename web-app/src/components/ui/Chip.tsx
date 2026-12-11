import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface UiChipProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'> {
  pressed?: boolean;
  subtitle?: string;
  centered?: boolean;
  children: ReactNode;
}

export function UiChip({
  pressed = false,
  subtitle,
  centered = false,
  className = '',
  type = 'button',
  children,
  ...props
}: UiChipProps) {
  const classes = ['cs-chip', className].filter(Boolean).join(' ');

  return (
    <button
      type={type}
      className={classes}
      aria-pressed={pressed}
      data-centered={centered ? 'true' : undefined}
      {...props}
    >
      <span className="block">{children}</span>
      {subtitle ? (
        <small className="mt-1 block text-[0.78rem] font-normal leading-snug text-[var(--cs-ink-muted)]">
          {subtitle}
        </small>
      ) : null}
    </button>
  );
}
