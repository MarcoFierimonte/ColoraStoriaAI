import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { UiIcon } from './Icon';

export interface UiTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  badge?: ReactNode;
  disabled?: boolean;
}

export interface UiTabsProps<T extends string = string> {
  items: readonly UiTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  idPrefix?: string;
  activationMode?: 'manual' | 'automatic';
  className?: string;
}

/**
 * Single-row scrollable WAI-ARIA tablist with roving tabindex, arrow-key navigation,
 * and non-color border underline indicator (`::after`) for WCAG 1.4.1 / Forced Colors compliance.
 */
export function UiTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  idPrefix,
  activationMode = 'manual',
  className = '',
}: UiTabsProps<T>) {
  const tabRefs = useRef<Map<T, HTMLButtonElement | null>>(new Map());
  const classes = ['cs-tabs', className].filter(Boolean).join(' ');

  useEffect(() => {
    const activeEl = tabRefs.current.get(activeId);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeId]);

  const enabledIndices = items.reduce<number[]>((acc, item, index) => {
    if (!item.disabled) acc.push(index);
    return acc;
  }, []);

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) => {
    if (enabledIndices.length === 0) return;

    let targetIndex: number | null = null;
    const pos = enabledIndices.indexOf(currentIndex);

    if (event.key === 'ArrowRight') {
      const nextPos = pos === -1 ? 0 : (pos + 1) % enabledIndices.length;
      targetIndex = enabledIndices[nextPos];
    } else if (event.key === 'ArrowLeft') {
      const prevPos =
        pos === -1
          ? enabledIndices.length - 1
          : (pos - 1 + enabledIndices.length) % enabledIndices.length;
      targetIndex = enabledIndices[prevPos];
    } else if (event.key === 'Home') {
      targetIndex = enabledIndices[0];
    } else if (event.key === 'End') {
      targetIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (targetIndex === null) return;

    event.preventDefault();
    const targetItem = items[targetIndex];
    if (!targetItem) return;

    const targetEl = tabRefs.current.get(targetItem.id);
    targetEl?.focus();
    if (activationMode === 'automatic') {
      onChange(targetItem.id);
    }
  };

  const activeItem = items.find((item) => item.id === activeId && !item.disabled);
  const focusableId = activeItem?.id ?? items.find((item) => !item.disabled)?.id;

  return (
    <div role="tablist" aria-label={ariaLabel} className={classes}>
      {items.map((item, index) => {
        const isSelected = item.id === activeId;
        const isFocusable = item.id === focusableId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current.set(item.id, el);
            }}
            id={idPrefix ? `${idPrefix}-${item.id}` : undefined}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isFocusable ? 0 : -1}
            disabled={item.disabled}
            onClick={() => {
              if (!item.disabled) onChange(item.id);
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className="cs-tab"
          >
            {item.icon ? <UiIcon icon={item.icon} size="sm" /> : null}
            <span>{item.label}</span>
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}
