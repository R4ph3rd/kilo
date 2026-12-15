import { useSyncExternalStore } from 'react';

/** Id of the shell's right column, where the sale screen renders its ticket panel. */
export const ASIDE_ID = 'till-aside';

const noop = () => () => {};

/** The element of the shell's right column (null until it is mounted). */
export function useAsideTarget(): HTMLElement | null {
  return useSyncExternalStore(
    noop,
    () => document.getElementById(ASIDE_ID),
    () => null,
  );
}
