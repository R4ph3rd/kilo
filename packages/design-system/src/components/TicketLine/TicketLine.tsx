import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { eur, microsToCents } from '../eur/eur';
import { IconButton } from '../IconButton/IconButton';

export interface TicketLineProps extends CommonProps {
  name: string;
  detail: string;
  /** Line amount after any line discount, integer micro-euros. */
  total: number;
  /**
   * Cancelled line: struck through with an Annulée badge, no remove button, and excluded from
   * the ticket total. It stays visible for the anti-fraud trace.
   */
  voided?: boolean;
  /** Line discount already applied to `total`, integer micro-euros. Hidden when it rounds to 0,00 €. */
  discount?: number;
  /** Bulk lines: container weight, string exactly as read (no unit, shown in kg). */
  tare?: string;
  /** Bulk lines: net weight, string exactly as read (no unit, shown in kg). */
  net?: string;
  /** Origin printed on the weighed label (already translated, for example « France »). */
  origin?: string;
  onRemove?: () => void;
}

export function TicketLine({
  name,
  detail,
  total,
  voided,
  discount = 0,
  tare,
  net,
  origin,
  onRemove,
  className,
  id,
  'data-testid': testId,
}: TicketLineProps) {
  const meta = [
    tare !== undefined && `Tare ${tare} kg`,
    net !== undefined && `Net ${net} kg`,
    origin && `Origine : ${origin}`,
  ].filter(Boolean);
  return (
    <div className={cx('kl-line', voided && 'is-void', className)} id={id} data-testid={testId}>
      <div>
        <b>{name}</b>
        <small>{detail}</small>
        {meta.length > 0 && <small className="kl-line__meta">{meta.join(' · ')}</small>}
        {microsToCents(discount) > 0 && (
          <small className="kl-line__discount">Remise −{eur(discount)}</small>
        )}
      </div>
      <output>{eur(total)}</output>
      {voided ? (
        <Badge>Annulée</Badge>
      ) : (
        <IconButton icon="trash" label={'Annuler la ligne ' + name} onClick={onRemove} />
      )}
    </div>
  );
}
