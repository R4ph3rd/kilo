import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { eur } from '../eur/eur';
import { IconButton } from '../IconButton/IconButton';

export interface TicketLineProps extends CommonProps {
  name: string;
  detail: string;
  /** Integer micro-euros. */
  total: number;
  voided?: boolean;
  onRemove?: () => void;
}

export function TicketLine({
  name,
  detail,
  total,
  voided,
  onRemove,
  className,
  id,
  'data-testid': testId,
}: TicketLineProps) {
  return (
    <div className={cx('kl-line', voided && 'is-void', className)} id={id} data-testid={testId}>
      <div>
        <b>{name}</b>
        <small>{detail}</small>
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
