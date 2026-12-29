import { EmptyState, PageLayout, Stack, TopBar } from '@kilo/design-system';
import { listUsers, type UserRecord } from '@kilo/db';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { homeRoute, canOpen, isMobileIdentity, mobileUser } from '../../app/access';
import { navigate, parseHash, ROUTES } from '../../app/router';
import { useServices } from '../../app/services';
import { shownSyncState, useSync } from '../../app/sync';
import { RestoreScreen } from '../restore/RestoreScreen';
import { useRestoreActive } from '../restore/restoreSession';
import { FirstRunScreen } from '../sync/FirstRunScreen';
import { t } from '../../i18n';
import { StorageError } from './StorageError';
import { UpdateNotice } from '../sync/UpdateNotice';
import { BootstrapScreen } from './BootstrapScreen';
import { SignInScreen } from './SignInScreen';

/** Renders its children once a user is signed in; otherwise bootstrap (no user yet) or sign-in. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { store, session, identity, paired } = useServices();
  const mobile = isMobileIdentity(identity);
  const sync = useSync();
  const [users, setUsers] = useState<UserRecord[] | null>(null);
  const load = useCallback(() => {
    if (!store) return;
    listUsers(store)
      .then(setUsers)
      .catch(() => setUsers([]));
  }, [store]);
  const restoring = useRestoreActive();
  // Reloaded when a restore ends: the users were pulled meanwhile.
  useEffect(() => {
    if (!session.user) load();
  }, [load, session.user, restoring]);

  // A paired mobile device has no PIN: its device token is the session, until « Se déconnecter ».
  const mobileSession = mobile && paired && identity !== null;
  useEffect(() => {
    if (session.user || !mobileSession || identity === null) return;
    navigate(homeRoute('receiver', ROUTES, true));
    session.signIn(mobileUser(identity.deviceId));
  }, [session, mobileSession, identity]);

  if (session.user) return <>{children}</>;
  const frame = (content: ReactNode) => (
    <PageLayout
      top={
        <TopBar
          title={t('app.name')}
          store={t('app.store')}
          sync={shownSyncState(sync)}
          pending={sync.pending}
        />
      }
    >
      <Stack gap={4}>
        <StorageError />
        <UpdateNotice />
        {content}
      </Stack>
    </PageLayout>
  );
  if (!store || users === null || mobileSession) {
    return frame(
      <EmptyState icon="lock" title={t('auth.signin.loading')}>
        {null}
      </EmptyState>,
    );
  }
  if (restoring) return frame(<RestoreScreen />);
  // Mobile device without token (logged out): back to the scan of the setup QR.
  if (identity === null || mobile) return frame(<FirstRunScreen />);
  if (users.length === 0) return frame(<BootstrapScreen store={store} onCreated={() => load()} />);
  return frame(
    <SignInScreen
      users={users}
      onSignedIn={(user) => {
        const current = parseHash(window.location.hash);
        if (!canOpen(user.role, current)) navigate(homeRoute(user.role, ROUTES));
        session.signIn(user);
      }}
    />,
  );
}
