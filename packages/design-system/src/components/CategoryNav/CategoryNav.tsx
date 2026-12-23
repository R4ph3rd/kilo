import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface CategoryNavItem {
  id: string;
  label: string;
  /** Number of products, shown after the label. */
  count?: number;
}

export interface CategoryNavProps extends CommonProps {
  items: CategoryNavItem[];
  /** Selected item id (controlled). */
  value?: string;
  onChange?: (id: string) => void;
  /** Accessible name of the navigation (« Catégories »). */
  label: string;
  /** `auto` (default): scrollable chips below md, a vertical list from md. */
  layout?: 'auto' | 'chips' | 'list';
}

/** Category navigation. Chips on phones, list on desktop. Selection is shown by a check mark and weight, never by colour alone. */
export function CategoryNav({
  items,
  value,
  onChange,
  label,
  layout = 'auto',
  className,
  id,
  'data-testid': testId,
}: CategoryNavProps) {
  return (
    <nav
      className={cx('kl-catnav', 'kl-catnav--' + layout, className)}
      id={id}
      data-testid={testId}
      aria-label={label}
    >
      <ul className="kl-catnav__list">
        {items.map((it) => {
          const on = it.id === value;
          return (
            <li key={it.id}>
              <button
                type="button"
                className="kl-catnav__item"
                aria-current={on ? 'true' : undefined}
                onClick={() => onChange?.(it.id)}
              >
                {on && <Icon name="check" size={16} />}
                <span className="kl-catnav__label">{it.label}</span>
                {it.count !== undefined && <span className="kl-catnav__n">{it.count}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
