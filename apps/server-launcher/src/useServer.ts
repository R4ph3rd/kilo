import { useCallback, useEffect, useRef, useState } from 'react';
import { INITIAL_MODEL, fromSnapshot, parsePort, type ServerModel } from './model';
import {
  EXIT_EVENT,
  STATUS_EVENT,
  bridge,
  type LauncherError,
  type LauncherStatus,
  type ServerSnapshot,
} from './tauri';

export interface ServerApi {
  model: ServerModel;
  /** Last used port, known once the launcher settings are loaded (null before). */
  savedPort: number | null;
  start(port: number, opts?: { resetConfig?: boolean }): Promise<void>;
  stop(): Promise<void>;
  /** Start at login; null where the computer cannot do it (the switch is then hidden). */
  startAtLogin: boolean | null;
  /** True after the last change failed. */
  startAtLoginFailed: boolean;
  setStartAtLogin(enabled: boolean): Promise<void>;
}

interface Settings {
  port?: unknown;
  autoStart?: unknown;
  startAtLogin?: unknown;
  startAtLoginSupported?: unknown;
}

const startAtLoginOf = (s: Settings): boolean | null =>
  s.startAtLoginSupported === true ? s.startAtLogin === true : null;

/** Server state of the launcher: Tauri commands plus the status and exit events. */
export function useServer(): ServerApi {
  const [model, setModel] = useState<ServerModel>(INITIAL_MODEL);
  const [savedPort, setSavedPort] = useState<number | null>(null);
  const [startAtLogin, setStartAtLoginState] = useState<boolean | null>(null);
  const [startAtLoginFailed, setStartAtLoginFailed] = useState(false);
  const alive = useRef(true);
  const booted = useRef(false);

  const refresh = useCallback(async () => {
    const b = bridge();
    if (!b) return;
    try {
      const snap = (await b.core.invoke('server_state')) as ServerSnapshot;
      if (alive.current) setModel((m) => fromSnapshot(m, snap));
    } catch {
      /* snapshot is best effort */
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    const b = bridge();
    const unlisten: Array<() => void> = [];
    let cancelled = false;
    if (b) {
      const keep = (p: Promise<() => void>) =>
        p.then((fn) => (cancelled ? fn() : unlisten.push(fn)));
      void keep(
        b.event.listen<LauncherStatus | LauncherError>(STATUS_EVENT, (e) => {
          const p = e.payload;
          if (p.type === 'status') {
            setModel((m) => ({
              ...m,
              running: true,
              pending: false,
              status: p,
              error: null,
              startError: null,
            }));
          } else {
            setModel((m) => ({ ...m, error: p, pending: false }));
          }
        }),
      );
      void keep(
        b.event.listen<{ code: number | null }>(EXIT_EVENT, (e) => {
          setModel((m) => ({
            ...m,
            running: false,
            pending: false,
            status: null,
            exitCode: e.payload.code,
          }));
          void refresh();
        }),
      );
      void refresh();
    }
    return () => {
      alive.current = false;
      cancelled = true;
      unlisten.forEach((fn) => fn());
    };
  }, [refresh]);

  const start = useCallback(async (port: number, opts?: { resetConfig?: boolean }) => {
    const b = bridge();
    if (!b) return;
    setModel((m) => ({
      ...m,
      pending: true,
      error: null,
      startError: null,
      exitCode: null,
      stderrTail: [],
    }));
    try {
      const snap = (await b.core.invoke(
        'start_server',
        opts?.resetConfig ? { port, resetConfig: true } : { port },
      )) as ServerSnapshot | undefined;
      setModel((m) => ({
        ...(snap ? fromSnapshot(m, snap) : m),
        // Events may already have delivered a status; keep it.
        status: m.status ?? snap?.lastStatus ?? null,
        running: true,
        pending: false,
      }));
    } catch (err) {
      setModel((m) => ({ ...m, pending: false, running: false, startError: String(err) }));
    }
  }, []);

  // Opening the window starts the server with the last used port (K-PLT-110). A failure shows the
  // error and the start button, like a manual start. Once per window, even under StrictMode.
  useEffect(() => {
    const b = bridge();
    if (!b || booted.current) return;
    booted.current = true;
    void (async () => {
      let settings: Settings;
      try {
        settings = ((await b.core.invoke('launcher_settings')) ?? {}) as Settings;
      } catch {
        /* settings are best effort: default port, no auto start */
        return;
      }
      const port =
        typeof settings.port === 'number' && parsePort(String(settings.port)) !== null
          ? settings.port
          : 3000;
      if (!alive.current) return;
      setSavedPort(port);
      setStartAtLoginState(startAtLoginOf(settings));
      if (settings.autoStart !== true) return;
      try {
        const snap = (await b.core.invoke('server_state')) as ServerSnapshot | undefined;
        if (snap?.running) return;
      } catch {
        /* unknown state: try to start anyway */
      }
      if (alive.current) await start(port);
    })();
  }, [start]);

  const stop = useCallback(async () => {
    const b = bridge();
    if (!b) return;
    setModel((m) => ({ ...m, pending: true }));
    try {
      await b.core.invoke('stop_server');
    } catch {
      /* already stopped */
    }
    setModel((m) => ({ ...m, running: false, pending: false, status: null, error: null }));
    await refresh();
    // A deliberate stop is not an error, whatever the last error of the previous run was.
    setModel((m) => ({ ...m, error: null }));
  }, [refresh]);

  const setStartAtLogin = useCallback(async (enabled: boolean) => {
    const b = bridge();
    if (!b) return;
    setStartAtLoginFailed(false);
    try {
      const settings = (await b.core.invoke('set_start_at_login', { enabled })) as Settings;
      setStartAtLoginState(startAtLoginOf(settings ?? {}));
    } catch {
      setStartAtLoginFailed(true);
    }
  }, []);

  return {
    model,
    savedPort,
    start,
    stop,
    startAtLogin,
    startAtLoginFailed,
    setStartAtLogin,
  };
}
