/** Typed access to `window.__TAURI__` (withGlobalTauri). No @tauri-apps/api dependency. */

export interface LauncherStatus {
  type: 'status';
  version: string;
  state: 'setup' | 'running';
  port: number;
  localUrl: string;
  lanUrls: string[];
  otherAddresses: string[];
  setupToken: string | null;
  configPath: string;
}

export interface LauncherError {
  type: 'error';
  message: string;
  code: string | null;
}

export interface ServerSnapshot {
  running: boolean;
  lastStatus: LauncherStatus | null;
  lastError: LauncherError | null;
  exitCode: number | null;
  stderrTail: string[];
}

export interface CloseRequestedEvent {
  preventDefault(): void;
}

export interface TauriBridge {
  core: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
  event: {
    listen<T>(name: string, handler: (e: { payload: T }) => void): Promise<() => void>;
  };
  window?: {
    getCurrentWindow(): {
      onCloseRequested(
        handler: (e: CloseRequestedEvent) => void | Promise<void>,
      ): Promise<() => void>;
      destroy(): Promise<void>;
    };
  };
}

declare global {
  interface Window {
    __TAURI__?: TauriBridge;
  }
}

export const STATUS_EVENT = 'kilo://status';
export const EXIT_EVENT = 'kilo://exit';

export function bridge(): TauriBridge | undefined {
  return typeof window === 'undefined' ? undefined : window.__TAURI__;
}
