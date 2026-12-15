import { afterEach, describe, expect, it, vi } from 'vitest';
import { SimulatedScale } from '@kilo/db';
import type { Kilo, EventStore } from '@kilo/db';
import { simulatorEnabled } from '../features/pos/ScaleSimulator';
import { publishTestHook, testHookEnabled } from './testHook';

const hook = () => ({
  store: {} as EventStore,
  kilo: null as Kilo | null,
  scale: new SimulatedScale(),
});
type HookWindow = Window & { __kiloTest?: unknown };

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
  delete (window as HookWindow).__kiloTest;
});

describe('test hook', () => {
  it('is off without ?sim=1: nothing is published', () => {
    expect(testHookEnabled()).toBe(false);
    publishTestHook(hook());
    expect((window as HookWindow).__kiloTest).toBeUndefined();
  });

  it('publishes the store, the Kilo API and the scale with ?sim=1', () => {
    window.history.replaceState(null, '', '/?sim=1');
    expect(testHookEnabled()).toBe(true);
    const h = hook();
    publishTestHook(h);
    expect((window as HookWindow).__kiloTest).toBe(h);
  });

  it('is unreachable in a production build even with ?sim=1 (F11)', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_KILO_SIM', '');
    window.history.replaceState(null, '', '/?sim=1');
    expect(testHookEnabled()).toBe(false);
    publishTestHook(hook());
    expect((window as HookWindow).__kiloTest).toBeUndefined();
    expect(simulatorEnabled()).toBe(false);
  });

  it('is reachable in the e2e build (VITE_KILO_SIM=1) with ?sim=1', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_KILO_SIM', '1');
    window.history.replaceState(null, '', '/?sim=1');
    expect(testHookEnabled()).toBe(true);
    expect(simulatorEnabled()).toBe(true);
  });
});
