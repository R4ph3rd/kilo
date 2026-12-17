import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { EmptyState } from '../EmptyState/EmptyState';
import { centsToMicros, eur, microsToCents } from '../eur/eur';
import { TicketLine, type TicketLineProps } from '../TicketLine/TicketLine';

/** A ticket line. The optional `id` is used as the React key (falls back to the index). */
export type TicketPanelLine = Omit<TicketLineProps, 'onRemove' | 'selected' | 'onSelect'> & {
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
  /** Called with the line index and, when the line has one, its id. */
  onRemove?: (index: number, id?: string) => void;
  /** Id of the selected line. Only lines with an `id` can be selected. */
  selectedLineId?: string;
  /** Makes lines with an `id` selectable. Called with the id of the line that was touched. */
  onSelectLine?: (id: string) => void;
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
  selectedLineId,
  onSelectLine,
  className,
  id,
  'data-testid': testId,
}: TicketPanelProps) {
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
      <div className="kl-ticket__lines">
        {lines.length ? (
          lines.map((l, i) => {
            const { id: lineId, ...line } = l;
            return (
              <TicketLine
                key={lineId ?? i}
                {...line}
                selected={lineId !== undefined && lineId === selectedLineId}
                onSelect={
                  onSelectLine && lineId !== undefined ? () => onSelectLine(lineId) : undefined
                }
                onRemove={() => onRemove?.(i, lineId)}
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
