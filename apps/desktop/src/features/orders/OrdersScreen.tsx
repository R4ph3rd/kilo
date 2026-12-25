import { ORDER_CANCEL_REASONS, type Order, type OrderCancelReason } from '@kilo/core';
import {
  Banner,
  Dialog,
  OrderCard,
  OrderQueue,
  Select,
  Stack,
  Text,
  type OrderStatus,
} from '@kilo/design-system';
import { useEffect, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { useArrivals } from './arrivals';
import { bySlot, isEstimated, isTrialOrder, pickupDraft, servedCount, slotLabel } from './model';
import { OrderDetailDialog } from './OrderDetailDialog';
import { useContacts } from './useContacts';

const QUEUE: OrderStatus[] = ['placed', 'accepted', 'ready'];

/** « Commandes »: the online orders to accept, to prepare and ready for pickup. */
export function OrdersScreen() {
  const { kilo, drafts, now } = useServices();
  const { fresh, latest, markSeen, dismiss } = useArrivals();
  // Like the till grid (invariant 7): the order seen on screen never changes under the cashier's
  // finger. Orders that arrive later go after the others, until the screen is opened again.
  const rank = useRef<string[]>([]);
  const orders = useKiloQuery(async (k) => {
    const list = await k.queries.orders({ status: QUEUE });
    const known = new Set(rank.current);
    const added = list.filter((o) => !known.has(o.id)).sort(bySlot);
    rank.current = [...rank.current, ...added.map((o) => o.id)];
    const byId = new Map(list.map((o) => [o.id, o]));
    return rank.current.map((id) => byId.get(id)).filter((o): o is Order => !!o);
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [cancel, setCancel] = useState<{ id: string; number: string } | null>(null);
  const [reason, setReason] = useState<OrderCancelReason>('customer_request');
  const [blocked, setBlocked] = useState<'open' | 'held' | null>(null);
  const contacts = useContacts((orders ?? []).map((o) => o.id).filter((id) => !isTrialOrder(id)));
  // Visiting the screen answers the notice of the top bar.
  useEffect(() => {
    if (latest) dismiss();
  }, [latest, dismiss]);

  if (!kilo || !orders) return null;
  const byId = new Map(orders.map((o) => [o.id, o]));

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
      markSeen(id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const collect = (order: Order) =>
    run(order.id, async () => {
      const slot = await drafts.loadOpen();
      const open = slot?.draft;
      if (open && (open.lines.length > 0 || open.order)) {
        // The pickup of this very order is already on the till: go back to it.
        if (open.order?.orderId === order.id) navigate('sale');
        else setBlocked('open');
        return;
      }
      const held = await drafts.list();
      if (held.some((h) => h.draft.order?.orderId === order.id)) {
        setBlocked('held');
        return;
      }
      const till = await kilo.queries.orderTillDraft(order.id);
      if (!till || till.lines.length === 0) {
        setError(t('orders.err.nothing', { number: order.number }));
        return;
      }
      await drafts.clearOpen();
      await drafts.saveOpen(pickupDraft(till));
      navigate('sale');
    });

  const card = (order: Order) => {
    const c = contacts.byOrder.get(order.id);
    return (
      <OrderCard
        key={order.id}
        number={order.number}
        {...(c?.displayName && !c.erased ? { customer: c.displayName } : {})}
        slot={slotLabel(order.slot.start, now())}
        lineCount={servedCount(order)}
        total={order.availableTotalMicros}
        estimated={isEstimated(order)}
        status={order.status}
        isNew={fresh.has(order.id)}
        busy={busy === order.id}
        onAccept={() => void run(order.id, () => kilo.acceptOrder(order.id))}
        onReady={() => void run(order.id, () => kilo.markOrderReady(order.id))}
        onCollect={() => void collect(order)}
        onCancel={() => {
          setReason('customer_request');
          setCancel({ id: order.id, number: order.number });
        }}
        onOpen={() => {
          markSeen(order.id);
          setDetail(order.id);
        }}
        data-testid={`order-${order.number}`}
      />
    );
  };
  const column = (status: OrderStatus) => orders.filter((o) => o.status === status).map(card);
  const shown = detail ? byId.get(detail) : undefined;

  return (
    <Stack gap={4} data-testid="orders-screen">
      {error && <Banner tone="danger" title={error} />}
      {contacts.failure === 'offline' && <Banner tone="info" title={t('orders.contact.offline')} />}
      <OrderQueue
        incoming={column('placed')}
        preparing={column('accepted')}
        ready={column('ready')}
      />
      {shown && (
        <OrderDetailDialog
          order={shown}
          contact={contacts.byOrder.get(shown.id)}
          failure={contacts.failure}
          onUnavailable={(i) => void run(shown.id, () => kilo.markLineUnavailable(shown.id, i))}
          onClose={() => setDetail(null)}
        />
      )}
      {cancel && (
        <Dialog
          danger
          title={t('orders.cancel.title', { number: cancel.number })}
          confirmLabel={t('orders.cancel.confirm')}
          cancelLabel={t('orders.cancel.keep')}
          onCancel={() => setCancel(null)}
          onConfirm={() => {
            const id = cancel.id;
            setCancel(null);
            void run(id, () => kilo.cancelOrder(id, reason));
          }}
        >
          <Stack gap={3}>
            <Text>{t('orders.cancel.body')}</Text>
            <Select
              label={t('orders.cancel.reason')}
              value={reason}
              options={ORDER_CANCEL_REASONS.map((r) => ({
                value: r,
                label: t(`orders.cancel.reason.${r}`),
              }))}
              onChange={(e) => setReason(e.target.value as OrderCancelReason)}
            />
          </Stack>
        </Dialog>
      )}
      {blocked && (
        <Dialog
          title={t(`orders.blocked.${blocked}.title`)}
          confirmLabel={t('orders.blocked.goTill')}
          onCancel={() => setBlocked(null)}
          onConfirm={() => {
            setBlocked(null);
            navigate('sale');
          }}
        >
          {t(`orders.blocked.${blocked}.body`)}
        </Dialog>
      )}
    </Stack>
  );
}
