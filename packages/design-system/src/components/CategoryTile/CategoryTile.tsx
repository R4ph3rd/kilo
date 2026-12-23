import { cx, type CommonProps } from '../../internal/cx';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { ProductImage } from '../ProductImage/ProductImage';

export interface CategoryTileProps extends CommonProps {
  /** Aisle name (« Fruits »). */
  label: string;
  category: StoreCategory;
  href: string;
  /** Number of products. Shown as « 12 produits » (singular for 0 and 1). */
  count?: number;
  /** Transparent produce cut-out of the aisle, shown contain. Without it (or if it fails) the tile shows the category tint and the label only (R-S9). */
  imageSrc?: string;
  /** Called on click (the app can prevent the navigation and route itself). */
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  /** Words of the count caption. Default French. */
  countLabel?: (count: number) => string;
}

const defaultCount = (n: number) => `${n} ${n > 1 ? 'produits' : 'produit'}`;

/** Card-framed link to an aisle: cut-out or plain category tint, name, optional count. */
export function CategoryTile({
  label,
  category,
  imageSrc,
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
        <ProductImage src={imageSrc} alt="" category={category} fit="contain" fill />
      </span>
      <span className="kl-ctile__text">
        <span className="kl-ctile__label">{label}</span>
        {count !== undefined && <span className="kl-ctile__count">{countLabel(count)}</span>}
      </span>
    </a>
  );
}
