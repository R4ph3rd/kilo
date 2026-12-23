import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { useSlidingPill } from '../../internal/useSlidingPill';
import { Icon, type IconName } from '../Icon/Icon';

export interface TabItem {
  value: string;
  label: string;
  icon?: IconName;
  /** Small count after the label (for example the number of products). */
  count?: number;
  disabled?: boolean;
  /** Content of the panel. */
  content?: ReactNode;
}

export interface TabsProps extends CommonProps {
  tabs: TabItem[];
  /** Selected tab (controlled when set). */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Accessible name of the tab list. */
  label: string;
  /**
   * Keep every panel in the DOM (hidden when not selected) so scroll position, search text and
   * other local state survive a tab switch. Default false: only the selected panel is rendered.
   */
  keepMounted?: boolean;
}

/** Tab list with sliding pill and one panel per tab. Arrow keys, Home and End move between tabs. */
export function Tabs({
  tabs,
  value,
  defaultValue,
  onChange,
  label,
  keepMounted,
  className,
  id,
  'data-testid': testId,
}: TabsProps) {
  const uid = useId();
  const [inner, setInner] = useState(defaultValue ?? tabs.find((t) => !t.disabled)?.value);
  const cur = value ?? inner;
  const listRef = useRef<HTMLDivElement>(null);
  useSlidingPill(listRef, 'button[aria-selected=true]', [cur, tabs.length]);
  const select = (v: string) => {
    setInner(v);
    onChange?.(v);
  };
  const tabId = (v: string) => `${uid}-tab-${v}`;
  const panelId = (v: string) => `${uid}-panel-${v}`;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = tabs.filter((t) => !t.disabled);
    const at = enabled.findIndex((t) => t.value === cur);
    let next: number | undefined;
    if (e.key === 'ArrowRight') next = (at + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') next = (at - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    const target = next === undefined ? undefined : enabled[next];
    if (!target) return;
    e.preventDefault();
    select(target.value);
    listRef.current?.querySelector<HTMLElement>(`[id="${tabId(target.value)}"]`)?.focus();
  };
  return (
    <div className={cx('kl-tabset', className)} id={id} data-testid={testId}>
      <div
        ref={listRef}
        className="kl-tabs kl-slide"
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
      >
        <span className="kl-slide__pill" aria-hidden="true" />
        {tabs.map((t) => (
          <button
            type="button"
            role="tab"
            key={t.value}
            id={tabId(t.value)}
            aria-selected={cur === t.value}
            aria-controls={panelId(t.value)}
            tabIndex={cur === t.value ? 0 : -1}
            disabled={t.disabled}
            onClick={() => select(t.value)}
          >
            {t.icon && <Icon name={t.icon} />}
            {t.label}
            {t.count !== undefined && <span className="kl-tabs__n">{t.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => {
        const selected = cur === t.value;
        if (!selected && !keepMounted) return null;
        return (
          <div
            key={t.value}
            role="tabpanel"
            id={panelId(t.value)}
            aria-labelledby={tabId(t.value)}
            className="kl-tabset__panel"
            hidden={!selected}
            tabIndex={0}
          >
            {t.content}
          </div>
        );
      })}
    </div>
  );
}
