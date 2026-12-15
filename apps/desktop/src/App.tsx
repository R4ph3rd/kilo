import {
  Button,
  Banner,
  EmptyState,
  Inline,
  PageLayout,
  SideNav,
  Stack,
  Toggle,
  TopBar,
  type IconName,
} from '@kilo/design-system';
import type { EventStore, ProductLookup } from '@kilo/db';
import { useT } from './i18n';
import type { MessageKey } from './i18n/fr';
import { navigate, ROUTES, useRoute, type Route } from './app/router';
import { PrintProvider, usePrint } from './app/print';
import { ServicesProvider, useServices } from './app/services';
import { storybookUrl } from './app/storybook';
import { SyncProvider, useSync } from './app/sync';
import { useTheme } from './app/theme';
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

function Settings() {
  const t = useT();
  const { theme, setTheme } = useTheme();
  const storybook = storybookUrl();
  return (
    <Stack gap={6}>
      <Toggle
        label={t('settings.theme.dark')}
        checked={theme === 'dark'}
        onChange={(on) => setTheme(on ? 'dark' : 'light')}
      />
      {storybook && (
        <Inline align="start">
          <Button
            variant="secondary"
            iconEnd="external"
            onClick={() => window.open(storybook, '_blank', 'noopener')}
          >
            {t('settings.storybook')}
          </Button>
        </Inline>
      )}
    </Stack>
  );
}

function Section({ route }: { route: Route }) {
  const t = useT();
  if (route === 'settings') return <Settings />;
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
  const { error, retry } = useServices();
  const { printing } = usePrint();
  useTheme();
  const items = ROUTES.map((id) => ({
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
          user={t('app.user')}
          sync={sync.state}
          pending={sync.pending}
        />
      }
    >
      <Stack gap={4}>
        {error && (
          <Banner
            tone="danger"
            title={t('storage.error.title')}
            action={<Button onClick={retry}>{t('storage.error.retry')}</Button>}
          >
            {t('storage.error.body', { reason: error })}
          </Banner>
        )}
        <Section route={route} />
      </Stack>
    </PageLayout>
  );
}

export function App({
  store,
  lookup,
  clock,
}: {
  store?: EventStore;
  lookup?: ProductLookup;
  clock?: () => string;
}) {
  return (
    <ServicesProvider store={store} lookup={lookup} clock={clock}>
      <SyncProvider>
        <PrintProvider>
          <Shell />
        </PrintProvider>
      </SyncProvider>
    </ServicesProvider>
  );
}
