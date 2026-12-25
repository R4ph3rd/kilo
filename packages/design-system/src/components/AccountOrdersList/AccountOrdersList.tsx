import { cx, type CommonProps } from '../../internal/cx';
import { EmptyState } from '../EmptyState/EmptyState';
import { assertMicros, eur } from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { OrderStatusBadge } from '../OrderStatusBadge/OrderStatusBadge';
import type { OrderStatus } from '../OrderStatusBadge/orderStatus';

export interface AccountOrder {
  id: string;
  /** « K-4821 » */
  number: string;
  /** Already formatted date (« 29/12/2026 »). */
  placedAt: string;
  /** Already formatted pickup slot. */
  slot?: string;
  /** Integer micro-euros. */
  total: number;
  estimated?: boolean;
  status: OrderStatus;
}

export interface AccountOrdersListLabels {
  list: string;
  emptyTitle: string;
  emptyText: string;
  placedOn: (date: string) => string;
  pickup: (slot: string) => string;
}

const DEFAULT_LABELS: AccountOrdersListLabels = {
  list: 'Mes commandes',
  emptyTitle: 'Aucune commande',
  emptyText: 'Vos commandes apparaîtront ici après votre premier achat.',
  placedOn: (date) => `Commandée le ${date}`,
  pickup: (slot) => `Retrait ${slot}`,
};

export interface AccountOrdersListProps extends CommonProps {
  /** Shown in the order given (the app puts the newest first). */
  orders: AccountOrder[];
  /** With it, each order is a button that opens the order. */
  onOpen?: (id: string) => void;
  labels?: Partial<AccountOrdersListLabels>;
}

/** Past orders of a customer with status chips. */
export function AccountOrdersList({
  orders,
  onOpen,
  labels,
  className,
  id,
  'data-testid': testId,
}: AccountOrdersListProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  if (!orders.length) {
    return (
      <EmptyState
        icon="cart"
        title={l.emptyTitle}
        className={className}
        id={id}
        data-testid={testId}
      >
        {l.emptyText}
      </EmptyState>
    );
  }
  return (
    <ul className={cx('kl-orders', className)} id={id} data-testid={testId} aria-label={l.list}>
      {orders.map((o) => {
        assertMicros(o.total, 'order total');
        const body = (
          <>
            <span className="kl-orders__main">
              <b>{o.number}</b>
              <small>{l.placedOn(o.placedAt)}</small>
              {o.slot && <small>{l.pickup(o.slot)}</small>}
            </span>
            <span className="kl-orders__side">
              <b>
                {o.estimated ? '≈\u00a0' : ''}
                {eur(o.total)}
              </b>
              <OrderStatusBadge status={o.status} />
            </span>
          </>
        );
        return (
          <li key={o.id}>
            {onOpen ? (
              <button type="button" className="kl-orders__row" onClick={() => onOpen(o.id)}>
                {body}
                <Icon name="chevron-right" />
              </button>
            ) : (
              <div className="kl-orders__row">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
