import {
  Button,
  EmptyState,
  PageLayout,
  SideNav,
  Stack,
  Toggle,
  TopBar,
  type IconName,
} from '@kilo/design-system';
import type { EventStore } from '@kilo/db';
import { useT } from './i18n';
import type { MessageKey } from './i18n/fr';
import { navigate, ROUTES, useRoute, type Route } from './app/router';
import { ServicesProvider } from './app/services';
import { SyncProvider, useSync } from './app/sync';
import { useTheme } from './app/theme';

const ICONS: Record<Route, IconName> = {
  sale: 'grid',
  reception: 'truck',
  stock: 'box',
  prices: 'tag',
  labels: 'printer',
  register: 'list',
  settings: 'settings',
};

function openStorybook() {
  window.open('/storybook/', '_blank');
}

function Settings() {
  const t = useT();
  const { theme, setTheme } = useTheme();
  return (
    <Stack gap={6}>
      <Toggle
        label={t('settings.theme.dark')}
        checked={theme === 'dark'}
        onChange={(on) => setTheme(on ? 'dark' : 'light')}
      />
      <div>
        <Button variant="secondary" onClick={openStorybook}>
          {t('settings.storybook')}
        </Button>
      </div>
    </Stack>
  );
}

function Section({ route }: { route: Route }) {
  const t = useT();
  if (route === 'settings') return <Settings />;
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
  useTheme();
  const items = ROUTES.map((id) => ({
    id,
    label: t(`nav.${id}` as MessageKey),
    icon: ICONS[id],
  }));
  return (
    <PageLayout
      nav={
        <SideNav
          key={route}
          items={items}
          active={route}
          onSelect={(id) => navigate(id as Route)}
        />
      }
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
      <Section route={route} />
    </PageLayout>
  );
}

export function App({ store }: { store?: EventStore }) {
  return (
    <ServicesProvider store={store}>
      <SyncProvider>
        <Shell />
      </SyncProvider>
    </ServicesProvider>
  );
}
