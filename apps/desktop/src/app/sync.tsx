import { useServices, type SyncInfo } from './services';

export type { SyncInfo };

/** Sync state shown in the top bar: bound to the SyncEngine status, offline when no server is set. */
export function useSync(): SyncInfo {
  return useServices().sync;
}

/**
 * State for the `TopBar` indicator. Data waiting for a newer app version outranks the network
 * state: on the till it is the only sign of it (the banner would move the tiles).
 */
export function shownSyncState({ state, needsUpdate }: SyncInfo): SyncInfo['state'] | 'outdated' {
  return needsUpdate ? 'outdated' : state;
}
