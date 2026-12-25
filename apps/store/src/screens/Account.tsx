import { useCallback, useEffect, useState } from 'react';
import type { PublicOrder } from '@kilo/core';
import {
  AccountOrdersList,
  Banner,
  Button,
  Container,
  Dialog,
  Panel,
  ProgressBar,
  Stack,
  Text,
} from '@kilo/design-system';
import { AccountForm } from '../components/AccountForm';
import { PageTitle } from '../components/PageTitle';
import { PasswordForm } from '../components/PasswordForm';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { accountOrdersLabels } from '../i18n/labels';
import type { Account } from '../lib/account';
import { apiMessage, formatDate, formatSlot } from '../lib/checkout';
import { ApiError, clearOrderLinks, type OrderApi } from '../lib/orders';
import { href, navigate } from '../lib/route';

export function AccountPage({
  api,
  account,
  refreshAccount,
}: {
  api: OrderApi | null;
  account: Account;
  refreshAccount: () => Promise<void>;
}) {
  const { storefront, showNotice } = useStore();
  // Kept with their owner: another customer signing in never sees them.
  const [loaded, setLoaded] = useState<{ customerId: string; orders: PublicOrder[] }>();
  const [error, setError] = useState<string>();
  const [expired, setExpired] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [erased, setErased] = useState(false);
  const signedIn = account.state === 'signedIn';
  const customerId = account.state === 'signedIn' ? account.profile.customerId : undefined;
  const orders = loaded && loaded.customerId === customerId ? loaded.orders : undefined;

  const loadOrders = useCallback(() => {
    if (!api || !customerId) return;
    api.myOrders().then(
      (mine) => {
        setLoaded({ customerId, orders: mine });
        setError(undefined);
      },
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 401) {
          setExpired(t('auth.expired'));
          void refreshAccount();
        } else setError(apiMessage(e));
      },
    );
  }, [api, customerId, refreshAccount]);

  useEffect(() => loadOrders(), [loadOrders]);

  const signOut = async () => {
    setError(undefined);
    try {
      await api!.signOut();
    } catch (e) {
      // The session is forgotten on this device; an unreachable server keeps a cookie session.
      if (!(e instanceof ApiError && e.status === 401)) setError(apiMessage(e));
    }
    await refreshAccount();
  };

  const erase = async () => {
    setConfirming(false);
    setError(undefined);
    try {
      await api!.erase();
      clearOrderLinks();
      setErased(true);
      await refreshAccount();
    } catch (e) {
      setError(apiMessage(e));
    }
  };

  const title = <PageTitle title={t('page.account')} storeName={storefront.store.name} />;

  return (
    <Container gap={6}>
      {title}
      {erased && <Banner tone="success" title={t('account.erased')} />}
      {error && (
        <Banner
          tone="danger"
          title={t('error.title')}
          action={
            signedIn && !orders ? (
              <Button onClick={loadOrders}>{t('error.retry')}</Button>
            ) : undefined
          }
        >
          {error}
        </Banner>
      )}
      {!api ? (
        <Button onClick={showNotice}>{t('header.signIn')}</Button>
      ) : account.state === 'loading' ? (
        <ProgressBar label={t('account.loading')} />
      ) : account.state === 'anonymous' ? (
        <AccountForm api={api} onSignedIn={refreshAccount} notice={expired} />
      ) : (
        <Stack gap={6}>
          <Panel title={t('account.profile')}>
            <Stack gap={2}>
              <Text>{t('account.name', { value: account.profile.displayName })}</Text>
              <Text>{t('account.email', { value: account.profile.email })}</Text>
              <Text>
                {t('account.phone', {
                  value: account.profile.phone ?? t('account.phoneNone'),
                })}
              </Text>
              <Button variant="secondary" icon="log-out" onClick={() => void signOut()}>
                {t('account.signOut')}
              </Button>
            </Stack>
          </Panel>
          <Stack gap={3}>
            <h2 className="title">{t('account.orders')}</h2>
            {orders ? (
              <AccountOrdersList
                data-testid="account-orders"
                labels={accountOrdersLabels}
                orders={orders.map((o) => ({
                  id: o.orderId,
                  number: o.orderNumber,
                  placedAt: formatDate(o.placedAt),
                  slot: formatSlot(o.slot),
                  total: o.availableTotalMicros,
                  estimated: o.lines.some((l) => l.kind === 'weight' && !l.unavailable),
                  status: o.status,
                }))}
                onOpen={(id) => {
                  const o = orders.find((x) => x.orderId === id)!;
                  navigate(href.order(o.orderNumber, o.statusToken));
                }}
              />
            ) : (
              !error && <ProgressBar label={t('account.loading')} />
            )}
          </Stack>
          <PasswordForm
            api={api}
            onExpired={() => {
              setExpired(t('auth.expired'));
              void refreshAccount();
            }}
          />
          <Panel title={t('account.erase')}>
            <Stack gap={2}>
              <Text>{t('account.eraseText')}</Text>
              <Button variant="danger" onClick={() => setConfirming(true)}>
                {t('account.erase')}
              </Button>
            </Stack>
          </Panel>
        </Stack>
      )}
      {confirming && (
        <Dialog
          danger
          title={t('account.eraseTitle')}
          confirmLabel={t('account.eraseConfirm')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void erase()}
        >
          <Text>{t('account.eraseBody')}</Text>
        </Dialog>
      )}
    </Container>
  );
}
