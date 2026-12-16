import { useSyncExternalStore } from 'react';

/**
 * Whether the restore flow is open. Pairing changes the device identity, which re-opens the local
 * store and unmounts the first-run screen, but the restore flow must stay on screen until the
 * manager leaves it with a clean audit. The flag is device-local (localStorage, like the pairing
 * credentials), not a business event: a reload during the restore returns to the restore screen,
 * so a blocking audit cannot be skipped by reloading. Cleared only by `endRestore`.
 */
export const RESTORE_KEY = 'kilo.restore';

/** Used only when the storage refuses writes: the flag then lives for this session. */
let memoryOnly = false;
let memory = false;
const listeners = new Set<() => void>();

function read(): boolean {
  if (memoryOnly) return memory;
  try {
    return localStorage.getItem(RESTORE_KEY) === '1';
  } catch {
    return memory;
  }
}

function set(next: boolean): void {
  if (read() === next) return;
  memory = next;
  try {
    if (next) localStorage.setItem(RESTORE_KEY, '1');
    else localStorage.removeItem(RESTORE_KEY);
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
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
    read,
    () => false,
  );
}
