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
  /** Number of copies. With `onCopiesChange` it is controlled; alone it is the initial value. */
  copies?: number;
  /** Called with the new count when the stepper changes. */
  onCopiesChange?: (copies: number) => void;
  /** Shows the count as text, without stepper (for example once the job is printed). */
  copiesReadOnly?: boolean;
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
  onCopiesChange,
  copiesReadOnly = false,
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
      {copiesReadOnly ? (
        <span className="kl-print__copies" data-testid="print-copies">
          {labels?.copies ?? 'Exemplaires'} : <b>{copies}</b>
        </span>
      ) : (
        <QuantityStepper
          {...(onCopiesChange ? { value: copies } : { defaultValue: copies })}
          onChange={onCopiesChange}
          min={1}
          label={labels?.copies ?? 'Exemplaires'}
        />
      )}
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
