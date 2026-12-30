import {
  Badge,
  Banner,
  Button,
  Dialog,
  EmptyState,
  PageLayout,
  SideNav,
  Stack,
  Text,
  TopBar,
  type IconName,
} from '@kilo/design-system';
import type {
  DraftStore,
  EventStore,
  ProductLookup,
  RecoverableTicket,
  SyncFetch,
  SyncTransport,
} from '@kilo/db';
import type { User } from '@kilo/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from './i18n';
import type { MessageKey } from './i18n/fr';
import type { IdentityStore } from './app/identity';
import { navigate, ROUTES, useRoute, type Route } from './app/router';
import { RecoveredLinesContext, RecoveryContext, type RecoveredLines } from './app/recovery';
import { errorMessage } from './lib/errors';
import { RecoverBanner } from './features/pos/RecoverBanner';
import { PrintProvider, usePrint } from './app/print';
import { ReadFailureNotice } from './app/ReadFailureNotice';
import { ASIDE_ID } from './app/aside';
import type { Devices } from './app/services';
import type { KeyPairStore } from './app/signer';
import type { ArchiveFetch } from './features/compliance/archives';
import type { Signer } from '@kilo/core';
import { ServicesProvider, useKiloQuery, useServices } from './app/services';
import { shownSyncState, useSync } from './app/sync';
import { UpdateNotice } from './features/sync/UpdateNotice';
import { useTheme } from './app/theme';
import { canOpen, isMobileIdentity } from './app/access';
import { AuthGate } from './features/auth/AuthGate';
import { StorageError } from './features/auth/StorageError';
import { ManagementScreen } from './features/management/ManagementScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { ReceivingScreen } from './features/receiving/ReceivingScreen';
import { ComplianceScreen } from './features/compliance/ComplianceScreen';
import { ErrorBoundary } from './features/compliance/ErrorBoundary';
import { StoreSetupGuide } from './features/settings/StoreSetupGuide';
import { RegisterScreen } from './features/register/RegisterScreen';
import { ClosingScreen } from './features/pos/ClosingScreen';
import { PricingScreen } from './features/pricing/PricingScreen';
import { ReturnsScreen } from './features/pos/ReturnsScreen';
import { SaleScreen } from './features/pos/SaleScreen';
import { TicketPrintView } from './features/pos/TicketPrintView';
import { ArrivalsContext, useOrderArrivals } from './features/orders/arrivals';
import { OrdersScreen } from './features/orders/OrdersScreen';
import { StockScreen } from './features/stock/StockScreen';
import { LabelsScreen } from './features/labels/LabelsScreen';

const ICONS: Record<Route, IconName> = {
  sale: 'grid',
  orders: 'cart',
  returns: 'return',
  closing: 'lock',
  reception: 'truck',
  stock: 'box',
  prices: 'tag',
  labels: 'printer',
  register: 'list',
  compliance: 'file-text',
  management: 'chart',
  settings: 'settings',
};

function Section({ route }: { route: Route }) {
  const t = useT();
  const { session, identity } = useServices();
  const mobile = isMobileIdentity(identity);
  const setup = useKiloQuery(async (k) => k.queries.storeSetup());
  if (!session.user || !canOpen(session.user.role, route, mobile)) {
    return (
      <EmptyState icon="lock" title={t('auth.denied.title')}>
        {t('auth.denied.body')}
      </EmptyState>
    );
  }
  // The till stays closed until the store name is set: the manager is guided, others are told.
  if (route === 'sale' && setup && !setup.complete) {
    return canOpen(session.user.role, 'settings') ? (
      <StoreSetupGuide />
    ) : (
      <EmptyState icon="lock" title={t('setup.incomplete.title')} data-testid="setup-incomplete">
        {t('setup.incomplete.body')}
      </EmptyState>
    );
  }
  if (route === 'compliance') return <ComplianceScreen />;
  if (route === 'settings') return <SettingsScreen />;
  if (route === 'management') return <ManagementScreen />;
  if (route === 'reception') return <ReceivingScreen />;
  if (route === 'stock') return <StockScreen />;
  if (route === 'register') return <RegisterScreen />;
  if (route === 'sale') return <SaleScreen />;
  if (route === 'orders') return <OrdersScreen />;
  if (route === 'returns') return <ReturnsScreen />;
  if (route === 'closing') return <ClosingScreen />;
  if (route === 'prices') return <PricingScreen />;
  if (route === 'labels') return <LabelsScreen />;
  return (
    <EmptyState icon={ICONS[route]} title={t(`empty.${route}.title` as MessageKey)}>
      {t(`empty.${route}.body` as MessageKey)}
    </EmptyState>
  );
}

