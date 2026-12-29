import { Banner, Button, EmptyState, Inline, Stack } from '@kilo/design-system';
import type { UserRecord } from '@kilo/db';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { navigate } from '../../app/router';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { useRestoreActive } from '../restore/restoreSession';
import { FirstRunScreen } from '../sync/FirstRunScreen';
import { pullUsers, sleep } from './finish';
import { localServerAvailable, readLocalServer } from './localServer';
import { localPair, SetupFailure, setupFailureText } from './setupApi';
import { EMPTY_DRAFT, SetupWizard, type WizardDraft } from './SetupWizard';
import { WizardFrame } from './WizardFrame';

/** First boot: Kilo Serveur answers its address before it has written its secret files. */
export const SECRET_WAIT_STEP_MS = 2000;
export const SECRET_WAIT_TRIES = 30;

type Mode =
  | { name: 'deciding'; serverStarting?: boolean }
  | { name: 'off' }
  | { name: 'wizard' }
  | { name: 'advanced' }
  | { name: 'pairing'; failure?: SetupFailure };

/**
 * First start of the till on the computer of Kilo Serveur (Tauri only). Store not set up: the
 * wizard. Store set up and till not paired: silent local pairing, then the usual sign-in.
 * Everywhere else the app renders as before.
 */
export function FirstRunGate({
  children,
  backupLine,
}: {
  children: ReactNode;
  backupLine?: ReactNode;
}) {
  const services = useServices();
  const { store, error, identity, paired, session } = services;
  const latest = useRef(services);
  useEffect(() => {
    latest.current = services;
  });
  const restoring = useRestoreActive();
  const [mode, setMode] = useState<Mode>(() =>
    // A session that already exists (test hook) is past the first start.
    localServerAvailable() && !paired && !session.user ? { name: 'deciding' } : { name: 'off' },
  );
  const [draft, setDraft] = useState<WizardDraft>(EMPTY_DRAFT);
  const [fromWizard, setFromWizard] = useState(true);
  const decided = useRef(false);
  const alive = useRef(true);
  // « Continuer sans attendre »: the usual screen now, the wait no longer decides anything.
  const skipped = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const pairSilently = useCallback(async () => {
    setMode({ name: 'pairing' });
    try {
      // A retry after a successful pairing only has to sync.
      if (!latest.current.paired) {
        const { url, grant } = await localPair(latest.current.request);
        const outcome = await latest.current.adoptPairing(url, grant);
        // This till already holds another identity: the usual flow decides, nothing is relabelled.
        if (!outcome.ok) return setMode({ name: 'off' });
      }
      await pullUsers(latest);
      setMode({ name: 'off' });
    } catch (e) {
      const failure = e instanceof SetupFailure ? e : new SetupFailure('fault');
      setMode({ name: 'pairing', failure });
    }
  }, []);

  // Decided once, when the local database is open (the identity is then settled).
  useEffect(() => {
    if (mode.name !== 'deciding' || decided.current || !store) return;
    decided.current = true;
    void (async () => {
      let info = paired || restoring ? null : await readLocalServer();
      // Only a device that never had an identity: waits for a server that is still starting.
      for (let i = 0; identity === null && i < SECRET_WAIT_TRIES; i++) {
        if (!info?.url || info.setupSecret || info.localPairSecret) break;
        if (!alive.current || skipped.current) break;
        setMode({ name: 'deciding', serverStarting: true });
        await sleep(SECRET_WAIT_STEP_MS);
        info = (await readLocalServer()) ?? info;
      }
      if (!alive.current || skipped.current) return;
      if (info?.setupSecret && identity === null) setMode({ name: 'wizard' });
      else if (info?.localPairSecret && !info.setupSecret) void pairSilently();
      else setMode({ name: 'off' });
    })();
  }, [mode.name, store, identity, paired, restoring, pairSilently]);

  const open = (manager: UserRecord) => {
    navigate('sale');
    session.signIn({ id: manager.id, name: manager.name, role: manager.role });
    setMode({ name: 'off' });
  };

  const loading = (
    <WizardFrame>
      <EmptyState
        icon="lock"
        title={t(
          mode.name === 'deciding' && mode.serverStarting
            ? 'firstRun.serverStarting'
            : 'auth.signin.loading',
        )}
      >
        {mode.name === 'deciding' && mode.serverStarting ? (
          <Button
            variant="secondary"
            onClick={() => {
              skipped.current = true;
              setMode({ name: 'off' });
            }}
          >
            {t('firstRun.skipWait')}
          </Button>
        ) : null}
      </EmptyState>
    </WizardFrame>
  );

  // A local database that does not open: the app shows why.
  if (mode.name === 'off' || (mode.name === 'deciding' && error)) return <>{children}</>;
  if (mode.name === 'deciding') return loading;
  if (mode.name === 'wizard') {
    return (
      <SetupWizard
        draft={draft}
        onDraft={setDraft}
        onAdvanced={() => {
          setFromWizard(true);
          setMode({ name: 'advanced' });
        }}
        onDone={open}
        backupLine={backupLine}
      />
    );
  }
  if (mode.name === 'advanced') {
    // Once paired or restoring, the app takes over.
    if (paired || restoring) return <>{children}</>;
    return (
      <WizardFrame>
        <Inline justify="start">
          <Button
            variant="ghost"
            icon="chevron-left"
            onClick={() => (fromWizard ? setMode({ name: 'wizard' }) : void pairSilently())}
          >
            {t('firstRun.advancedBack')}
          </Button>
        </Inline>
        <FirstRunScreen />
      </WizardFrame>
    );
  }
  if (!mode.failure) return loading;
  return (
    <WizardFrame>
      <Stack gap={4}>
        <Banner
          tone="danger"
          title={setupFailureText(mode.failure)}
          action={
            <Button variant="secondary" icon="sync" onClick={() => void pairSilently()}>
              {t('firstRun.retry')}
            </Button>
          }
        />
        <Inline justify="start">
          <Button
            variant="ghost"
            icon="settings"
            onClick={() => {
              setFromWizard(false);
              setMode({ name: 'advanced' });
            }}
          >
            {t('firstRun.advanced')}
          </Button>
        </Inline>
      </Stack>
    </WizardFrame>
  );
}
