import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { Icon } from '../Icon/Icon';
import { PriceTag } from '../PriceTag/PriceTag';
import { ProductImage } from '../ProductImage/ProductImage';

export interface OfferCardProps extends CommonProps {
  title: string;
  description?: string;
  /** What the offer contains, one short line each (« 2 kg de pommes »). */
  items?: string[];
  /** Already formatted validity, for example « Jusqu'au 31/12/2026 ». */
  validity?: string;
  imageSrc?: string;
  category?: StoreCategory;
  /** Small caps label of the placeholder when there is no picture. */
  categoryLabel?: string;
  /** Offer price TTC, integer micro-euros (panier). */
  price?: number;
  /** Value of the same content bought separately, integer micro-euros: shows the struck price and the percent. */
  originalPrice?: number;
  /** Text badge when there is no price, for example « −20 % sur les fruits ». */
  badge?: string;
  ctaLabel: string;
  /** Disables the button (for example a basket that contains an out-of-stock product). */
  ctaDisabled?: boolean;
  onCta?: () => void;
  /** The title becomes a link. */
  href?: string;
}

/** Offer or panier: picture, validity, content, price and one action. */
export function OfferCard({
  title,
  description,
  items,
  validity,
  imageSrc,
  category,
  categoryLabel,
  price,
  originalPrice,
  badge,
  ctaLabel,
  onCta,
  ctaDisabled,
  href,
  className,
  id,
  'data-testid': testId,
}: OfferCardProps) {
  return (
    <article className={cx('kl-offer', className)} id={id} data-testid={testId} aria-label={title}>
      <div className="kl-offer__media">
        <ProductImage
          src={imageSrc}
          alt={title}
          category={category}
          categoryLabel={categoryLabel}
          fit="contain"
          ratio="wide"
        />
        {badge && (
          <Badge tone="blush" icon="tag" className="kl-offer__badge">
            {badge}
          </Badge>
        )}
      </div>
      <div className="kl-offer__body">
        <h3 className="kl-offer__title">
          {href ? (
            <a className="kl-pcard__link" href={href}>
              {title}
            </a>
          ) : (
            title
          )}
        </h3>
        {validity && (
          <p className="kl-offer__validity">
            <Icon name="clock" size={16} />
            <span>{validity}</span>
          </p>
        )}
        {description && <p className="kl-offer__desc">{description}</p>}
        {items && items.length > 0 && (
          <ul className="kl-offer__items">
            {items.map((it) => (
              <li key={it}>
                <Icon name="check" size={16} />
                <span>{it}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="kl-offer__foot">
        {price !== undefined && (
          <PriceTag
            price={originalPrice !== undefined && originalPrice > price ? originalPrice : price}
            promoPrice={originalPrice !== undefined && originalPrice > price ? price : undefined}
            size="lg"
          />
        )}
        <Button variant="primary" block disabled={ctaDisabled} onClick={onCta}>
          {ctaLabel}
        </Button>
      </div>
    </article>
  );
}
