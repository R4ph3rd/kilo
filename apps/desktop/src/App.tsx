import {
  Button,
  EmptyState,
  PageLayout,
  SideNav,
  Stack,
  TopBar,
  type IconName,
} from '@kilo/design-system';
import type { EventStore, ProductLookup, SyncFetch, SyncTransport } from '@kilo/db';
import type { User } from '@kilo/core';
import { useT } from './i18n';
import type { MessageKey } from './i18n/fr';
import { navigate, ROUTES, useRoute, type Route } from './app/router';
import { PrintProvider, usePrint } from './app/print';
import { ServicesProvider, useServices } from './app/services';
import { useSync } from './app/sync';
import { useTheme } from './app/theme';
import { canOpen } from './app/access';
import { AuthGate } from './features/auth/AuthGate';
import { StorageError } from './features/auth/StorageError';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { ReceivingScreen } from './features/receiving/ReceivingScreen';
import { RegisterScreen } from './features/register/RegisterScreen';
import { StockScreen } from './features/stock/StockScreen';

const ICONS: Record<Route, IconName> = {
  sale: 'grid',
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
  const { session } = useServices();
  const { printing } = usePrint();
  useTheme();
  const role = session.user?.role;
  const items = ROUTES.filter((id) => role !== undefined && canOpen(role, id)).map((id) => ({
    id,
    label: t(`nav.${id}` as MessageKey),
    icon: ICONS[id],
  }));
  // A print view replaces the whole shell so the paper carries only the document.
  if (printing) return <Section route={route} />;
  return (
    <PageLayout
      nav={<SideNav items={items} active={route} onSelect={(id) => navigate(id as Route)} />}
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
        <Section route={route} />
      </Stack>
    </PageLayout>
  );
}

export function App({
  store,
  lookup,
  clock,
  initialUser,
  transport,
  device,
  fetch,
  requireIdentityChoice,
}: {
  store?: EventStore;
  lookup?: ProductLookup;
  clock?: () => string;
  /** Test hook: start with this user signed in. */
  initialUser?: User;
  /** Test hook: replaces the HTTP sync transport. */
  transport?: SyncTransport;
  device?: string;
  /** Test hook: fetch used for pairing and sync. */
  fetch?: SyncFetch;
  /** Test hook: show the first-run choice even with an injected store. */
  requireIdentityChoice?: boolean;
}) {
  return (
    <ServicesProvider
      store={store}
      lookup={lookup}
      clock={clock}
      initialUser={initialUser}
      transport={transport}
      device={device}
      fetch={fetch}
      requireIdentityChoice={requireIdentityChoice}
    >
      <PrintProvider>
        <AuthGate>
          <Shell />
        </AuthGate>
      </PrintProvider>
    </ServicesProvider>
  );
}
