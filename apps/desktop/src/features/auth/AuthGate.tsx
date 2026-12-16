import { EmptyState, PageLayout, Stack, TopBar } from '@kilo/design-system';
import { listUsers, type UserRecord } from '@kilo/db';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { homeRoute, canOpen } from '../../app/access';
import { navigate, parseHash, ROUTES } from '../../app/router';
import { useServices } from '../../app/services';
import { useSync } from '../../app/sync';
import { RestoreScreen } from '../restore/RestoreScreen';
import { useRestoreActive } from '../restore/restoreSession';
import { FirstRunScreen } from '../sync/FirstRunScreen';
import { t } from '../../i18n';
import { StorageError } from './StorageError';
import { BootstrapScreen } from './BootstrapScreen';
import { SignInScreen } from './SignInScreen';

/** Renders its children once a user is signed in; otherwise bootstrap (no user yet) or sign-in. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { store, session, identity } = useServices();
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

  if (session.user) return <>{children}</>;
  const frame = (content: ReactNode) => (
    <PageLayout
      top={
        <TopBar
          title={t('app.name')}
          store={t('app.store')}
          sync={sync.state}
          pending={sync.pending}
        />
      }
    >
      <Stack gap={4}>
        <StorageError />
        {content}
      </Stack>
    </PageLayout>
  );
  if (!store || users === null) {
    return frame(
      <EmptyState icon="lock" title={t('auth.signin.loading')}>
        {null}
      </EmptyState>,
    );
  }
  if (restoring) return frame(<RestoreScreen />);
  if (identity === null) return frame(<FirstRunScreen />);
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
