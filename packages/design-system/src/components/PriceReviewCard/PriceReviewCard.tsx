import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import {
  centsToInput,
  centsToMicros,
  clampInput,
  eur,
  microsToCents,
  parseCents,
} from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { TextField } from '../TextField/TextField';

export interface PriceReviewCardTexts {
  cost?: string;
  current?: string;
  proposed?: string;
  /** Shown in place of the current price when `oldPrice` is absent (default « aucun »). */
  none?: string;
  accept?: string;
  adjust?: string;
  ignore?: string;
  /** Label of the amount input. */
  newPrice?: string;
  /** Confirm button of the adjust form. */
  apply?: string;
  cancel?: string;
  /** Floor refusal sentence, receives the formatted minimum (default « Prix minimal : 5,70 €/kg »). */
  floor?: (min: string) => string;
}

export interface PriceReviewCardProps extends CommonProps {
  product: string;
  cause: string;
  costChange: string;
  /** Integer micro-euros. Absent for a product with no price yet: shows `labels.none`. */
  oldPrice?: number;
  /** Integer micro-euros. */
  newPrice: number;
  unit?: string;
  /**
   * Floor (minimal price allowed by the margin rule), integer micro-euros. An adjusted price
   * under it is refused in the form and `onAdjust` is not called.
   */
  minPrice?: number;
  /** Force the floor refusal state (for example a refusal returned by the rules). Needs `minPrice`. */
  refused?: boolean;
  /** Opens the adjust form at first render. */
  defaultAdjusting?: boolean;
  /** Initial text of the amount input, French comma (for example `3,90`). Defaults to the proposed price. */
  defaultAdjustValue?: string;
  onAccept?: () => void;
  /** Called with the adjusted price in integer micro-euros, only when it passes the floor. */
  onAdjust?: (price: number) => void;
  onIgnore?: () => void;
  /** Visible text overrides (French defaults). */
  labels?: PriceReviewCardTexts;
}

export function PriceReviewCard({
  product,
  cause,
  oldPrice,
  newPrice,
  unit = 'kg',
  costChange,
  minPrice,
  refused,
  defaultAdjusting = false,
  defaultAdjustValue,
  onAccept,
  onAdjust,
  onIgnore,
  labels,
  className,
  id,
  'data-testid': testId,
}: PriceReviewCardProps) {
  const [adjusting, setAdjusting] = useState(defaultAdjusting);
  const [text, setText] = useState(defaultAdjustValue ?? centsToInput(microsToCents(newPrice)));
  const [submitted, setSubmitted] = useState(false);
  const entered = centsToMicros(parseCents(text));
  const belowFloor = minPrice !== undefined && entered < minPrice;
  const showFloor = minPrice !== undefined && (!!refused || (submitted && belowFloor));
  const floorText = (labels?.floor ?? ((min: string) => `Prix minimal : ${min}/${unit}`))(
    minPrice === undefined ? '' : eur(minPrice),
  );
  const apply = () => {
    setSubmitted(true);
    if (entered <= 0 || belowFloor) return;
    onAdjust?.(entered);
  };
  return (
    <article
      className={cx('kl-card kl-review', className)}
      id={id}
      data-testid={testId}
      aria-label={product}
    >
      <header>
        <b className="heading kl-review__name" title={product}>
          {product}
        </b>
        <Badge tone="amber" className="kl-review__cost">
          {labels?.cost ?? 'Coût'} {costChange}
        </Badge>
      </header>
      <p className="caption kl-review__cause" title={cause}>
        {cause}
      </p>
      <div className="kl-review__prices">
        <span>
          <small>{labels?.current ?? 'Actuel'}</small>
          {oldPrice === undefined ? <b>{labels?.none ?? 'aucun'}</b> : <s>{eur(oldPrice)}</s>}
        </span>
        <Icon name="chevron-right" />
        <span>
          <small>{labels?.proposed ?? 'Proposé'}</small>
          <b className="title">
            {eur(newPrice)}/{unit}
          </b>
        </span>
      </div>
      {showFloor && !adjusting && (
        <p className="kl-review__floor caption" role="alert">
          <Icon name="alert" size={16} />
          {floorText}
        </p>
      )}
      {adjusting && (
        <div className="kl-review__adjust">
          <TextField
            label={labels?.newPrice ?? 'Nouveau prix'}
            suffix={`€/${unit}`}
            inputMode="decimal"
            value={text}
            error={showFloor ? floorText : undefined}
            onChange={(e) => {
              setSubmitted(false);
              setText(clampInput(e.target.value));
            }}
          />
          <Button icon="check" onClick={apply}>
            {labels?.apply ?? 'Appliquer'}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setAdjusting(false);
              setSubmitted(false);
            }}
          >
            {labels?.cancel ?? 'Annuler'}
          </Button>
        </div>
      )}
      <footer>
        <Button icon="check" onClick={onAccept} disabled={!!refused && minPrice !== undefined}>
          {labels?.accept ?? 'Accepter'}
        </Button>
        {!adjusting && (
          <Button variant="secondary" onClick={() => setAdjusting(true)}>
            {labels?.adjust ?? 'Ajuster'}
          </Button>
        )}
        <Button variant="ghost" onClick={onIgnore}>
          {labels?.ignore ?? 'Ignorer'}
        </Button>
      </footer>
    </article>
  );
}
