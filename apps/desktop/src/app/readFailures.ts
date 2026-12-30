// Screens whose read keeps failing, so that the shell can say so instead of showing nothing.
import { useSyncExternalStore } from 'react';

const failing = new Set<string>();
const listeners = new Set<() => void>();

export function setReadFailing(id: string, on: boolean): void {
  if (failing.has(id) === on) return;
  if (on) failing.add(id);
  else failing.delete(id);
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useReadsFailing = (): boolean =>
  useSyncExternalStore(subscribe, () => failing.size > 0);
