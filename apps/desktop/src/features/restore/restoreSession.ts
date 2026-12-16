import { useSyncExternalStore } from 'react';

/**
 * Whether the restore flow is open. Module state, not React state: pairing changes the device
 * identity, which re-opens the local store and unmounts the first-run screen, but the restore
 * flow must stay on screen until the manager leaves it.
 */
let active = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (active === next) return;
  active = next;
  for (const l of [...listeners]) l();
}

export const startRestore = (): void => set(true);
export const endRestore = (): void => set(false);

export function useRestoreActive(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => active,
    () => false,
  );
}
