import { Button, EmptyState, Inline, PageLayout, Stack, TopBar } from '@kilo/design-system';
import { useEffect, type ReactNode } from 'react';
import { isMobileIdentity, mobileUser } from '../../app/access';
import { useServices } from '../../app/services';
import { useSync } from '../../app/sync';
import { t } from '../../i18n';
import { isMobileApp, MobileScan } from '../installer/MobileScan';
import { startJoin } from '../join/joinSession';
import { MobileShell } from './MobileShell';

/** True in the Capacitor shell, or on any device paired as a mobile device. */
export function useIsMobileShell(): boolean {
  const { identity } = useServices();
  return isMobileApp() || isMobileIdentity(identity);
}

/**
 * Renders the phone app instead of the desktop one (`children`) when the device is the mobile app.
 * Unpaired: a single pairing screen. Paired: the mobile session starts by itself (the device token
 * is the credential) and the two-tab shell appears.
 */
export function MobileGate({ children }: { children: ReactNode }) {
  const { identity, paired, session } = useServices();
  const sync = useSync();
  const shell = useIsMobileShell();
  const ready = isMobileIdentity(identity) && paired && identity !== null;
  useEffect(() => {
    if (!shell || !ready || session.user || identity === null) return;
    session.signIn(mobileUser(identity.deviceId));
  }, [shell, ready, session, identity]);

  if (!shell) return <>{children}</>;
  if (!ready) {
    return (
      <PageLayout
        top={<TopBar title={t('mobile.title')} store={t('app.store')} sync={sync.state} />}
      >
        <Stack gap={4} data-testid="mobile-pairing">
          <MobileScan />
          <Inline justify="start">
            <Button variant="secondary" size="lg" icon="plus" onClick={startJoin}>
              {t('join.open')}
            </Button>
          </Inline>
        </Stack>
      </PageLayout>
    );
  }
  if (!session.user) {
    return (
      <PageLayout
        top={<TopBar title={t('mobile.title')} store={t('app.store')} sync={sync.state} />}
      >
        <EmptyState icon="lock" title={t('auth.signin.loading')}>
          {null}
        </EmptyState>
      </PageLayout>
    );
  }
  return <MobileShell />;
}
