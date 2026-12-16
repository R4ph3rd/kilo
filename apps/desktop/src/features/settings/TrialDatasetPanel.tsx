import {
  Banner,
  Button,
  DataTable,
  Dialog,
  Panel,
  ProgressBar,
  ProvisionalNotice,
  SegmentedControl,
  Stack,
} from '@kilo/design-system';
import { loadPilotDataset, type Kilo, type KiloState, type PilotDataset } from '@kilo/db';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { holdAppBusy } from '../../app/busy';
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
 * Blocking progress dialog. It is portalled out of the app tree; the rest of the document is inert
 * for its lifetime, including nodes added to the body during the load, and global key listeners
 * (scanner, shortcuts) do not see keystrokes aimed outside the dialog.
 */
function LoadBlocker({ done, total }: { done: number; total: number }) {
  const [host] = useState(() => document.createElement('div'));
  useEffect(() => {
    const release = holdAppBusy();
    const marked = new Set<Element>();
    const block = (el: Element) => {
      if (el === host || el.hasAttribute('inert')) return;
      el.setAttribute('inert', '');
      marked.add(el);
    };
    Array.from(document.body.children).forEach(block);
    document.body.appendChild(host);
    const observer = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach((n) => n instanceof Element && block(n));
    });
    observer.observe(document.body, { childList: true });
    const stopKeys = (e: KeyboardEvent) => {
      if (e.target instanceof Node && host.contains(e.target)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    window.addEventListener('keydown', stopKeys, true);
    return () => {
      release();
      observer.disconnect();
      window.removeEventListener('keydown', stopKeys, true);
      host.remove();
      for (const el of marked) el.removeAttribute('inert');
    };
  }, [host]);
  return createPortal(
    <Dialog blocking title={t('trial.progress.title')} data-testid="trial-blocker">
      <Stack gap={3}>
        <ProgressBar
          label={t('trial.progress.label')}
          {...(total > 0 ? { value: Math.min(done, total), max: total } : {})}
        />
        <small className="caption">
          {total > 0 ? t('trial.progress', { done, total }) : t('trial.progress.setup')}
        </small>
      </Stack>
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
