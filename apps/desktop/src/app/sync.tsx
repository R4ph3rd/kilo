import { useServices, type SyncInfo } from './services';

export type { SyncInfo };

/** Sync state shown in the top bar: bound to the SyncEngine status, offline when no server is set. */
export function useSync(): SyncInfo {
  return useServices().sync;
}

/**
 * State for the `TopBar` indicator. It has no « mise à jour nécessaire » state, so while data is
 * waiting for an update it never reads « Synchronisé »; `UpdateNotice` says why.
 */
export function shownSyncState({ state, needsUpdate }: SyncInfo): SyncInfo['state'] {
  return needsUpdate && state === 'synced' ? 'syncing' : state;
}