/** A discreet notice in the top bar: it never moves the till's tiles. */
function NewOrderNotice({ number }: { number: string }) {
  const t = useT();
  return (
    <Button variant="secondary" icon="cart" onClick={() => navigate('orders')}>
      {t('orders.notice', { number })}
    </Button>
  );
}

function Shell() {
  const t = useT();
  const route = useRoute();
  const sync = useSync();
  const { session, kilo, drafts, reportError, identity, unpair } = useServices();
  const mobile = isMobileIdentity(identity);
  const setup = useKiloQuery(async (k) => k.queries.storeSetup());
  const { printing, ticket } = usePrint();
  useTheme();
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  // A phone is the only copy of its receipts until they sync: ask the browser to keep the data.
  useEffect(() => {
    if (!mobile) return;
    void navigator.storage?.persist?.().catch(() => false);
  }, [mobile]);
  const trialStore = useKiloQuery(async (k) => (await k.state()).trialStore);
  const arrivals = useOrderArrivals();
  const pendingPrices = useKiloQuery(async (k) => (await k.queries.pendingProposals()).length);
  // Once after sign-in: an open ticket left by a crash or a reload is recorded as abandoned.
  // The sections wait for it (a local read, never the network) so it cannot meet a new ticket.
  const [recovered, setRecovered] = useState(false);
  const [recoverable, setRecoverable] = useState<RecoverableTicket | null>(null);
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [recoverBusy, setRecoverBusy] = useState(false);
  const [recoveredLines, setRecoveredLines] = useState<RecoveredLines | null>(null);
  const forgetRecovered = useCallback(
    (recoveredFrom: string | undefined) => {
      setRecoveredLines((r) => (r && r.recoveredFrom === recoveredFrom ? null : r));
    },
    [setRecoveredLines],
  );
  const recoveredState = useMemo(
    () => ({ recovered: recoveredLines, forget: forgetRecovered }),
    [recoveredLines, forgetRecovered],
  );
  // Bumped after a recovery so the till remounts and reads the ticket now in the open slot.
  const [reopenKey, setReopenKey] = useState(0);
  const recovering = useRef(false);
  useEffect(() => {
    if (!kilo || recovering.current) return;
    recovering.current = true;
    kilo
      .recoverOpenTicket(drafts)
      .then(async (e) => {
        if (e) setRecoverable(await kilo.queries.recoverableAbandonedTicket());
      })
      .catch(() => undefined)
      .finally(() => setRecovered(true));
  }, [kilo, drafts]);
  const role = session.user?.role;
  const items = ROUTES.filter((id) => role !== undefined && canOpen(role, id, mobile)).map(
    (id) => ({
      id,
      label: t(`nav.${id}` as MessageKey),
      icon: ICONS[id],
    }),
  );
  const recover = async () => {
    if (!kilo || !recoverable) return;
    setRecoverBusy(true);
    setRecoverError(null);
    try {
      const r = await kilo.recoverAbandonedTicket(recoverable.ticketId, drafts);
      setRecoveredLines({
        recoveredFrom: r.recoveredFrom,
        lineIds: r.draft.lines.map((_, i) => String(i)),
      });
      setRecoverable(null);
      setReopenKey((n) => n + 1);
      navigate('sale');
    } catch (e) {
      setRecoverError(errorMessage(e));
    } finally {
      setRecoverBusy(false);
    }
  };
  if (ticket) return <TicketPrintView />;
  const ready = recovered || !kilo;
  // A print view replaces the whole shell so the paper carries only the document.
  if (printing) return <Section route={route} />;
  return (
    <RecoveryContext.Provider value={ready}>
      <RecoveredLinesContext.Provider value={recoveredState}>
        <ArrivalsContext.Provider value={arrivals}>
          <PageLayout
            nav={
              <SideNav
                items={items}
                active={route}
                badges={{ prices: pendingPrices ?? 0, orders: arrivals.toAccept }}
                onSelect={(id) => navigate(id as Route)}
              />
            }
            aside={route === 'sale' ? <Stack id={ASIDE_ID} /> : undefined}
            top={
              <TopBar
                title={t(`nav.${route}` as MessageKey)}
                store={t('app.store')}
                user={session.user?.name}
                sync={shownSyncState(sync)}
                pending={sync.pending}
              >
                {arrivals.latest && route !== 'orders' && role !== undefined && (
                  <NewOrderNotice number={arrivals.latest} />
                )}
                {trialStore && (
                  <Badge tone="amber" icon="info" data-testid="trial-badge">
                    {t('trial.badge')}
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  icon="log-out"
                  onClick={() => {
                    // A mobile device holds no PIN session: logging out also drops its device token.
                    if (mobile) setConfirmUnpair(true);
                    else session.signOut();
                  }}
                >
                  {t('auth.logout')}
                </Button>
              </TopBar>
            }
          >
            <Stack gap={4}>
              {confirmUnpair && (
                <Dialog
                  danger
                  title={t('auth.unpair.title')}
                  confirmLabel={t('auth.unpair.confirm')}
                  cancelLabel={t('common.cancel')}
                  onCancel={() => setConfirmUnpair(false)}
                  onConfirm={() => {
                    setConfirmUnpair(false);
                    unpair();
                    session.signOut();
                  }}
                >
                  <Stack gap={3}>
                    <Text as="p">{t('auth.unpair.body')}</Text>
                    {sync.pending > 0 && (
                      <Banner
                        tone="warning"
                        title={t('auth.unpair.pending', { count: sync.pending })}
                      >
                        {t('auth.unpair.pendingBody')}
                      </Banner>
                    )}
                  </Stack>
                </Dialog>
              )}
              <StorageError />
              {/* Not on the till: a banner would move the tiles of an open ticket (invariant 7). */}
              {route !== 'sale' && <UpdateNotice />}
              {route !== 'sale' && <ReadFailureNotice />}
              {setup &&
                setup.missing.length > 0 &&
                route !== 'settings' &&
                !(route === 'sale' && !setup.complete) &&
                role !== undefined &&
                canOpen(role, 'settings') && (
                  <Banner
                    tone="warning"
                    title={t('setup.banner.title')}
                    action={
                      <Button variant="secondary" onClick={() => navigate('settings')}>
                        {t('setup.banner.action')}
                      </Button>
                    }
                  >
                    {t('setup.banner.body')}
                  </Banner>
                )}
              {recoverable && (
                <RecoverBanner
                  ticket={recoverable}
                  error={recoverError}
                  busy={recoverBusy}
                  onRecover={() => void recover()}
                  onDismiss={() => {
                    setRecoverable(null);
                    setRecoverError(null);
                  }}
                />
              )}
              <ErrorBoundary
                key={`${route}-${reopenKey}`}
                onError={(k, d) => void reportError(k, d)}
              >
                <Section route={route} />
              </ErrorBoundary>
            </Stack>
          </PageLayout>
        </ArrivalsContext.Provider>
      </RecoveredLinesContext.Provider>
    </RecoveryContext.Provider>
  );
}

export function App({
  store,
  lookup,
  clock,
  initialUser,
  transport,
  device,
  devices,
  drafts,
  fetch,
  requireIdentityChoice,
  identityStore,
  signer,
  keyStore,
  archiveFetch,
}: {
  store?: EventStore;
  lookup?: ProductLookup;
  clock?: () => string;
  /** Test hook: start with this user signed in. */
  initialUser?: User;
  /** Test hook: replaces the HTTP sync transport. */
  transport?: SyncTransport;
  device?: string;
  /** Test hook: replaces the simulated scale, drawer and printer. */
  devices?: Partial<Devices>;
  /** Test hook: replaces the IndexedDB draft store. */
  drafts?: DraftStore;
  /** Test hook: fetch used for pairing and sync. */
  fetch?: SyncFetch;
  /** Test hook: show the first-run choice even with an injected store. */
  requireIdentityChoice?: boolean;
  /** Test hook: replaces the IndexedDB meta store holding the paired identity. */
  identityStore?: IdentityStore;
  /** Test hook: the register signer (an injected store otherwise runs unsigned). */
  signer?: Signer | null;
  /** Test hook: key store of the production signer path. */
  keyStore?: KeyPairStore;
  /** Test hook: fetch of the archive endpoints. */
  archiveFetch?: ArchiveFetch;
}) {
  return (
    <ServicesProvider
      store={store}
      lookup={lookup}
      clock={clock}
      initialUser={initialUser}
      transport={transport}
      device={device}
      devices={devices}
      drafts={drafts}
      fetch={fetch}
      requireIdentityChoice={requireIdentityChoice}
      identityStore={identityStore}
      signer={signer}
      keyStore={keyStore}
      archiveFetch={archiveFetch}
    >
      <PrintProvider>
        <AuthGate>
          <Shell />
        </AuthGate>
      </PrintProvider>
    </ServicesProvider>
  );
}
