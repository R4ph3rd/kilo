import { useEffect, useRef } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { eur } from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { ReasonTag, type Reason } from '../ReasonTag/ReasonTag';

/** Duration of the tap flash (matches `kl-tile-flash` in kilo.css). */
const FLASH_MS = 250;

export type ProductCategory = 'bulk' | 'produce' | 'fruit' | 'dry';
export type StockLevel = 'ok' | 'low' | 'out';

/**
 * One-tap product tile. `stock="out"` greys the tile and shows Rupture but keeps it tappable:
 * the app opens a Dialog to confirm the sale (R-G5). `stock="low"` adds a warning badge.
 */
export interface ProductTileProps extends CommonProps {
  name: string;
  /** Integer micro-euros. */
  price: number;
  unit?: 'kg' | 'pièce' | (string & {});
  category?: ProductCategory;
  image?: string;
  reason?: Reason;
  /** Words of the reason chip when the default ones are not specific enough (dynamic zone). */
  reasonLabel?: string;
  stock?: StockLevel;
  pinned?: boolean;
  /**
   * Persistent selected stroke. Use it for a lasting mode (pin editing: the tile is pinned or being
   * edited), never as tap feedback: a tap already plays a transient flash by itself.
   */
  selected?: boolean;
  /** Fill 100 % of the grid cell (min width `size-tile-w`, height unchanged). Use inside `Grid min="size-tile-w"`. */
  fluid?: boolean;
  onAdd?: () => void;
}

export function ProductTile({
  name,
  price,
  unit = 'kg',
  category = 'bulk',
  image,
  reason,
  reasonLabel,
  stock = 'ok',
  pinned,
  selected,
  fluid,
  onAdd,
  className,
  id,
  'data-testid': testId,
}: ProductTileProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  // Transient tap feedback (press scale and stroke flash, ~250 ms). It leaves no class behind.
  const flash = () => {
    const el = ref.current;
    if (!el) return;
    clearTimeout(timer.current);
    el.classList.remove('is-flash');
    void el.offsetWidth; // restart the animation on a quick second tap
    el.classList.add('is-flash');
    timer.current = setTimeout(() => el.classList.remove('is-flash'), FLASH_MS);
  };
  return (
    <button
      ref={ref}
      type="button"
      className={cx(
        'kl-tile',
        'kl-cat-' + category,
        stock === 'out' && 'is-out',
        selected && 'is-selected',
        fluid && 'kl-tile--fluid',
        className,
      )}
      id={id}
      data-testid={testId}
      aria-pressed={selected}
      data-stock={stock}
      onClick={() => {
        flash();
        onAdd?.();
      }}
    >
      <span className="kl-tile__art">
        {image ? <img src={image} alt="" /> : <i aria-hidden="true">{name[0]}</i>}
        <span className="kl-tile__tags">
          {stock === 'out' ? (
            <Badge tone="danger">Rupture</Badge>
          ) : (
            reason && <ReasonTag reason={reason} label={reasonLabel} />
          )}
        </span>
        {stock === 'low' && (
          <span className="kl-tile__low">
            <Icon name="alert" size={14} />
            Stock bas
          </span>
        )}
        {pinned && (
          <span className="kl-tile__pin">
            <Icon name="pin" size={16} label="Épinglé" />
          </span>
        )}
      </span>
      <span className="kl-tile__name">{name}</span>
      <span className="kl-tile__foot">
        <b>{eur(price)}</b>
        <small>/{unit}</small>
      </span>
    </button>
  );
}
