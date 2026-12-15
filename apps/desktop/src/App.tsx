import {
  Banner,
  Button,
  EmptyState,
  PageLayout,
  SideNav,
  Stack,
  TopBar,
  type IconName,
} from '@kilo/design-system';
import type { DraftStore, EventStore, ProductLookup, SyncFetch, SyncTransport } from '@kilo/db';
import type { User } from '@kilo/core';
import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n';
import type { MessageKey } from './i18n/fr';
import type { IdentityStore } from './app/identity';
import { navigate, ROUTES, useRoute, type Route } from './app/router';
import { RecoveryContext } from './app/recovery';
import { PrintProvider, usePrint } from './app/print';
import { ASIDE_ID } from './app/aside';
import type { Devices } from './app/services';
import { ServicesProvider, useKiloQuery, useServices } from './app/services';
import { useSync } from './app/sync';
import { useTheme } from './app/theme';
import { canOpen } from './app/access';
import { AuthGate } from './features/auth/AuthGate';
import { StorageError } from './features/auth/StorageError';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { ReceivingScreen } from './features/receiving/ReceivingScreen';
import { RegisterScreen } from './features/register/RegisterScreen';
import { ClosingScreen } from './features/pos/ClosingScreen';
import { PricingScreen } from './features/pricing/PricingScreen';
import { ReturnsScreen } from './features/pos/ReturnsScreen';
import { SaleScreen } from './features/pos/SaleScreen';
import { TicketPrintView } from './features/pos/TicketPrintView';
import { StockScreen } from './features/stock/StockScreen';
import { LabelsScreen } from './features/labels/LabelsScreen';

const ICONS: Record<Route, IconName> = {
  sale: 'grid',
  returns: 'return',
  closing: 'lock',
  reception: 'truck',
  stock: 'box',
  prices: 'tag',
  labels: 'printer',
  register: 'list',
  settings: 'settings',
};

function Section({ route }: { route: Route }) {
  const t = useT();
  const { session } = useServices();
  if (!session.user || !canOpen(session.user.role, route)) {
    return (
      <EmptyState icon="lock" title={t('auth.denied.title')}>
        {t('auth.denied.body')}
      </EmptyState>
    );
  }
  if (route === 'settings') return <SettingsScreen />;
  if (route === 'reception') return <ReceivingScreen />;
  if (route === 'stock') return <StockScreen />;
  if (route === 'register') return <RegisterScreen />;
  if (route === 'sale') return <SaleScreen />;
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

function Shell() {
  const t = useT();
  const route = useRoute();
  const sync = useSync();
  const { session, kilo, drafts } = useServices();
  const { printing, ticket } = usePrint();
  useTheme();
  const pendingPrices = useKiloQuery(async (k) => (await k.queries.pendingProposals()).length);
  // Once after sign-in: an open ticket left by a crash or a reload is recorded as abandoned.
  // The sections wait for it (a local read, never the network) so it cannot meet a new ticket.
  const [recovered, setRecovered] = useState(false);
  const [recoveredNotice, setRecoveredNotice] = useState(false);
  const recovering = useRef(false);
  useEffect(() => {
    if (!kilo || recovering.current) return;
    recovering.current = true;
    kilo
      .recoverOpenTicket(drafts)
      .then((e) => {
        if (e) setRecoveredNotice(true);
      })
      .catch(() => undefined)
      .finally(() => setRecovered(true));
  }, [kilo, drafts]);
  const role = session.user?.role;
  const items = ROUTES.filter((id) => role !== undefined && canOpen(role, id)).map((id) => ({
    id,
    label: t(`nav.${id}` as MessageKey),
    icon: ICONS[id],
  }));
  if (ticket) return <TicketPrintView />;
  const ready = recovered || !kilo;
  // A print view replaces the whole shell so the paper carries only the document.
  if (printing) return <Section route={route} />;
  return (
    <RecoveryContext.Provider value={ready}>
      <PageLayout
        nav={
          <SideNav
            items={items}
            active={route}
            badges={pendingPrices ? { prices: pendingPrices } : undefined}
            onSelect={(id) => navigate(id as Route)}
          />
        }
        aside={route === 'sale' ? <Stack id={ASIDE_ID} /> : undefined}
        top={
          <TopBar
            title={t(`nav.${route}` as MessageKey)}
            store={t('app.store')}
            user={session.user?.name}
            sync={sync.state}
            pending={sync.pending}
          >
            <Button variant="ghost" icon="log-out" onClick={session.signOut}>
              {t('auth.logout')}
            </Button>
          </TopBar>
        }
      >
        <Stack gap={4}>
          <StorageError />
          {recoveredNotice && (
            <Banner
              tone="info"
              title={t('pos.open.recovered')}
              action={
                <Button variant="secondary" onClick={() => setRecoveredNotice(false)}>
                  {t('common.ok')}
                </Button>
              }
            />
          )}
          <Section route={route} />
        </Stack>
      </PageLayout>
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
    >
      <PrintProvider>
        <AuthGate>
          <Shell />
        </AuthGate>
      </PrintProvider>
    </ServicesProvider>
  );
}
