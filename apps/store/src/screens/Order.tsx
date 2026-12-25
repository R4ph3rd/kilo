import { useCallback, useEffect, useState } from 'react';
import type { PublicOrder } from '@kilo/core';
import {
  Banner,
  Button,
  Container,
  Dialog,
  EmptyState,
  OrderStatusTimeline,
  OrderSummary,
  Panel,
  ProgressBar,
  Stack,
  Text,
  TextField,
} from '@kilo/design-system';
import { PageTitle } from '../components/PageTitle';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { summaryLabels } from '../i18n/labels';
import type { Account } from '../lib/account';
import { apiMessage, formatSlot, formatTime, orderSummaryLines, orderUrl } from '../lib/checkout';
import { parseHours, splitAddress } from '../lib/footer';
import { ApiError, loadOrderLinks, saveOrderLink, type OrderApi } from '../lib/orders';
import { href, navigate } from '../lib/route';

export const ORDER_POLL_MS = 30_000;

type Load =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'error'; message: string }
  | { state: 'ready'; order: PublicOrder };

export function OrderPage({
  api,
  account,
  number,
  token,
  justPlaced,
}: {
  api: OrderApi | null;
  account: Account;
  number: string;
  token: string;
  justPlaced: boolean;
}) {
  const { storefront } = useStore();
  // A link without its token still works on the device that placed the order.
  const statusToken = token || loadOrderLinks().find((l) => l.number === number)?.token || '';
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string>();
  const [erasing, setErasing] = useState(false);
  const [erased, setErased] = useState(false);
  const [eraseError, setEraseError] = useState<string>();
  /** True once we know the order belongs to an account (not a guest order). */
  const [ofAccount, setOfAccount] = useState(false);
  const orderId = load.state === 'ready' ? load.order.orderId : undefined;

  useEffect(() => {
    if (!api || !orderId || account.state !== 'signedIn') return;
    let cancelled = false;
    api.myOrders().then(
      (mine) => !cancelled && setOfAccount(mine.some((o) => o.orderId === orderId)),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [api, orderId, account.state]);

  const read = useCallback(async () => {
    if (!api || !statusToken) return setLoad({ state: 'missing' });
    try {
      const order = await api.order(number, statusToken);
      saveOrderLink({ number, token: statusToken });
      setLoad({ state: 'ready', order });
    } catch (e) {
      // A failed refresh keeps the last status on screen.
      setLoad((previous) =>
        previous.state === 'ready'
          ? previous
          : e instanceof ApiError && e.status === 404
            ? { state: 'missing' }
            : { state: 'error', message: apiMessage(e) },
      );
    }
  }, [api, number, statusToken]);

  const open =
    load.state === 'ready' &&
    load.order.status !== 'collected' &&
    load.order.status !== 'cancelled';

  useEffect(() => {
    void read();
  }, [read]);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => void read(), ORDER_POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && void read();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [open, read]);

  const { store } = storefront;
  const title = <PageTitle title={t('page.order')} storeName={store.name} />;

  if (load.state !== 'ready') {
    return (
      <Container gap={6}>
        {title}
        {load.state === 'loading' && <ProgressBar label={t('order.loading')} />}
        {load.state === 'missing' && (
          <EmptyState
            icon="search"
            title={t('order.notFoundTitle')}
            action={
              <Button variant="secondary" onClick={() => navigate(href.home())}>
                {t('privacy.back')}
              </Button>
            }
          >
            {t('order.notFoundText')}
          </EmptyState>
        )}
        {load.state === 'error' && (
          <Banner
            tone="danger"
            title={t('error.title')}
            action={<Button onClick={() => void read()}>{t('error.retry')}</Button>}
          >
            {load.message}
          </Banner>
        )}
      </Container>
    );
  }

  const { order } = load;
  const cancel = async () => {
    setConfirming(false);
    setCancelling(true);
    setError(undefined);
    try {
      setLoad({ state: 'ready', order: await api!.cancel(order.orderId, statusToken) });
    } catch (e) {
      setError(apiMessage(e));
      await read();
    }
    setCancelling(false);
  };

  const finished = order.status === 'collected' || order.status === 'cancelled';
  const erase = async () => {
    setErasing(false);
    setEraseError(undefined);
    try {
      await api!.eraseGuestOrder(order.orderNumber, statusToken);
      setErased(true);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'not_guest_order') setOfAccount(true);
      setEraseError(apiMessage(e));
    }
  };

  const detail =
    order.status === 'cancelled'
      ? [
          t(`order.cancelledBy.${order.cancelledBy ?? 'store'}`),
          order.cancelReason === 'out_of_stock' ||
          order.cancelReason === 'store_closed' ||
          order.cancelReason === 'not_collected'
            ? t(`order.reason.${order.cancelReason}`)
            : '',
        ]
          .filter(Boolean)
          .join(' ')
      : t('order.slot', { slot: formatSlot(order.slot) });

  return (
    <Container gap={6}>
      {title}
      <Stack gap={6}>
        {justPlaced && (
          <Banner tone="success" title={t('order.placedTitle')}>
            {t('order.payNote')}
          </Banner>
        )}
        <OrderStatusTimeline
          data-testid="order-timeline"
          orderNumber={order.orderNumber}
          status={order.status}
          times={{ placed: formatTime(order.placedAt) }}
          detail={detail}
        />
        <TextField
          label={t('order.keepLink')}
          readOnly
          value={orderUrl(order.orderNumber, order.statusToken)}
          onFocus={(e) => e.target.select()}
        />
        <OrderSummary
          data-testid="order-summary"
          labels={summaryLabels}
          lines={orderSummaryLines(order.lines)}
          total={order.availableTotalMicros}
          slot={formatSlot(order.slot)}
        />
        <Panel title={t('order.pickupTitle')}>
          <Stack gap={2}>
            <Text>{store.name}</Text>
            {splitAddress(store.address).map((line) => (
              <Text key={line}>{line}</Text>
            ))}
            {store.phone && <Text>{t('footer.phone', { phone: store.phone })}</Text>}
            {parseHours(store.hours).map((h) => (
              <Text key={h.days} variant="caption" muted>
                {`${h.days} ${h.hours}`.trim()}
              </Text>
            ))}
            {store.pickupInfo && <Text>{store.pickupInfo}</Text>}
          </Stack>
        </Panel>
        {error && (
          <Banner tone="danger" title={t('order.cancel')}>
            {error}
          </Banner>
        )}
        {open && (
          <Button variant="secondary" block onClick={() => void read()}>
            {t('order.refresh')}
          </Button>
        )}
        {order.cancellable && (
          <Button
            variant="danger"
            size="lg"
            block
            loading={cancelling}
            onClick={() => setConfirming(true)}
          >
            {t('order.cancel')}
          </Button>
        )}
        {erased && <Banner tone="success" title={t('guestErase.done')} />}
        {eraseError && (
          <Banner tone="danger" title={t('guestErase.failed')}>
            {eraseError}
          </Banner>
        )}
        {finished && !erased && !ofAccount && account.state !== 'loading' && (
          <Button variant="secondary" block onClick={() => setErasing(true)}>
            {t('guestErase.action')}
          </Button>
        )}
      </Stack>
      {erasing && (
        <Dialog
          danger
          title={t('guestErase.title')}
          confirmLabel={t('guestErase.confirm')}
          onCancel={() => setErasing(false)}
          onConfirm={() => void erase()}
        >
          <Text>{t('guestErase.body')}</Text>
        </Dialog>
      )}
      {confirming && (
        <Dialog
          danger
          title={t('order.cancelTitle', { number: order.orderNumber })}
          cancelLabel={t('order.cancelKeep')}
          confirmLabel={t('order.cancelConfirm')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void cancel()}
        >
          <Text>{t('order.cancelText')}</Text>
        </Dialog>
      )}
    </Container>
  );
}
