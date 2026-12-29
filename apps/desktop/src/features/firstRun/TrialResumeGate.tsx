import { Banner, Button, EmptyState, ReadyState, Stack } from '@kilo/design-system';
import type { PilotDataset } from '@kilo/db';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { LoadBlocker, storeIsEmpty } from '../settings/TrialDatasetPanel';
import { loadTrial, pullUsers, writeStoreIdentity } from './finish';
import { clearPendingTrial, readPendingTrial } from './pendingTrial';
import { TrialPinsNotice } from './TrialPinsNotice';
import { WizardFrame } from './WizardFrame';

type Phase =
  | { name: 'checking' }
  | { name: 'loading'; done: number; total: number }
  | { name: 'failed'; partial: boolean }
  | { name: 'accounts'; loaded: boolean; managerName: string; accounts: PilotDataset['users'] }
  | { name: 'done' };

/**
 * Start after a wizard cut short: loads the trial dataset while the store holds no business data,
 * before the sign-in screen, then lists the trial accounts and their public PINs as the wizard's
 * ready screen does. A store that already holds some only gets the wizard's name and
 * address back, with a warning when it is partial trial data (the loader needs an empty store, and
 * nothing is ever deleted). Never blocks on the
 * server: without it the app opens and the next start tries again.
 */
export function TrialResumeGate({ children }: { children: ReactNode }) {
  const services = useServices();
  const { store, error, paired, identity } = services;
  const latest = useRef(services);
  useEffect(() => {
    latest.current = services;
  });
  const [pending] = useState(readPendingTrial);
  const [phase, setPhase] = useState<Phase>(pending ? { name: 'checking' } : { name: 'done' });
  const started = useRef(false);
  const mine = paired && pending !== null && identity?.storeId === pending.storeId;

  useEffect(() => {
    if (!pending || !store || !mine || started.current) return;
    started.current = true;
    void (async () => {
      try {
        const users = await pullUsers(latest);
        const manager = users.find((u) => u.role === 'manager');
        const kilo =
          manager &&
          latest.current.kiloFor({ id: manager.id, name: manager.name, role: 'manager' });
        if (!manager || !kilo) return setPhase({ name: 'done' });
        const state = await kilo.state();
        if (!storeIsEmpty(state)) {
          await writeStoreIdentity(kilo, pending);
          clearPendingTrial();
          // Trial data already there: the load was cut after its first writes.
          return setPhase(state.trialStore ? { name: 'failed', partial: true } : { name: 'done' });
        }
        setPhase({ name: 'loading', done: 0, total: 0 });
        const { loaded, accounts } = await loadTrial(
          latest,
          manager,
          pending.kind,
          pending,
          (done, total) => setPhase({ name: 'loading', done, total }),
        );
        clearPendingTrial();
        if (accounts.length > 0) {
          setPhase({ name: 'accounts', loaded, managerName: manager.name, accounts });
        } else setPhase(loaded ? { name: 'done' } : { name: 'failed', partial: false });
      } catch {
        setPhase({ name: 'done' });
      }
    })();
  }, [pending, store, mine]);

  // Another store or an unpaired device: the note waits, the app renders as usual.
  if (phase.name === 'done' || error || (store && !mine)) return <>{children}</>;
  if (phase.name === 'accounts') {
    return (
      <ReadyState
        title={t('firstRun.ready.title')}
        actionLabel={t('firstRun.next')}
        onAction={() => setPhase({ name: 'done' })}
        details={
          <Stack gap={4}>
            <TrialPinsNotice managerName={phase.managerName} accounts={phase.accounts} />
          </Stack>
        }
        data-testid="trial-resume-ready"
      >
        {phase.loaded ? t('firstRun.ready.body') : t('firstRun.ready.trialFailed')}
      </ReadyState>
    );
  }
  if (phase.name === 'failed') {
    return (
      <WizardFrame>
        <Banner
          tone="warning"
          title={t(phase.partial ? 'firstRun.resume.partial' : 'firstRun.ready.trialFailed')}
          action={
            <Button variant="primary" onClick={() => setPhase({ name: 'done' })}>
              {t('firstRun.next')}
            </Button>
          }
        />
      </WizardFrame>
    );
  }
  return (
    <WizardFrame>
      <EmptyState icon="box" title={t('firstRun.resume.title')}>
        {null}
      </EmptyState>
      {phase.name === 'loading' && <LoadBlocker done={phase.done} total={phase.total} />}
    </WizardFrame>
  );
}
