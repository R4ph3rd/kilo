import { Banner, Dialog, ProgressBar, Stack } from '@kilo/design-system';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { holdAppBusy } from '../../app/busy';
import { useServices } from '../../app/services';
import { ticketInProgress } from '../../app/ticket';
import { SOFTWARE_VERSION } from '../../app/version';
import { t } from '../../i18n';
import { UpdateContext } from './context';
import { installUpdate, updatesSupported } from './install';
import { checkForUpdate } from './release';
import { checkDue, DAY_MS, loadMemory, saveMemory, type UpdateMemory } from './schedule';

/** No touch and no key for this long: the till is idle. */
export const IDLE_MS = 30_000;
export const TICK_MS = 10_000;

export function UpdateProvider({ children }: { children: ReactNode }) {
  const { drafts, sync, syncConfigured, syncNow } = useServices();
  const [supported] = useState(updatesSupported);
  const [memory, setMemory] = useState<UpdateMemory>(() => loadMemory(SOFTWARE_VERSION));
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastInput = useRef(0);
  const checking = useRef(false);
  const busyRelease = useRef<(() => void) | null>(null);
  useEffect(() => () => busyRelease.current?.(), []);

  const remember = useCallback((patch: (m: UpdateMemory) => UpdateMemory) => {
    const next = patch(loadMemory(SOFTWARE_VERSION));
    saveMemory(next);
    setMemory(next);
  }, []);

  const check = useCallback(async () => {
    if (!supported || checking.current) return 'failed' as const;
    checking.current = true;
    try {
      const result = await checkForUpdate(SOFTWARE_VERSION);
      remember((m) => {
        const next: UpdateMemory = {
          ...m,
          checkedAt: Date.now(),
          failed: result.status === 'failed',
        };
        if (result.status === 'available') next.update = result.update;
        if (result.status === 'current') delete next.update;
        return next;
      });
      return result.status;
    } finally {
      checking.current = false;
    }
  }, [supported, remember]);

  useEffect(() => {
    const onNetwork = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', onNetwork);
    window.addEventListener('offline', onNetwork);
    return () => {
      window.removeEventListener('online', onNetwork);
      window.removeEventListener('offline', onNetwork);
    };
  }, []);

  // Once a day, when nobody is touching the till and no ticket is open. Never on a sale's path.
  useEffect(() => {
    if (!supported) return;
    lastInput.current = Date.now();
    const touched = () => {
      lastInput.current = Date.now();
    };
    window.addEventListener('pointerdown', touched, true);
    window.addEventListener('keydown', touched, true);
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (navigator.onLine === false || at - lastInput.current < IDLE_MS) return;
      if (!checkDue(loadMemory(SOFTWARE_VERSION), at)) return;
      void ticketInProgress(drafts).then((busy) => (busy ? undefined : check()));
    }, TICK_MS);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', touched, true);
      window.removeEventListener('keydown', touched, true);
    };
  }, [supported, drafts, check]);

  const update = supported && online ? (memory.update ?? null) : null;
  const snoozed = (memory.snoozedUntil ?? 0) > now;

  const snooze = useCallback(() => {
    const until = Date.now() + DAY_MS;
    setNow(Date.now());
    remember((m) => ({ ...m, snoozedUntil: until }));
  }, [remember]);

  const requestInstall = useCallback(() => {
    setError(null);
    void ticketInProgress(drafts).then((busy) => {
      if (busy) return setError(t('update.error.ticket'));
      setConfirming(true);
      // Sends what can be sent now; the dialog shows what is left. Never waited for.
      void syncNow().catch(() => undefined);
    });
  }, [drafts, syncNow]);

  const install = async () => {
    setConfirming(false);
    if (!update) return;
    if (await ticketInProgress(drafts)) return setError(t('update.error.ticket'));
    // No sale may start while the installer downloads: the app is about to close.
    busyRelease.current = holdAppBusy();
    setInstalling(true);
    try {
      await installUpdate(update);
    } catch (e) {
      busyRelease.current?.();
      setInstalling(false);
      setError(typeof e === 'string' && e !== '' ? e : t('update.error.fault'));
    }
  };

  const pending = syncConfigured ? sync.pending : 0;

  return (
    <UpdateContext.Provider
      value={{ supported, update, snoozed, error, check, snooze, requestInstall }}
    >
      {children}
      {confirming && update && (
        <Dialog
          title={t('update.confirm.title', { version: update.version })}
          confirmLabel={t('update.install')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void install()}
        >
          <Stack gap={3}>
            {t('update.confirm.body')}
            {pending > 0 && (
              <Banner tone="warning" title={t('update.confirm.pending', { count: pending })} />
            )}
          </Stack>
        </Dialog>
      )}
      {installing && (
        <Dialog title={t('update.installing.title')} blocking>
          <Stack gap={3}>
            {t('update.installing.body')}
            <ProgressBar label={t('update.installing.title')} />
          </Stack>
        </Dialog>
      )}
    </UpdateContext.Provider>
  );
}
