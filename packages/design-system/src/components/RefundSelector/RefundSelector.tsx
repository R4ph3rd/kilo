import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Checkbox } from '../Checkbox/Checkbox';
import { centsToMicros, eur, microsToCents } from '../eur/eur';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';

export interface RefundLine {
  id: string;
  name: string;
  detail: string;
  /**
   * Amount of one unit as sold, integer micro-euros. For a weighed line the unit is the whole
   * line (`sold` is 1), so the weight is never edited (invariant 4).
   */
  unitAmount: number;
  /** Units sold on the original ticket. */
  sold: number;
  /** Units already refunded by earlier returns. */
  refunded?: number;
  /** Weighed line: refunded whole or not at all. */
  weighed?: boolean;
}

export type RefundQuantities = Record<string, number>;

export interface RefundSelectorProps extends CommonProps {
  /** Number of the original ticket, shown in the title. */
  ticket: string;
  lines: RefundLine[];
  /** Quantity to refund per line id (controlled). */
  value?: RefundQuantities;
  defaultValue?: RefundQuantities;
  onChange?: (value: RefundQuantities) => void;
  onConfirm?: (value: RefundQuantities) => void;
}

/** Refund of selected lines and quantities of a past ticket. Presentational. */
export function RefundSelector({
  ticket,
  lines,
  value,
  defaultValue = {},
  onChange,
  onConfirm,
  className,
  id,
  'data-testid': testId,
}: RefundSelectorProps) {
  const [inner, setInner] = useState<RefundQuantities>(defaultValue);
  const cur = value ?? inner;
  const set = (lineId: string, n: number) => {
    const next = { ...cur, [lineId]: n };
    setInner(next);
    onChange?.(next);
  };
  // Sum of cent-rounded line refunds, like the ticket total.
  const cents = lines.reduce((s, l) => s + microsToCents(l.unitAmount) * (cur[l.id] ?? 0), 0);
  const count = lines.reduce((s, l) => s + ((cur[l.id] ?? 0) > 0 ? 1 : 0), 0);
  return (
    <section
      className={cx('kl-refund', className)}
      id={id}
      data-testid={testId}
      aria-label={`Retour du ticket ${ticket}`}
    >
      <h3 className="heading">Retour du ticket {ticket}</h3>
      <ul className="kl-refund__lines">
        {lines.map((l) => {
          const max = Math.max(0, l.sold - (l.refunded ?? 0));
          const qty = cur[l.id] ?? 0;
          return (
            <li key={l.id} className="kl-refund__row">
              <div>
                <b>{l.name}</b>
                <small>{l.detail}</small>
              </div>
              {max === 0 ? (
                <Badge>Déjà remboursée</Badge>
              ) : l.weighed || max === 1 ? (
                <Checkbox
                  label={`Rembourser ${l.name}`}
                  checked={qty > 0}
                  onChange={(e) => set(l.id, e.target.checked ? 1 : 0)}
                />
              ) : (
                <QuantityStepper
                  label={`Quantité à rembourser : ${l.name}`}
                  value={qty}
                  min={0}
                  max={max}
                  onChange={(n) => set(l.id, n)}
                />
              )}
              <output>{eur(centsToMicros(microsToCents(l.unitAmount) * qty))}</output>
            </li>
          );
        })}
      </ul>
      <div className="kl-refund__total">
        <span className="heading">À rembourser</span>
        <output className="display-lg">{eur(centsToMicros(cents))}</output>
      </div>
      <Button
        variant="primary"
        size="xl"
        block
        disabled={count === 0}
        onClick={() => onConfirm?.(cur)}
      >
        {count === 0 ? 'Sélectionnez des lignes' : `Rembourser ${eur(centsToMicros(cents))}`}
      </Button>
    </section>
  );
}
