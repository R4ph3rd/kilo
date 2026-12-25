import { cx, type CommonProps } from '../../internal/cx';
import { vars } from '../../internal/space';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../ui/card';
import { ActionFeedback } from '../ActionFeedback/ActionFeedback';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { eur } from '../eur/eur';
import { PriceTag } from '../PriceTag/PriceTag';
import { ProductImage } from '../ProductImage/ProductImage';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';

export type Availability = 'ok' | 'low' | 'out';

export interface WeightOption {
  /** Grams, integer. */
  value: number;
  /** Already formatted, for example « 250 g » or « 1 kg ». */
  label: string;
}

export interface ProductCardLabels {
  inStock: string;
  lowStock: string;
  outOfStock: string;
  add: string;
  /** Button when a weighed product is already in the cart. */
  update: string;
  outOfStockAction: string;
  weight: string;
  /** Note under the weight choice. */
  realWeightNote: string;
  /** « Dans le panier » */
  inCart: string;
  quantity: string;
}

const DEFAULT_LABELS: ProductCardLabels = {
  inStock: 'En stock',
  lowStock: 'Bientôt épuisé',
  outOfStock: 'Épuisé',
  add: 'Ajouter',
  update: 'Mettre à jour',
  outOfStockAction: 'Indisponible',
  weight: 'Poids',
  realWeightNote: 'Prix au poids réel',
  inCart: 'Dans le panier',
  quantity: 'Quantité',
};

export interface ProductCardProps extends CommonProps {
  name: string;
  description?: string;
  imageSrc?: string;
  /** Category illustration shown when there is no photo. */
  category?: StoreCategory;
  /** TTC price in integer micro-euros (per unit, or per kg for a weighed product). */
  price: number;
  /** Integer micro-euros below `price`: promo. */
  promoPrice?: number;
  unit?: 'kg' | 'pièce' | (string & {});
  /** Availability level. `out` disables the add button. Default `ok`. */
  stock?: Availability;
  /** Link to the product page: the image and the name become a link. */
  href?: string;
  /** Units already in the cart. 0 or absent: the add button shows. Counted products only. */
  quantity?: number;
  maxQuantity?: number;
  onAdd?: () => void;
  onQuantityChange?: (quantity: number) => void;
  /** Weighed (vrac) product: the customer picks a weight from these steps. */
  weightOptions?: WeightOption[];
  /** Selected weight in grams (controlled). */
  weight?: number;
  onWeightChange?: (grams: number) => void;
  /** Integer micro-euros: estimated price of the selected weight (≈), shown with the real weight note. */
  estimatedTotal?: number;
  /** A weighed product is in the cart. The button then updates the weight. */
  inCart?: boolean;
  /** Item 17: confirmation shown under the button and gone by itself (for example « Ajouté »). */
  feedback?: string;
  feedbackKey?: string | number;
  labels?: Partial<ProductCardLabels>;
}

/** Storefront product card: picture, price, availability, add to cart (or quantity, or weight). */
export function ProductCard({
  name,
  description,
  imageSrc,
  category,
  price,
  promoPrice,
  unit,
  stock = 'ok',
  href,
  quantity = 0,
  maxQuantity,
  onAdd,
  onQuantityChange,
  weightOptions,
  weight,
  onWeightChange,
  estimatedTotal,
  inCart,
  feedback,
  feedbackKey,
  labels,
  className,
  id,
  'data-testid': testId,
}: ProductCardProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const out = stock === 'out';
  const weighed = !!weightOptions?.length;
  const title = href ? (
    <a className="kl-pcard__link" href={href}>
      {name}
    </a>
  ) : (
    name
  );
  const picked = weightOptions?.find((o) => o.value === weight) ?? weightOptions?.[0];
  return (
    <Card asChild className={cx('kl-pcard', out && 'kl-pcard--out', className)}>
      <article id={id} data-testid={testId} aria-label={name}>
        <div className="kl-pcard__media">
          <ProductImage
            src={imageSrc}
            alt={name}
            category={category}
            ratio="landscape"
            dimmed={out}
          />
          <div className="kl-pcard__stock">
            {stock === 'ok' && (
              <Badge tone="leaf" icon="check">
                {l.inStock}
              </Badge>
            )}
            {stock === 'low' && (
              <Badge tone="amber" icon="alert">
                {l.lowStock}
              </Badge>
            )}
            {out && <Badge tone="neutral">{l.outOfStock}</Badge>}
          </div>
        </div>
        <CardHeader className="kl-pcard__head">
          <CardTitle asChild className="kl-pcard__name">
            <h3>{title}</h3>
          </CardTitle>
          {description && (
            <CardDescription asChild className="kl-pcard__desc">
              <p>{description}</p>
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="kl-pcard__body">
          <PriceTag price={price} promoPrice={promoPrice} unit={unit} />
        </CardContent>
        {weighed && (
          <CardContent
            className="kl-pcard__weight"
            style={vars({
              '--kl-wcols': String(weightOptions.length <= 3 ? weightOptions.length : 2),
              '--kl-wall': String(weightOptions.length),
            })}
          >
            <SegmentedControl
              label={l.weight}
              block
              options={weightOptions.map((o) => ({ value: String(o.value), label: o.label }))}
              value={picked ? String(picked.value) : undefined}
              onChange={(v) => onWeightChange?.(Number(v))}
            />
            <p className="kl-pcard__note">
              {estimatedTotal !== undefined && (
                <strong>{'≈\u00a0' + eur(estimatedTotal)} · </strong>
              )}
              {l.realWeightNote}
            </p>
          </CardContent>
        )}
        <CardFooter className="kl-pcard__action">
          {inCart && weighed && <p className="kl-pcard__note">{l.inCart}</p>}
          {weighed ? (
            <Button
              variant={inCart ? 'secondary' : 'primary'}
              icon={inCart ? 'check' : 'plus'}
              block
              disabled={out}
              onClick={onAdd}
              aria-label={
                out
                  ? undefined
                  : `${inCart ? l.update : l.add} ${name}${picked ? ' ' + picked.label : ''}`
              }
            >
              {out
                ? l.outOfStockAction
                : inCart
                  ? l.update
                  : `${l.add} ${picked?.label ?? ''}`.trim()}
            </Button>
          ) : out ? (
            <Button variant="secondary" block disabled>
              {l.outOfStockAction}
            </Button>
          ) : quantity > 0 ? (
            <QuantityStepper
              label={`${l.quantity} ${name}`}
              value={quantity}
              min={0}
              max={maxQuantity}
              onChange={onQuantityChange}
            />
          ) : (
            <Button icon="plus" block onClick={onAdd} aria-label={`${l.add} ${name}`}>
              {l.add}
            </Button>
          )}
          {feedback !== undefined && (
            <ActionFeedback message={feedback} triggerKey={feedbackKey} overlay />
          )}
        </CardFooter>
      </article>
    </Card>
  );
}
