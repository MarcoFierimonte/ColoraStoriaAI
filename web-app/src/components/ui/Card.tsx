import type { HTMLAttributes, ReactNode } from 'react';

export type UiCardTone =
  | 'surface'
  | 'yellow'
  | 'pink'
  | 'mint'
  | 'lavender'
  | 'sky'
  | 'danger';

export type UiCardPadding = 'default' | 'compact' | 'relaxed' | 'none';
export type UiCardElevation = 'default' | 'sm' | 'flat' | 'dashed';

export interface UiCardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: UiCardTone;
  padding?: UiCardPadding;
  elevation?: UiCardElevation;
  children: ReactNode;
}

export function UiCard({
  tone = 'surface',
  padding = 'default',
  elevation = 'default',
  className = '',
  children,
  ...props
}: UiCardProps) {
  const classes = ['cs-card', className].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      data-tone={tone !== 'surface' ? tone : undefined}
      data-padding={padding !== 'default' ? padding : undefined}
      data-elevation={elevation !== 'default' ? elevation : undefined}
      {...props}
    >
      {children}
    </div>
  );
}
