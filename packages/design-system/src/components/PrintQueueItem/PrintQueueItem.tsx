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
  /**
   * Blocked: the label cannot print yet (for example « Prix à valider »). Shows this reason with
   * a warning badge and no print action. Takes precedence over `status`.
   */
  blocked?: string;
  onPrint?: () => void;
  /** Visible text overrides (French defaults). */
  labels?: PrintQueueItemTexts;
}

export interface PrintQueueItemTexts {
  pending?: string;
  printed?: string;
  error?: string;
  blocked?: string;
  copies?: string;
  print?: string;
  reprint?: string;
  retry?: string;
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
  blocked,
  onPrint,
  labels,
  className,
  id,
  'data-testid': testId,
}: PrintQueueItemProps) {
  const [tone, text] = STATUS[status];
  const isBlocked = !!blocked;
  return (
    <div
      className={cx('kl-print', isBlocked && 'is-blocked', className)}
      id={id}
      data-testid={testId}
    >
      <Icon name={isBlocked ? 'lock' : 'printer'} size={24} />
      <div>
        <b>{product}</b>
        <small>
          {type} · {reason}
        </small>
        {isBlocked && (
          <span className="kl-print__why caption">
            <Icon name="alert" size={16} />
            {blocked}
          </span>
        )}
      </div>
      <Badge tone={isBlocked ? 'amber' : tone} icon={isBlocked ? 'lock' : undefined}>
        {isBlocked ? (labels?.blocked ?? 'Bloquée') : (labels?.[status] ?? text)}
      </Badge>
      <QuantityStepper defaultValue={copies} min={1} label={labels?.copies ?? 'Exemplaires'} />
      {!isBlocked && (
        <Button variant={status === 'pending' ? 'primary' : 'secondary'} onClick={onPrint}>
          {status === 'pending'
            ? (labels?.print ?? 'Imprimer')
            : status === 'error'
              ? (labels?.retry ?? 'Réessayer')
              : (labels?.reprint ?? 'Réimprimer')}
        </Button>
      )}
    </div>
  );
}
