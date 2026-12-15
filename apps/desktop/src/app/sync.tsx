import { useServices, type SyncInfo } from './services';

export type { SyncInfo };

/** Sync state shown in the top bar: bound to the SyncEngine status, offline when no server is set. */
export function useSync(): SyncInfo {
  return useServices().sync;
}
