import { useSyncExternalStore } from 'react';

/**
 * Whether « Rejoindre un magasin » is open. Joining changes the device identity, which re-opens the
 * local store, and the screen must stay until the store's accounts have arrived: otherwise the
 * app would offer to create a first account. Device-local, so a reload comes back to it.
 */
export const JOIN_KEY = 'kilo.join';

/** Used only when the storage refuses writes: the flag then lives for this session. */
let memoryOnly = false;
let memory = false;
const listeners = new Set<() => void>();

function read(): boolean {
  if (memoryOnly) return memory;
  try {
    return localStorage.getItem(JOIN_KEY) === '1';
  } catch {
    return memory;
  }
}

function set(next: boolean): void {
  if (read() === next) return;
  memory = next;
  try {
    if (next) localStorage.setItem(JOIN_KEY, '1');
    else localStorage.removeItem(JOIN_KEY);
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  for (const l of [...listeners]) l();
}

export const startJoin = (): void => set(true);
export const endJoin = (): void => set(false);

export function useJoinActive(): boolean {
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
