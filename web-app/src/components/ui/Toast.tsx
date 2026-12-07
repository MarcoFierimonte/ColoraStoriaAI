import { useEffect, useId, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  type LucideIcon,
} from 'lucide-react';
import { UiIcon } from './Icon';

export type UiToastVariant = 'warning' | 'info' | 'success' | 'error';

const VARIANT_ICONS: Record<UiToastVariant, LucideIcon> = {
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
  error: AlertCircle,
};

export interface UiToastProps {
  message: string | null;
  variant?: UiToastVariant;
  onDismiss?: () => void;
}

export function UiToast({
  message,
  variant = 'warning',
  onDismiss,
}: UiToastProps) {
  const toastId = useId();
  const popoverRef = useRef<HTMLDivElement>(null);
  const supportsPopover =
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover');

  useEffect(() => {
    const el = popoverRef.current as
      | (HTMLDivElement & {
          showPopover?: () => void;
          hidePopover?: () => void;
        })
      | null;
    if (!el || !supportsPopover || typeof el.showPopover !== 'function') return;

    try {
      if (message) {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
      } else if (el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch {
      // Ignore transient popover state transitions during unmount.
    }
  }, [message, supportsPopover]);

  const VariantIcon = VARIANT_ICONS[variant];

  return (
    <div role="region" aria-label="Notifiche">
      <div
        ref={popoverRef}
        id={toastId}
        popover="manual"
        role={variant === 'error' ? 'alert' : 'status'}
        aria-live={variant === 'error' ? 'assertive' : 'polite'}
        data-variant={variant}
        hidden={!supportsPopover && !message}
        className={`cs-toast ${
          message ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        {message ? <UiIcon icon={VariantIcon} size="sm" /> : null}
        <span>{message ?? ''}</span>
        {message && onDismiss ? (
          <button
            type="button"
            popoverTarget={toastId}
            popoverTargetAction="hide"
            onClick={onDismiss}
            aria-label="Chiudi notifica"
            className="cs-toast-dismiss"
          >
            <UiIcon icon={X} size="xs" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
