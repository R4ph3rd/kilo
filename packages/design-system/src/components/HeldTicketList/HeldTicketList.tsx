import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { EmptyState } from '../EmptyState/EmptyState';
import { eur } from '../eur/eur';
import { IconButton } from '../IconButton/IconButton';

export interface HeldTicket {
  id: string;
  /** Working number of the ticket. */
  number: string;
  /** Number of active lines. */
  lines: number;
  /** Ticket total, integer micro-euros. */
  total: number;
  /** When it was put on hold, already formatted in store time (for example `10:42`). */
  heldAt: string;
}

export interface HeldTicketListProps extends CommonProps {
  tickets: HeldTicket[];
  /** Resume buttons are disabled (for example while another ticket with lines is open). */
  resumeDisabled?: boolean;
  onResume?: (id: string) => void;
  /** Cancel a held ticket. The app asks for confirmation with a Dialog and records a cancellation event. */
  onCancelTicket?: (id: string) => void;
}

/** Tickets put on hold. Shown in the order given: the list never reorders by itself. */
export function HeldTicketList({
  tickets,
  resumeDisabled,
  onResume,
  onCancelTicket,
  className,
  id,
  'data-testid': testId,
}: HeldTicketListProps) {
  if (!tickets.length) {
    return (
      <EmptyState
        icon="pause"
        title="Aucun ticket en attente"
        className={className}
        id={id}
        data-testid={testId}
      >
        Les tickets mis en attente apparaissent ici.
      </EmptyState>
    );
  }
  return (
    <ul
      className={cx('kl-held', className)}
      id={id}
      data-testid={testId}
      aria-label="Tickets en attente"
    >
      {tickets.map((t) => (
        <li key={t.id} className="kl-held__row">
          <div>
            <b>Ticket {t.number}</b>
            <small>
              {t.lines} lignes · en attente depuis {t.heldAt}
            </small>
          </div>
          <output>{eur(t.total)}</output>
          <Button
            variant="secondary"
            icon="return"
            disabled={resumeDisabled}
            onClick={() => onResume?.(t.id)}
            aria-label={`Reprendre le ticket ${t.number}`}
          >
            Reprendre
          </Button>
          <IconButton
            icon="trash"
            label={`Annuler le ticket ${t.number}`}
            onClick={() => onCancelTicket?.(t.id)}
          />
        </li>
      ))}
    </ul>
  );
}
