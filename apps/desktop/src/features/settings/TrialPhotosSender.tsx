import { ActionFeedback, Banner, Button, ProgressBar, Stack } from '@kilo/design-system';
import { useEffect, useRef, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { serverBase } from '../storefront/serverLinks';
import {
  bundledPhotoKeys,
  photoJobs,
  runPhotoUpload,
  trialPhotoKeysByName,
  type PhotoRunResult,
} from './trialPhotos';

type Run =
  | { name: 'idle' }
  | { name: 'running'; done: number; total: number }
  | { name: 'ended'; result: PhotoRunResult };

/**
 * Sends the trial illustrations of published products (resumable, throttled, cancellable).
 * Shows nothing on a store that is not a trial store. `autoStart` begins as soon as the jobs are
 * known and the device is paired; otherwise the manager starts it with the button.
 */
export function TrialPhotosSender({ autoStart = false }: { autoStart?: boolean }) {
  const { kilo, syncSettings, session } = useServices();
  const state = useKiloQuery(async (k) => ({
    trial: await k.queries.isTrialStore(),
    rows: await k.queries.storefrontProducts(),
  }));
  const [keys, setKeys] = useState<Map<string, string> | null>(null);
  const [run, setRun] = useState<Run>({ name: 'idle' });
  const [doneKey, setDoneKey] = useState(0);
  const [doneMsg, setDoneMsg] = useState('');
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);
  const base = serverBase(syncSettings);

  useEffect(() => {
    let alive = true;
    void trialPhotoKeysByName().then((m) => alive && setKeys(m));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => () => abort.current?.abort(), []);

  const bundled = new Set(bundledPhotoKeys());
  const jobs = state && keys ? photoJobs(state.rows, keys, (k) => bundled.has(k)) : [];
  const anyMatch = !!state && !!keys && state.rows.some((r) => keys.has(r.name));

  const start = async () => {
    if (!kilo || run.name === 'running' || jobs.length === 0) return;
    const ctl = new AbortController();
    abort.current = ctl;
    setDoneMsg('');
    setRun({ name: 'running', done: 0, total: jobs.length });
    const result = await runPhotoUpload({
      kilo,
      base,
      token: syncSettings.token,
      jobs,
      signal: ctl.signal,
      onProgress: (done, total) => setRun({ name: 'running', done, total }),
    });
    abort.current = null;
    setRun({ name: 'ended', result });
    if (!result.cancelled && !result.stopped && result.failed === 0) {
      setDoneMsg(t('trial.photos.done', { count: result.sent }));
      setDoneKey((n) => n + 1);
    }
  };

  const ready = !!state?.trial && !!keys && session.user?.role === 'manager';
  useEffect(() => {
    if (autoStart && ready && base !== null && jobs.length > 0 && !started.current) {
      started.current = true;
      void start();
    }
  });

  if (!ready) return null;
  const ended = run.name === 'ended' ? run.result : null;

  if (run.name === 'running') {
    return (
      <Stack gap={3} data-testid="trial-photos">
        <ProgressBar
          label={t('trial.photos.progress', { done: run.done, total: run.total })}
          value={run.done}
          max={Math.max(run.total, 1)}
        />
        <Button variant="secondary" icon="x" onClick={() => abort.current?.abort()}>
          {t('trial.photos.cancel')}
        </Button>
      </Stack>
    );
  }
  if (jobs.length === 0) {
    return (
      <Stack gap={2} data-testid="trial-photos">
        <small className="caption">
          {anyMatch ? t('trial.photos.allSent') : t('trial.photos.none')}
        </small>
        <ActionFeedback message={doneMsg} triggerKey={doneKey} onDismiss={() => setDoneMsg('')} />
      </Stack>
    );
  }
  const why = ended?.stopped
    ? t(`trial.photos.stopped.${ended.stopped}`)
    : ended?.cancelled
      ? t('trial.photos.cancelled', { count: jobs.length })
      : ended && ended.failed > 0
        ? t('trial.photos.failed', { count: ended.failed })
        : base === null
          ? t('trial.photos.unpaired', { count: jobs.length })
          : t('trial.photos.later', { count: jobs.length });
  return (
    <Stack gap={3} data-testid="trial-photos">
      <Banner tone={ended?.stopped || ended?.failed ? 'danger' : 'info'} title={why} />
      <Button variant="secondary" icon="upload" onClick={() => void start()}>
        {t('trial.photos.send')}
      </Button>
    </Stack>
  );
}
