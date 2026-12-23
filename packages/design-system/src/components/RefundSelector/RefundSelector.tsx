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
  /** Short note under the line, same look as `TicketLine.marker` (for example « Contrôle de stock »). */
  marker?: string;
}

export type RefundQuantities = Record<string, number>;

/**
 * Visible copy. `{ticket}`, `{name}` and `{amount}` are replaced by the ticket number, the line
 * name and the formatted total.
 */
export interface RefundSelectorLabels {
  title: string;
  total: string;
  refundLine: string;
  quantityOf: string;
  alreadyRefunded: string;
  selectLines: string;
  /** Single button of the legacy form (no `methods`). */
  confirm: string;
  /** Checkbox « Remettre en stock ». */
  restock: string;
  /** Heading of the action group. */
  refundWith: string;
}

const DEFAULT_LABELS: RefundSelectorLabels = {
  title: 'Retour du ticket {ticket}',
  total: 'À rembourser',
  refundLine: 'Rembourser {name}',
  quantityOf: 'Quantité à rembourser : {name}',
  alreadyRefunded: 'Déjà remboursée',
  selectLines: 'Sélectionnez des lignes',
  confirm: 'Rembourser {amount}',
  restock: 'Remettre en stock',
  refundWith: 'Mode de remboursement',
};

/** A refund action: one button per payment method. */
export interface RefundMethod {
  /** Identifier given back to `onRefund` (for example `cash`, `card`). */
  method: string;
  /** Visible text. `{amount}` is replaced by the formatted total (R-C2): « Rembourser en espèces {amount} ». */
  label: string;
  /** The button of the preferred method is the primary one (default: the first). */
  primary?: boolean;
  disabled?: boolean;
}

const fill = (t: string, v: Record<string, string>) =>
  t.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m);

export interface RefundSelectorProps extends CommonProps {
  /** Number of the original ticket, shown in the title. */
  ticket: string;
  lines: RefundLine[];
  /** Quantity to refund per line id (controlled). */
  value?: RefundQuantities;
  defaultValue?: RefundQuantities;
  onChange?: (value: RefundQuantities) => void;
  /**
   * @deprecated Single « Rembourser » button, used only when `methods` is absent. Pass `methods`
   * and `onRefund` instead.
   */
  onConfirm?: (value: RefundQuantities) => void;
  /** One action button per refund method, replacing the single button. Enables the restock checkbox. */
  methods?: RefundMethod[];
  /** A method button was pressed. `restock` is the state of « Remettre en stock ». */
  onRefund?: (method: string, value: RefundQuantities, options: { restock: boolean }) => void;
  /** Restock checkbox (controlled when set). Default checked. */
  restock?: boolean;
  defaultRestock?: boolean;
  onRestockChange?: (restock: boolean) => void;
  /**
   * Refund amount of `qty` units of a line, integer micro-euros (pro-rata, rounded by the caller).
   * When given, each row and the total use it; the total is the sum over lines. Without it the
   * amount is the cent-rounded `unitAmount` times `qty`.
   */
  amountOf?: (lineId: string, qty: number) => number;
  /** Partial override of the copy (already translated). */
  labels?: Partial<RefundSelectorLabels>;
}

/** Refund of selected lines and quantities of a past ticket. Presentational. */
export function RefundSelector({
  ticket,
  lines,
  value,
  defaultValue = {},
  onChange,
  onConfirm,
  methods,
  onRefund,
  restock,
  defaultRestock = true,
  onRestockChange,
  amountOf,
  labels,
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
  const [innerRestock, setInnerRestock] = useState(defaultRestock);
  const restockOn = restock ?? innerRestock;
  const t = { ...DEFAULT_LABELS, ...labels };
  // Without amountOf: cent-rounded unit amount times quantity, like the ticket total.
  const amount = (l: RefundLine, qty: number) =>
    amountOf ? amountOf(l.id, qty) : centsToMicros(microsToCents(l.unitAmount) * qty);
  const total = lines.reduce((s, l) => s + amount(l, cur[l.id] ?? 0), 0);
  const count = lines.reduce((s, l) => s + ((cur[l.id] ?? 0) > 0 ? 1 : 0), 0);
  return (
    <section
      className={cx('kl-refund', className)}
      id={id}
      data-testid={testId}
      aria-label={fill(t.title, { ticket })}
    >
      <h3 className="heading">{fill(t.title, { ticket })}</h3>
      <ul className="kl-refund__lines">
        {lines.map((l) => {
          const max = Math.max(0, l.sold - (l.refunded ?? 0));
          const qty = cur[l.id] ?? 0;
          return (
            <li key={l.id} className="kl-refund__row">
              <div className="kl-refund__name">
                <b>{l.name}</b>
                <small>{l.detail}</small>
                {l.marker && (
                  <Badge tone="amber" icon="alert" className="kl-line__marker">
                    {l.marker}
                  </Badge>
                )}
              </div>
              <div className="kl-refund__ctl">
                {max === 0 ? (
                  <Badge>{t.alreadyRefunded}</Badge>
                ) : l.weighed || max === 1 ? (
                  <Checkbox
                    hideLabel
                    label={fill(t.refundLine, { name: l.name })}
                    checked={qty > 0}
                    onChange={(e) => set(l.id, e.target.checked ? 1 : 0)}
                  />
                ) : (
                  <QuantityStepper
                    label={fill(t.quantityOf, { name: l.name })}
                    value={qty}
                    min={0}
                    max={max}
                    onChange={(n) => set(l.id, n)}
                  />
                )}
              </div>
              <output>{eur(amount(l, qty))}</output>
            </li>
          );
        })}
      </ul>
      <div className="kl-refund__total">
        <span className="heading">{t.total}</span>
        <output className="display-lg">{eur(total)}</output>
      </div>
      {methods ? (
        <>
          <Checkbox
            label={t.restock}
            checked={restockOn}
            onChange={(e) => {
              setInnerRestock(e.target.checked);
              onRestockChange?.(e.target.checked);
            }}
          />
          <div className="kl-refund__actions" role="group" aria-label={t.refundWith}>
            {methods.map((m, i) => (
              <Button
                key={m.method}
                variant={(m.primary ?? i === 0) ? 'primary' : 'secondary'}
                size="lg"
                disabled={count === 0 || m.disabled}
                onClick={() => onRefund?.(m.method, cur, { restock: restockOn })}
              >
                {fill(m.label, { amount: eur(total) })}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <Button
          variant="primary"
          size="xl"
          block
          disabled={count === 0}
          onClick={() => onConfirm?.(cur)}
        >
          {count === 0 ? t.selectLines : fill(t.confirm, { amount: eur(total) })}
        </Button>
      )}
    </section>
  );
}
