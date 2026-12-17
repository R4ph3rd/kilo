import { useCallback, useEffect, useRef, useState } from 'react';
import { INITIAL_MODEL, fromSnapshot, type ServerModel } from './model';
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
  start(port: number): Promise<void>;
  stop(): Promise<void>;
}

/** Server state of the launcher: Tauri commands plus the status and exit events. */
export function useServer(): ServerApi {
  const [model, setModel] = useState<ServerModel>(INITIAL_MODEL);
  const alive = useRef(true);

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

  const start = useCallback(async (port: number) => {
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
      const snap = (await b.core.invoke('start_server', { port })) as ServerSnapshot | undefined;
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

  return { model, start, stop };
}
