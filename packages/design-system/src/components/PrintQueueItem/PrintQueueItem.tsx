import { cx, type CommonProps } from '../../internal/cx';
import { Badge, type Tone } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';

export type PrintStatus = 'pending' | 'printed' | 'error';

export interface PrintQueueItemProps extends CommonProps {
  product: string;
  type: string;
  reason: string;
  copies?: number;
  status?: PrintStatus;
  onPrint?: () => void;
}

const STATUS: Record<PrintStatus, [Tone, string]> = {
  pending: ['amber', 'À imprimer'],
  printed: ['leaf', 'Imprimée'],
  error: ['danger', 'Échec'],
};

export function PrintQueueItem({
  product,
  type,
  reason,
  copies = 1,
  status = 'pending',
  onPrint,
  className,
  id,
  'data-testid': testId,
}: PrintQueueItemProps) {
  const [tone, text] = STATUS[status];
  return (
    <div className={cx('kl-print', className)} id={id} data-testid={testId}>
      <Icon name="printer" size={24} />
      <div>
        <b>{product}</b>
        <small>
          {type} · {reason}
        </small>
      </div>
      <Badge tone={tone}>{text}</Badge>
      <QuantityStepper defaultValue={copies} min={1} label="Exemplaires" />
      <Button variant={status === 'pending' ? 'primary' : 'secondary'} onClick={onPrint}>
        {status === 'pending' ? 'Imprimer' : status === 'error' ? 'Réessayer' : 'Réimprimer'}
      </Button>
    </div>
  );
}
