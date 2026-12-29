import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface SideNavItem {
  id: string;
  /** Already translated label (pass the result of your i18n lookup). */
  label: string;
  icon: IconName;
}

export interface SideNavProps extends CommonProps {
  /** Defaults to the seven till sections (Caisse, Réception, Stock, Prix, Étiquettes, Registre, Réglages). */
  items?: SideNavItem[];
  active?: string;
  badges?: Record<string, number>;
  onSelect?: (id: string) => void;
}

export const DEFAULT_NAV: SideNavItem[] = [
  { id: 'sale', label: 'Caisse', icon: 'grid' },
  { id: 'receive', label: 'Réception', icon: 'truck' },
  { id: 'stock', label: 'Stock', icon: 'box' },
  { id: 'prices', label: 'Prix', icon: 'tag' },
  { id: 'print', label: 'Étiquettes', icon: 'printer' },
  { id: 'trace', label: 'Registre', icon: 'list' },
  { id: 'settings', label: 'Réglages', icon: 'settings' },
];

export function SideNav({
  items = DEFAULT_NAV,
  active = 'sale',
  badges = {},
  onSelect,
  className,
  id,
  'data-testid': testId,
}: SideNavProps) {
  const [a, setA] = useState(active);
  const [seen, setSeen] = useState(active);
  if (active !== seen) {
    setSeen(active);
    if (active !== undefined) setA(active);
  }
  return (
    <nav
      className={cx('kl-nav', items.length <= 1 && 'kl-nav--single', className)}
      id={id}
      data-testid={testId}
      aria-label="Navigation principale"
    >
      {items.map((i) => (
        <button
          type="button"
          key={i.id}
          aria-current={a === i.id ? 'page' : undefined}
          onClick={() => {
            setA(i.id);
            onSelect?.(i.id);
          }}
        >
          <span>
            <Icon name={i.icon} size={24} />
            {badges[i.id] ? <em>{badges[i.id]}</em> : null}
          </span>
          {i.label}
        </button>
      ))}
    </nav>
  );
}
