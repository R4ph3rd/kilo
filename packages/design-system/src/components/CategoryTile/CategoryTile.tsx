import { cx, type CommonProps } from '../../internal/cx';
import {
  CategoryIllustration,
  type StoreCategory,
} from '../CategoryIllustration/CategoryIllustration';

export interface CategoryTileProps extends CommonProps {
  /** Aisle name (« Fruits »). */
  label: string;
  category: StoreCategory;
  href: string;
  /** Number of products. Shown as « 12 produits » (singular for 0 and 1). */
  count?: number;
  /** Called on click (the app can prevent the navigation and route itself). */
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  /** Words of the count caption. Default French. */
  countLabel?: (count: number) => string;
}

const defaultCount = (n: number) => `${n} ${n > 1 ? 'produits' : 'produit'}`;

/** Card-framed link to an aisle: illustration, name, optional count. */
export function CategoryTile({
  label,
  category,
  href,
  count,
  onClick,
  countLabel = defaultCount,
  className,
  id,
  'data-testid': testId,
}: CategoryTileProps) {
  return (
    <a
      className={cx('kl-ctile', className)}
      id={id}
      data-testid={testId}
      href={href}
      onClick={onClick}
    >
      <span className="kl-ctile__art">
        <CategoryIllustration category={category} />
      </span>
      <span className="kl-ctile__text">
        <span className="kl-ctile__label">{label}</span>
        {count !== undefined && <span className="kl-ctile__count">{countLabel(count)}</span>}
      </span>
    </a>
  );
}
