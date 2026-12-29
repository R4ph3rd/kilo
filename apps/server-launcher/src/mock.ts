import type { LauncherError, LauncherStatus, ServerSnapshot, TauriBridge } from './tauri';

type Handler = (e: { payload: unknown }) => void;

export interface MockOptions {
  /** Scenario played after `start_server`: setup then running (default), straight to running, or an error. */
  scenario?: 'setup' | 'running' | 'error-port' | 'error-db';
  delayMs?: number;
  /** Last used port returned by `launcher_settings` (default 3000). */
  savedPort?: number;
  /** Start on open like the real launcher (default true). */
  autoStart?: boolean;
  /** Start at login as saved (default true) and whether this computer can do it (default true). */
  startAtLogin?: boolean;
  startAtLoginSupported?: boolean;
}

const STATUS: LauncherStatus = {
  type: 'status',
  version: '0.0.3',
  state: 'setup',
  port: 3000,
  localUrl: 'http://localhost:3000',
  lanUrls: ['http://192.168.1.42:3000'],
  otherAddresses: ['100.64.0.7'],
  setupToken: 'KILO-7F3A-92BD-C10E',
  configPath: '/var/lib/kilo/kilo-server.json',
};

/** A stand-in for `window.__TAURI__` used in dev mode and tests (no real server). */
export function createMockBridge(opts: MockOptions = {}): TauriBridge & {
  emit(name: string, payload: unknown): void;
} {
  const handlers = new Map<string, Set<Handler>>();
  const snapshot: ServerSnapshot = {
    running: false,
    lastStatus: null,
    lastError: null,
    exitCode: null,
    stderrTail: [],
  };
  const emit = (name: string, payload: unknown) =>
    handlers.get(name)?.forEach((h) => h({ payload }));
  const scenario = opts.scenario ?? 'setup';
  const delay = opts.delayMs ?? 300;
  let startAtLogin = opts.startAtLogin ?? true;
  const settings = () => ({
    port: opts.savedPort ?? 3000,
    autoStart: opts.autoStart ?? true,
    startAtLogin,
    startAtLoginSupported: opts.startAtLoginSupported ?? true,
  });

  const play = (port: number, reset = false) => {
    const status = { ...STATUS, port, localUrl: `http://localhost:${port}` };
    setTimeout(() => {
      if (!reset && (scenario === 'error-port' || scenario === 'error-db')) {
        const err: LauncherError =
          scenario === 'error-port'
            ? {
                type: 'error',
                message: `listen EADDRINUSE: address already in use :::${port}`,
                code: 'EADDRINUSE',
              }
            : {
                type: 'error',
                message: 'connect ECONNREFUSED 127.0.0.1:5432',
                code: 'ECONNREFUSED',
              };
        snapshot.running = false;
        snapshot.lastError = err;
        snapshot.exitCode = 1;
        snapshot.stderrTail = [err.message, 'Error: server exited'];
        emit('kilo://status', err);
        emit('kilo://exit', { code: 1 });
        return;
      }
      const first =
        scenario === 'running' && !reset
          ? { ...status, state: 'running' as const, setupToken: null }
          : status;
      snapshot.lastStatus = first;
      emit('kilo://status', first);
    }, delay);
  };

  return {
    emit,
    core: {
      async invoke(cmd, args) {
        if (cmd === 'launcher_settings') return settings();
        if (cmd === 'set_start_at_login') {
          startAtLogin = args?.enabled === true;
          return settings();
        }
        if (cmd === 'start_server') {
          snapshot.running = true;
          snapshot.lastError = null;
          snapshot.exitCode = null;
          play(typeof args?.port === 'number' ? args.port : 3000, args?.resetConfig === true);
        } else if (cmd === 'stop_server') {
          snapshot.running = false;
          snapshot.lastStatus = null;
          emit('kilo://exit', { code: null });
        }
        return { ...snapshot };
      },
    },
    event: {
      async listen(name, handler) {
        const set = handlers.get(name) ?? new Set<Handler>();
        set.add(handler as Handler);
        handlers.set(name, set);
        return () => set.delete(handler as Handler);
      },
    },
  };
}
