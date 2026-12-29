import { invoke } from '@tauri-apps/api/core';
import { isLanHost, type DiscoveredServer } from '@kilo/core';

export const DISCOVERY_TIMEOUT_MS = 2500;

/** Simulator and tests only: stands in for the Tauri command `discover_servers` (K-PLT-171). */
type MockWindow = Window & {
  __kiloDiscoverServers?: () => DiscoveredServer[] | Promise<DiscoveredServer[]>;
};

/** The mock is honoured in dev, tests and the `VITE_KILO_SIM=1` build, never in production. */
function mock(): MockWindow['__kiloDiscoverServers'] {
  if (typeof window === 'undefined') return undefined;
  if (!import.meta.env.DEV && import.meta.env['VITE_KILO_SIM'] !== '1') return undefined;
  return (window as MockWindow).__kiloDiscoverServers;
}

const inTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Only the Tauri app can browse the network (a web view cannot open UDP sockets). */
export function discoveryAvailable(): boolean {
  return mock() !== undefined || inTauri();
}

/** Kilo servers announced on the store network. Empty when none, unavailable or failed. */
export async function discoverServers(): Promise<DiscoveredServer[]> {
  try {
    const simulated = mock();
    if (!simulated && !inTauri()) return [];
    const found = simulated
      ? await simulated()
      : await invoke<DiscoveredServer[]>('discover_servers', { timeoutMs: DISCOVERY_TIMEOUT_MS });
    // Network answers are untrusted: only store-LAN addresses and usable ports.
    return found
      .map((s) => ({ ...s, addresses: s.addresses.filter((a) => isLanHost(a)) }))
      .filter((s) => s.addresses.length > 0 && s.port > 0 && s.port < 65536);
  } catch {
    return [];
  }
}

export const serverUrls = (s: DiscoveredServer): string[] =>
  s.addresses.map((a) => `http://${a.includes(':') ? `[${a}]` : a}:${s.port}`);
