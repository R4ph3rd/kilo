import {
  Banner,
  Button,
  DataTable,
  Dialog,
  Panel,
  ProvisionalNotice,
  SegmentedControl,
  Stack,
} from '@kilo/design-system';
import { loadPilotDataset, type Kilo, type KiloState, type PilotDataset } from '@kilo/db';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { loadTrialFixture, TRIAL_KINDS, type TrialKind } from './pilotFixtures';

/** The same emptiness rule as the loader: no business data at all. */
export function storeIsEmpty(s: KiloState): boolean {
  return (
    !s.trialStore &&
    s.products.size === 0 &&
    s.suppliers.size === 0 &&
    s.supplierProducts.size === 0 &&
    s.deliveries.size === 0 &&
    s.lots.size === 0 &&
    s.containers.size === 0 &&
    s.snapshots.size === 0 &&
    s.salesById.size === 0 &&
    s.closures.size === 0
  );
}

const PARIS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Monday (YYYY-MM-DD, Europe/Paris) of the week of `iso`: day 0 of the dataset. */
export function mondayOf(iso: string): string {
  const day = PARIS_DAY.format(new Date(iso));
  const d = new Date(`${day}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

type Phase =
  | { name: 'idle' }
  | { name: 'asking' }
  | { name: 'loading'; done: number; total: number }
  | {
      name: 'done';
      tickets: number;
      deliveries: number;
      closures: number;
      accounts: PilotDataset['users'];
    }
  | { name: 'failed'; reason: string };

/**
 * Modal, non-dismissable progress dialog. It is portalled out of the app tree and the rest of the
 * document is made inert for its lifetime: navigation, scanner focus and the till are unreachable.
 */
function LoadBlocker({ done, total }: { done: number; total: number }) {
  const [host] = useState(() => document.createElement('div'));
  useEffect(() => {
    const blocked = Array.from(document.body.children).filter((el) => !el.hasAttribute('inert'));
    for (const el of blocked) el.setAttribute('inert', '');
    document.body.appendChild(host);
    return () => {
      host.remove();
      for (const el of blocked) el.removeAttribute('inert');
    };
  }, [host]);
  return createPortal(
    <Dialog
      title={t('trial.progress.title')}
      confirmLabel={t('trial.progress.wait')}
      cancelLabel={t('trial.progress.wait')}
      confirmDisabled
      data-testid="trial-blocker"
    >
      <Banner
        tone="info"
        title={total > 0 ? t('trial.progress', { done, total }) : t('trial.progress.setup')}
      />
    </Dialog>,
    host,
  );
}

/** Réglages, manager: loads a pilot dataset into an empty store (« magasin d'essai », M5-4). */
export function TrialDatasetPanel() {
  const { kilo, store, now, setClockOverride, session } = useServices();
  const trial = useKiloQuery(async (k: Kilo) => {
    const s = await k.state();
    return { trial: s.trialStore, empty: storeIsEmpty(s) };
  });
  const [kind, setKind] = useState<TrialKind>('bulk');
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  if (session.user?.role !== 'manager' || !kilo || !store || !trial) return null;

  const load = async () => {
    setPhase({ name: 'loading', done: 0, total: 0 });
    try {
      const dataset = await loadTrialFixture(kind);
      const result = await loadPilotDataset(kilo, dataset, {
        baseDay: mondayOf(now()),
        store,
        setClock: setClockOverride,
        onProgress: (p) => setPhase({ name: 'loading', done: p.done, total: p.total }),
      });
      setPhase({
        name: 'done',
        tickets: result.tickets,
        deliveries: result.deliveries,
        closures: result.closures,
        accounts: dataset.users,
      });
    } catch (e) {
      setPhase({ name: 'failed', reason: errorMessage(e) });
    } finally {
      // The real clock comes back whatever happened.
      setClockOverride(null);
    }
  };

  const loading = phase.name === 'loading';
  return (
    <Panel raised title={t('trial.title')} data-testid="trial-panel">
      <Stack gap={4}>
        {trial.trial && (
          <ProvisionalNotice
            compact
            title={t('provisional.title')}
            tag={t('provisional.tag')}
            data-testid="provisional-m54"
          >
            {t('trial.active')} {t('provisional.m54')}
          </ProvisionalNotice>
        )}
        {phase.name === 'done' && (
          <Banner
            tone="success"
            title={t('trial.done', {
              tickets: phase.tickets,
              deliveries: phase.deliveries,
              closures: phase.closures,
            })}
          />
        )}
        {phase.name === 'done' && (
          <>
            <ProvisionalNotice
              compact
              title={t('provisional.title')}
              tag={t('provisional.tag')}
              data-testid="provisional-m58"
            >
              {t('provisional.m58')}
            </ProvisionalNotice>
            <DataTable
              caption={t('trial.accounts.title')}
              columns={[
                { key: 'name', label: t('trial.accounts.name') },
                { key: 'role', label: t('trial.accounts.role') },
                { key: 'pin', label: t('trial.accounts.pin') },
              ]}
              rows={phase.accounts.map((u) => ({
                name: u.name,
                role: t(`auth.role.${u.role}`),
                pin: u.pin,
              }))}
            />
          </>
        )}
        {phase.name === 'failed' && (
          <Banner tone="danger" title={t('trial.failed', { reason: phase.reason })} />
        )}
        {!trial.trial && trial.empty && phase.name !== 'done' && (
          <>
            <small className="caption">{t('trial.explain')}</small>
            <SegmentedControl
              label={t('trial.kind')}
              value={kind}
              options={TRIAL_KINDS.map((k) => ({ value: k, label: t(`trial.kind.${k}`) }))}
              onChange={(v) => setKind(v as TrialKind)}
            />
            <Button
              variant="secondary"
              icon="download"
              disabled={loading}
              onClick={() => setPhase({ name: 'asking' })}
            >
              {t('trial.load')}
            </Button>
          </>
        )}
        {!trial.trial && !trial.empty && phase.name !== 'done' && (
          <small className="caption">{t('trial.notEmpty')}</small>
        )}
      </Stack>
      {phase.name === 'loading' && <LoadBlocker done={phase.done} total={phase.total} />}
      {phase.name === 'asking' && (
        <Dialog
          title={t('trial.confirm.title', { kind: t(`trial.kind.${kind}`) })}
          confirmLabel={t('trial.confirm.action')}
          danger
          onConfirm={() => void load()}
          onCancel={() => setPhase({ name: 'idle' })}
        >
          {t('trial.confirm.body')}
        </Dialog>
      )}
    </Panel>
  );
}
