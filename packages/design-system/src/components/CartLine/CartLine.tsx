import { cx, type CommonProps } from '../../internal/cx';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { eur } from '../eur/eur';
import { IconButton } from '../IconButton/IconButton';
import { ProductImage } from '../ProductImage/ProductImage';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';
import type { WeightOption } from '../ProductCard/ProductCard';

export interface CartLineLabels {
  remove: string;
  weight: string;
  quantity: string;
  lessWeight: string;
  moreWeight: string;
  realWeightNote: string;
}

const DEFAULT_LABELS: CartLineLabels = {
  remove: 'Retirer',
  weight: 'Poids',
  quantity: 'Quantité',
  lessWeight: 'Moins',
  moreWeight: 'Plus',
  realWeightNote: 'Prix au poids réel',
};

export interface CartLineProps extends CommonProps {
  name: string;
  imageSrc?: string;
  category?: StoreCategory;
  /** TTC unit price, integer micro-euros. */
  unitPrice?: number;
  unit?: 'kg' | 'pièce' | (string & {});
  /** Counted product: units in the cart. */
  quantity?: number;
  maxQuantity?: number;
  onQuantityChange?: (quantity: number) => void;
  /** Weighed product: steps the customer can choose, in grams. */
  weightOptions?: WeightOption[];
  weight?: number;
  onWeightChange?: (grams: number) => void;
  /** Line total TTC, integer micro-euros. Computed by the app. */
  lineTotal: number;
  /** The total is an estimate (weighed product): shows ≈ and the real weight note. */
  estimated?: boolean;
  onRemove?: () => void;
  labels?: Partial<CartLineLabels>;
}

/** One line of the cart: picture, name, quantity stepper or weight choice, line total, remove. */
export function CartLine({
  name,
  imageSrc,
  category,
  unitPrice,
  unit,
  quantity = 1,
  maxQuantity,
  onQuantityChange,
  weightOptions,
  weight,
  onWeightChange,
  lineTotal,
  estimated,
  onRemove,
  labels,
  className,
  id,
  'data-testid': testId,
}: CartLineProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const steps = weightOptions ?? [];
  const at = Math.max(
    0,
    steps.findIndex((o) => o.value === weight),
  );
  const move = (d: number) => {
    const next = steps[at + d];
    if (next) onWeightChange?.(next.value);
  };
  return (
    <div
      className={cx('kl-cline', className)}
      id={id}
      data-testid={testId}
      role="group"
      aria-label={name}
    >
      <ProductImage
        src={imageSrc}
        alt=""
        category={category}
        fit="contain"
        className="kl-cline__img"
      />
      <div className="kl-cline__main">
        <p className="kl-cline__name">{name}</p>
        {unitPrice !== undefined && (
          <p className="kl-cline__unit">
            {eur(unitPrice)}
            {unit ? `/${unit}` : ''}
          </p>
        )}
        {steps.length ? (
          <div className="kl-qty" role="group" aria-label={`${l.weight} ${name}`}>
            <IconButton
              icon="minus"
              label={l.lessWeight}
              onClick={() => move(-1)}
              disabled={at <= 0}
            />
            <output>{steps[at]?.label}</output>
            <IconButton
              icon="plus"
              label={l.moreWeight}
              onClick={() => move(1)}
              disabled={at >= steps.length - 1}
            />
          </div>
        ) : (
          <QuantityStepper
            label={`${l.quantity} ${name}`}
            value={quantity}
            min={1}
            max={maxQuantity}
            onChange={onQuantityChange}
          />
        )}
      </div>
      <div className="kl-cline__side">
        <IconButton icon="trash" label={`${l.remove} ${name}`} variant="ghost" onClick={onRemove} />
        <p className="kl-cline__total">
          {estimated ? '≈\u00a0' : ''}
          {eur(lineTotal)}
        </p>
        {estimated && <p className="kl-cline__note">{l.realWeightNote}</p>}
      </div>
    </div>
  );
}
