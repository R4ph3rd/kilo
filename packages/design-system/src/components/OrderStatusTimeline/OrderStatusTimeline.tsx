import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';
import { OrderStatusBadge } from '../OrderStatusBadge/OrderStatusBadge';
import { ORDER_STATUS_ICON, type OrderStatus } from '../OrderStatusBadge/orderStatus';

export interface OrderStatusTimelineLabels {
  number: string;
  steps: Record<OrderStatus, string>;
  done: string;
  current: string;
  upcoming: string;
}

const DEFAULT_LABELS: OrderStatusTimelineLabels = {
  number: 'Commande',
  steps: {
    placed: 'Commande passée',
    accepted: 'Acceptée par la boutique',
    ready: 'Prête à retirer',
    collected: 'Retirée',
    cancelled: 'Annulée',
  },
  done: 'fait',
  current: 'étape en cours',
  upcoming: 'à venir',
};

export interface OrderStatusTimelineProps extends CommonProps {
  /** Short order number, for example « K-4821 ». */
  orderNumber: string;
  status: OrderStatus;
  /** Already formatted time of each step reached (« 10:42 »). */
  times?: Partial<Record<OrderStatus, string>>;
  /** One sentence under the number (pickup slot, cancellation reason). */
  detail?: string;
  labels?: Partial<Omit<OrderStatusTimelineLabels, 'steps'>> & {
    steps?: Partial<Record<OrderStatus, string>>;
  };
}

const FLOW: OrderStatus[] = ['placed', 'accepted', 'ready', 'collected'];

/** Large order number and the steps of the order, current one highlighted. */
export function OrderStatusTimeline({
  orderNumber,
  status,
  times = {},
  detail,
  labels,
  className,
  id,
  'data-testid': testId,
}: OrderStatusTimelineProps) {
  const l = {
    ...DEFAULT_LABELS,
    ...labels,
    steps: { ...DEFAULT_LABELS.steps, ...labels?.steps },
  };
  // A cancelled order keeps the steps it reached, then ends.
  const steps: OrderStatus[] =
    status === 'cancelled'
      ? ['placed', ...(times.accepted ? (['accepted'] as const) : []), 'cancelled']
      : FLOW;
  const at = steps.indexOf(status);
  return (
    <div className={cx('kl-timeline', className)} id={id} data-testid={testId}>
      <p className="kl-timeline__number">
        <span>{l.number}</span>
        <b className="display-lg">{orderNumber}</b>
      </p>
      <OrderStatusBadge status={status} />
      {detail && <p className="kl-timeline__detail">{detail}</p>}
      <ol>
        {steps.map((step, i) => {
          const state = i < at ? 'done' : i === at ? 'current' : 'upcoming';
          return (
            <li
              key={step}
              className={cx('is-' + state, step === 'cancelled' && 'is-cancelled')}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="kl-timeline__dot">
                <Icon name={state === 'done' ? 'check' : ORDER_STATUS_ICON[step]} />
              </span>
              <span className="kl-timeline__label">
                {l.steps[step]}
                <span className="kl-sr"> ({l[state]})</span>
              </span>
              {times[step] && <span className="kl-timeline__time">{times[step]}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
