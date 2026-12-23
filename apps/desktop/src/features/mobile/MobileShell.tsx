import { Button, PageLayout, Stack, Tabs, TopBar } from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { useSync } from '../../app/sync';
import { useTheme } from '../../app/theme';
import { t } from '../../i18n';
import { ErrorBoundary } from '../compliance/ErrorBoundary';
import { PhotosTab } from './PhotosTab';
import { ReceptionTab } from './ReceptionTab';

/**
 * The phone app (Capacitor shell, or a mobile-paired device): two tabs, Réception and Photos
 * produits, and « Se déconnecter ». No SideNav, till, Gestion or installer is reachable.
 */
export function MobileShell() {
  const { session, unpair, reportError } = useServices();
  const sync = useSync();
  const [tab, setTab] = useState('reception');
  useTheme();
  return (
    <PageLayout
      top={
        <TopBar
          title={t('mobile.title')}
          store={t('app.store')}
          sync={sync.state}
          pending={sync.pending}
        />
      }
    >
      <Stack gap={4} data-testid="mobile-shell">
        <ErrorBoundary onError={(k, d) => void reportError(k, d)}>
          <Tabs
            label={t('mobile.tabs')}
            value={tab}
            onChange={setTab}
            tabs={[
              {
                value: 'reception',
                label: t('mobile.tab.reception'),
                icon: 'truck',
                content: <ReceptionTab />,
              },
              {
                value: 'photos',
                label: t('mobile.tab.photos'),
                icon: 'eye',
                content: <PhotosTab />,
              },
            ]}
          />
        </ErrorBoundary>
        <Button
          variant="ghost"
          size="lg"
          icon="log-out"
          block
          onClick={() => {
            // A phone holds no PIN session: logging out drops its device token.
            unpair();
            session.signOut();
          }}
        >
          {t('auth.logout')}
        </Button>
      </Stack>
    </PageLayout>
  );
}
