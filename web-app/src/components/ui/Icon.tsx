import type { LucideIcon } from 'lucide-react';

export type UiIconSize = 'xs' | 'sm' | 'md' | 'lg';

export interface UiIconProps {
  icon: LucideIcon;
  size?: UiIconSize;
  label?: string;
  strokeWidth?: number;
  className?: string;
}

/**
 * Standardized Lucide icon wrapper using `--cs-icon-*` size tokens and `aria-hidden="true"` by default.
 */
export function UiIcon({
  icon: Icon,
  size = 'sm',
  label,
  strokeWidth,
  className = '',
}: UiIconProps) {
  const classes = ['cs-icon', className].filter(Boolean).join(' ');

  return (
    <Icon
      className={classes}
      data-size={size}
      strokeWidth={strokeWidth}
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable={label ? undefined : 'false'}
    />
  );
}
