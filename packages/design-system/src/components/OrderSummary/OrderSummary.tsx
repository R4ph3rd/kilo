import { useId } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { assertMicros, eur } from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { ProductImage } from '../ProductImage/ProductImage';

export interface OrderSummaryLine {
  id: string;
  name: string;
  /** Transparent cut-out; absent = tinted square. */
  imageSrc?: string;
  category?: StoreCategory;
  /** Already formatted: « 2 pièces », « 500 g ». */
  quantity: string;
  /** Weighed (vrac) line: the quantity is a request and the total an estimate. */
  estimated?: boolean;
  /** Line total TTC, integer micro-euros, computed by the app. */
  total: number;
}

export interface OrderSummaryLabels {
  title: string;
  estimated: string;
  total: string;
  estimatedTotal: string;
  estimateNote: string;
  slot: string;
}

const DEFAULT_LABELS: OrderSummaryLabels = {
  title: 'Votre commande',
  estimated: 'estimé',
  total: 'Total TTC',
  estimatedTotal: 'Total estimé TTC',
  estimateNote: 'Le prix final dépend du poids réel pesé en magasin.',
  slot: 'Retrait',
};

export interface OrderSummaryProps extends CommonProps {
  lines: OrderSummaryLine[];
  /** Order total TTC, integer micro-euros, computed by the app. */
  total: number;
  /** Chosen pickup slot, already formatted (« mardi 29/12 à 10:30 »). */
  slot?: string;
  labels?: Partial<OrderSummaryLabels>;
}

/** Lines of an order with estimated amounts, total and pickup slot. */
export function OrderSummary({
  lines,
  total,
  slot,
  labels,
  className,
  id,
  'data-testid': testId,
}: OrderSummaryProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const titleId = useId();
  assertMicros(total, 'total');
  const estimated = lines.some((line) => line.estimated);
  return (
    <section
      className={cx('kl-osum', className)}
      id={id}
      data-testid={testId}
      aria-labelledby={titleId}
    >
      <h2 id={titleId} className="heading">
        {l.title}
      </h2>
      <ul className="kl-olines">
        {lines.map((line) => {
          assertMicros(line.total, 'line total');
          return (
            <li key={line.id} className="kl-oline">
              <ProductImage
                src={line.imageSrc}
                alt=""
                category={line.category}
                fit="contain"
                className="kl-oline__img"
              />
              <div className="kl-oline__main">
                <b>{line.name}</b>
                <small>
                  {line.quantity}
                  {line.estimated ? ` (${l.estimated})` : ''}
                </small>
              </div>
              <span className="kl-oline__total">
                {line.estimated ? '≈\u00a0' : ''}
                {eur(line.total)}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="kl-ototal">
        <span>{estimated ? l.estimatedTotal : l.total}</span>
        <output>
          {estimated ? '≈\u00a0' : ''}
          {eur(total)}
        </output>
      </div>
      {estimated && <p className="kl-osum__note">{l.estimateNote}</p>}
      {slot && (
        <p className="kl-osum__slot">
          <Icon name="clock" size={20} />
          <span>
            {l.slot} : <b>{slot}</b>
          </span>
        </p>
      )}
    </section>
  );
}
