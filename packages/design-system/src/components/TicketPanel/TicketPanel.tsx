import { useEffect, useRef, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { EmptyState } from '../EmptyState/EmptyState';
import { centsToMicros, eur, microsToCents } from '../eur/eur';
import { TicketLine, type TicketLineProps } from '../TicketLine/TicketLine';

/** A ticket line. The optional `id` is used as the React key (falls back to the index). */
export type TicketPanelLine = Omit<
  TicketLineProps,
  'actions' | 'open' | 'onOpenChange' | 'labels'
> & {
  id?: string;
};

export interface TicketPanelProps extends CommonProps {
  /** Working number of the ticket, shown in the title. */
  number: string;
  /** Fiscal ticket number once assigned (already formatted), shown in the header next to the count. */
  ticketNumber?: string;
  lines?: TicketPanelLine[];
  /** Integer micro-euros, displayed rounded to the cent. */
  discount?: number;
  onPay?: () => void;
  onHold?: () => void;
  onDiscount?: () => void;
  /** Swipe action « Supprimer » on a line. Called with the line index and, when it has one, its id. */
  onRemove?: (index: number, id?: string) => void;
  /** Swipe action « Remise » on a line. Called with the line index and, when it has one, its id. */
  onDiscountLine?: (index: number, id?: string) => void;
  /** Key of the line whose swipe actions are open (its `id`, or its index as a string). Controlled when defined: pass `null` for none open. Omit it for uncontrolled (then `onOpenLineChange` only reports). */
  openLineId?: string | null;
  onOpenLineChange?: (key: string | null) => void;
  /** Words of the swipe buttons, already translated (French defaults). */
  lineLabels?: TicketLineProps['labels'];
}

export function TicketPanel({
  number,
  ticketNumber,
  lines = [],
  discount = 0,
  onPay,
  onHold,
  onDiscount,
  onRemove,
  onDiscountLine,
  openLineId,
  onOpenLineChange,
  lineLabels,
  className,
  id,
  'data-testid': testId,
}: TicketPanelProps) {
  const [innerOpen, setInnerOpen] = useState<string | null>(null);
  const openKey = openLineId !== undefined ? openLineId : innerOpen;
  const setOpenKey = (k: string | null) => {
    setInnerOpen(k);
    onOpenLineChange?.(k);
  };
  const listRef = useRef<HTMLDivElement>(null);
  const count = lines.length;
  const prevCount = useRef(count);
  // The newest line scrolls into view, so the cashier sees what was just added. Only the list is
  // scrolled: `scrollIntoView` would also scroll the ancestors and push the top bar off screen.
  useEffect(() => {
    const list = listRef.current;
    if (list && count > prevCount.current) list.scrollTop = list.scrollHeight;
    prevCount.current = count;
  }, [count]);
  const active = lines.filter((l) => !l.voided);
  // The total is summed from the cent-rounded displayed amounts, so it always equals the
  // sum of the displayed lines minus the displayed discount, in dev and in production.
  const discountCents = microsToCents(discount);
  const total = centsToMicros(
    active.reduce((s, l) => s + microsToCents(l.total), 0) - discountCents,
  );
  return (
    <aside
      className={cx('kl-ticket', className)}
      id={id}
      data-testid={testId}
      aria-label="Ticket en cours"
    >
      <header>
        <b className="heading">Ticket {number}</b>
        <span className="caption">
          {ticketNumber && <span className="kl-ticket__no">N° {ticketNumber} · </span>}
          {active.length} {active.length < 2 ? 'ligne' : 'lignes'}
        </span>
      </header>
      <div className="kl-ticket__lines" ref={listRef}>
        {lines.length ? (
          lines.map((l, i) => {
            const { id: lineId, ...line } = l;
            const key = lineId ?? String(i);
            const swipe = !l.voided && (onRemove || onDiscountLine);
            return (
              <TicketLine
                key={key}
                {...line}
                labels={lineLabels}
                open={openKey === key}
                onOpenChange={(o) => setOpenKey(o ? key : openKey === key ? null : openKey)}
                actions={
                  swipe
                    ? {
                        onDiscount: onDiscountLine && (() => onDiscountLine(i, lineId)),
                        onRemove: onRemove && (() => onRemove(i, lineId)),
                      }
                    : undefined
                }
              />
            );
          })
        ) : (
          <EmptyState icon="scan" title="Ticket vide">
            Scannez un article ou touchez une tuile.
          </EmptyState>
        )}
      </div>
      <footer>
        {discountCents > 0 && (
          <div className="kl-ticket__row">
            <span>Remise</span>
            <span>−{eur(discount)}</span>
          </div>
        )}
        <div className="kl-ticket__total">
          <span className="heading">Total</span>
          <output className="display-lg">{eur(total)}</output>
        </div>
        <div className="kl-ticket__aux">
          <Button variant="secondary" icon="pause" onClick={onHold} disabled={!lines.length}>
            En attente
          </Button>
          <Button variant="secondary" icon="percent" onClick={onDiscount} disabled={!lines.length}>
            Remise
          </Button>
        </div>
        <Button variant="pay" size="xl" block onClick={onPay} disabled={!lines.length}>
          Encaisser {eur(total)}
        </Button>
      </footer>
    </aside>
  );
}
