import type { HTMLAttributes, ReactNode } from 'react';

export type UiBadgeTone =
  | 'yellow'
  | 'mint'
  | 'pink'
  | 'lavender'
  | 'blue'
  | 'white';

export type UiBadgeSize = 'default' | 'md';

const TONE_CLASSES: Record<UiBadgeTone, string> = {
  yellow: '',
  mint: 'cs-badge-mint',
  pink: 'cs-badge-pink',
  lavender: 'cs-badge-lavender',
  blue: 'cs-badge-blue',
  white: 'cs-badge-white',
};

export interface UiBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: UiBadgeTone;
  size?: UiBadgeSize;
  children: ReactNode;
}

export function UiBadge({
  tone = 'yellow',
  size = 'default',
  className = '',
  children,
  ...props
}: UiBadgeProps) {
  const classes = ['cs-badge', TONE_CLASSES[tone], className]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={classes}
      data-size={size !== 'default' ? size : undefined}
      {...props}
    >
      {children}
    </span>
  );
}
