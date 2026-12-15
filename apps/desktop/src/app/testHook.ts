import type { Kilo, EventStore } from '@kilo/db';
import type { ScaleReader } from '@kilo/core';

/**
 * Test hook for the e2e scenarios: with `?sim=1` (the same switch as the scale simulator) the
 * local store, the Kilo API and the scale are reachable from the page. Seeding a catalogue and
 * reading the event log go through it; every sale, refund and Z is still driven through the UI.
 */
export interface KiloTestHook {
  store: EventStore;
  kilo: Kilo | null;
  scale: ScaleReader;
}

type HookWindow = Window & { __kiloTest?: KiloTestHook };

export function testHookEnabled(): boolean {
  return (
    (import.meta.env.DEV || import.meta.env['VITE_KILO_SIM'] === '1') &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('sim') === '1'
  );
}

export function publishTestHook(hook: KiloTestHook): void {
  if (testHookEnabled()) (window as HookWindow).__kiloTest = hook;
}
