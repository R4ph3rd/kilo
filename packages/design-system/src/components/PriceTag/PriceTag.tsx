import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { assertMicros, eur } from '../eur/eur';

export interface PriceTagProps extends CommonProps {
  /** TTC price in integer micro-euros. With `promoPrice`, this is the original (struck) price. */
  price: number;
  /** Integer micro-euros, strictly below `price`: shows the promo price, the struck original and the discount badge. */
  promoPrice?: number;
  /** `kg`, `pièce` or any short unit, shown as « /kg ». Omit for a lump price (panier, offre). */
  unit?: 'kg' | 'pièce' | (string & {});
  size?: 'md' | 'lg';
  /** Words for assistive technology and the badge. Defaults are French. */
  labels?: { previousPrice?: string };
}

const FULL = 100;

/** Whole percent off, rounded down so the badge never promises more than the price gives. */
function percentOff(price: number, promo: number): number {
  const num = (price - promo) * FULL;
  return (num - (num % price)) / price;
}

/** TTC price of a product or an offer, with an optional promo price. Money is integer micro-euros. */
export function PriceTag({
  price,
  promoPrice,
  unit,
  size = 'md',
  labels,
  className,
  id,
  'data-testid': testId,
}: PriceTagProps) {
  assertMicros(price, 'price');
  const promo = promoPrice !== undefined && promoPrice < price && promoPrice >= 0;
  if (promoPrice !== undefined) assertMicros(promoPrice, 'promoPrice');
  const pct = promo ? percentOff(price, promoPrice as number) : 0;
  const now = promo ? (promoPrice as number) : price;
  return (
    <div
      className={cx('kl-price', 'kl-price--' + size, promo && 'kl-price--promo', className)}
      id={id}
      data-testid={testId}
    >
      <span className="kl-price__now">
        <span className="kl-price__amount">{eur(now)}</span>
        {unit && <span className="kl-price__unit">/{unit}</span>}
      </span>
      {promo && (
        <>
          <s className="kl-price__was">
            <span className="kl-sr">{labels?.previousPrice ?? 'Prix initial'} </span>
            {eur(price)}
          </s>
          {pct > 0 && (
            <Badge tone="blush" className="kl-price__badge">
              {'\u2212'}
              {pct}
              {'\u202f'}%
            </Badge>
          )}
        </>
      )}
    </div>
  );
}
