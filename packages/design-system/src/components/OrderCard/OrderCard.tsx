import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button, type ButtonProps } from '../Button/Button';
import { assertMicros, eur } from '../eur/eur';
import { Icon, type IconName } from '../Icon/Icon';
import { OrderStatusBadge } from '../OrderStatusBadge/OrderStatusBadge';
import { lineCountLabel, type OrderStatus } from '../OrderStatusBadge/orderStatus';

export interface OrderCardLabels {
  isNew: string;
  accept: string;
  ready: string;
  collect: string;
  cancel: string;
  details: string;
  pickup: string;
  lines: (n: number) => string;
  estimated: string;
}

const DEFAULT_LABELS: OrderCardLabels = {
  isNew: 'Nouveau',
  accept: 'Accepter',
  ready: 'Marquer prête',
  collect: 'Encaisser',
  cancel: 'Annuler',
  details: 'Détail',
  pickup: 'Retrait',
  lines: lineCountLabel,
  estimated: 'estimé',
};

export interface OrderCardProps extends CommonProps {
  /** « K-4821 » */
  number: string;
  /** Customer display name (fetched from the server by the app); absent offline. */
  customer?: ReactNode;
  /** Already formatted slot (« Aujourd'hui 10:30 »). */
  slot: string;
  lineCount: number;
  /** Integer micro-euros. */
  total: number;
  estimated?: boolean;
  status: OrderStatus;
  /** Not yet seen: highlighted with a « Nouveau » badge. */
  isNew?: boolean;
  /** An action of this order is running: its buttons are busy. */
  busy?: boolean;
  onAccept?: () => void;
  onReady?: () => void;
  onCollect?: () => void;
  onCancel?: () => void;
  onOpen?: () => void;
  labels?: Partial<OrderCardLabels>;
}

type Primary = {
  label: string;
  run?: () => void;
  variant: ButtonProps['variant'];
  icon: IconName;
};

/** One order of the till queue: one primary action according to its status. */
export function OrderCard({
  number,
  customer,
  slot,
  lineCount,
  total,
  estimated,
  status,
  isNew,
  busy,
  onAccept,
  onReady,
  onCollect,
  onCancel,
  onOpen,
  labels,
  className,
  id,
  'data-testid': testId,
}: OrderCardProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  assertMicros(total, 'total');
  const primary: Primary | undefined =
    status === 'placed'
      ? { label: l.accept, run: onAccept, variant: 'primary', icon: 'check' }
      : status === 'accepted'
        ? { label: l.ready, run: onReady, variant: 'primary', icon: 'box' }
        : status === 'ready'
          ? { label: l.collect, run: onCollect, variant: 'pay', icon: 'cash' }
          : undefined;
  const open = status !== 'collected' && status !== 'cancelled';
  return (
    <article
      className={cx('kl-ocard', isNew && 'is-new', className)}
      id={id}
      data-testid={testId}
      data-status={status}
      aria-label={number}
    >
      <header>
        <b className="heading">{number}</b>
        <span className="kl-ocard__badges">
          {isNew && (
            <Badge tone="blush" icon="sparkles">
              {l.isNew}
            </Badge>
          )}
          <OrderStatusBadge status={status} />
        </span>
      </header>
      {customer && <p className="kl-ocard__customer">{customer}</p>}
      <p className="kl-ocard__slot">
        <Icon name="clock" />
        <span>
          {l.pickup} : <b>{slot}</b>
        </span>
      </p>
      <p className="kl-ocard__sum">
        <span>{l.lines(lineCount)}</span>
        <output>
          {estimated ? '≈\u00a0' : ''}
          {eur(total)}
          {estimated && <small> {l.estimated}</small>}
        </output>
      </p>
      {primary?.run && (
        <Button
          variant={primary.variant}
          icon={primary.icon}
          size="lg"
          block
          loading={busy}
          onClick={primary.run}
        >
          {primary.label}
        </Button>
      )}
      {(onOpen || (onCancel && open)) && (
        <div className="kl-ocard__aux">
          {onOpen && (
            <Button variant="secondary" icon="list" onClick={onOpen}>
              {l.details}
            </Button>
          )}
          {onCancel && open && (
            <Button variant="ghost" icon="x" disabled={busy} onClick={onCancel}>
              {l.cancel}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
