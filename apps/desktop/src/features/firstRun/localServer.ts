import { invoke } from '@tauri-apps/api/core';

/**
 * The Kilo Serveur of this computer, as told by the Tauri command `local_server()` (K-PLT-170):
 * its loopback address and the two one-time secrets read from its data folder at call time.
 * The secrets stay in memory: never stored, logged or shown. Read them again before each request,
 * the server renews them at each start.
 */
export interface LocalServerInfo {
  url: string | null;
  setupSecret: string | null;
  localPairSecret: string | null;
}

/** Simulator and tests only: stands in for the Tauri command. */
type MockWindow = Window & { __kiloLocalServer?: () => LocalServerInfo | Promise<LocalServerInfo> };

const inTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** The mock is honoured in dev, tests and the `VITE_KILO_SIM=1` build, never in production. */
function mock(): MockWindow['__kiloLocalServer'] {
  if (typeof window === 'undefined') return undefined;
  if (!import.meta.env.DEV && import.meta.env['VITE_KILO_SIM'] !== '1') return undefined;
  return (window as MockWindow).__kiloLocalServer;
}

/** False outside Tauri (web build, mobile shell): the first-run wizard never shows there. */
export function localServerAvailable(): boolean {
  return mock() !== undefined || inTauri();
}

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

/** Null when there is no local server to talk about (not Tauri, or the command failed). */
export async function readLocalServer(): Promise<LocalServerInfo | null> {
  try {
    const simulated = mock();
    if (!simulated && !inTauri()) return null;
    const raw = simulated ? await simulated() : await invoke<LocalServerInfo>('local_server');
    return {
      url: text(raw?.url),
      setupSecret: text(raw?.setupSecret),
      localPairSecret: text(raw?.localPairSecret),
    };
  } catch {
    return null;
  }
}
