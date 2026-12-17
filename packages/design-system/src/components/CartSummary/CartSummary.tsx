import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { ActionFeedback } from '../ActionFeedback/ActionFeedback';
import { Button } from '../Button/Button';
import { assertMicros, eur } from '../eur/eur';

export interface CartSummaryLabels {
  subtotal: string;
  /** Singular for 0 and 1, plural otherwise (rule R-N2). */
  items: (count: number) => string;
  estimate: string;
}

const DEFAULT_LABELS: CartSummaryLabels = {
  subtotal: 'Sous-total TTC',
  items: (n) => `${n} ${n > 1 ? 'articles' : 'article'}`,
  estimate: 'Estimation : le prix final dépend du poids réel pesé en magasin.',
};

export interface CartSummaryProps extends CommonProps {
  itemsCount: number;
  /** Subtotal TTC, integer micro-euros. Computed by the app. */
  subtotal: number;
  /** The subtotal contains weighed products: shows ≈ and the estimate note. */
  estimated?: boolean;
  /** Primary action, naming the act (« Commander »). */
  ctaLabel: string;
  onCta?: () => void;
  ctaDisabled?: boolean;
  /** Pickup or payment information under the button. */
  note?: ReactNode;
  /** Item 17: confirmation shown under the button. */
  feedback?: string;
  feedbackKey?: string | number;
  labels?: Partial<CartSummaryLabels>;
}

/** Cart subtotal, item count and the one main action. */
export function CartSummary({
  itemsCount,
  subtotal,
  estimated,
  ctaLabel,
  onCta,
  ctaDisabled,
  note,
  feedback,
  feedbackKey,
  labels,
  className,
  id,
  'data-testid': testId,
}: CartSummaryProps) {
  assertMicros(subtotal, 'subtotal');
  const l = { ...DEFAULT_LABELS, ...labels };
  return (
    <div className={cx('kl-csum', className)} id={id} data-testid={testId}>
      <div className="kl-csum__row">
        <div>
          <p className="kl-csum__label">{l.subtotal}</p>
          <p className="kl-csum__count">{l.items(itemsCount)}</p>
        </div>
        <p className="kl-csum__total">
          {estimated ? '≈\u00a0' : ''}
          {eur(subtotal)}
        </p>
      </div>
      {estimated && <p className="kl-csum__note">{l.estimate}</p>}
      <div className="kl-csum__action">
        <Button variant="primary" size="lg" block disabled={ctaDisabled} onClick={onCta}>
          {ctaLabel}
        </Button>
        {feedback !== undefined && (
          <ActionFeedback message={feedback} triggerKey={feedbackKey} overlay />
        )}
      </div>
      {note && <div className="kl-csum__note">{note}</div>}
    </div>
  );
}
