import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PilotDataset } from '@kilo/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../app/services';
import { isAppBusy } from '../../app/busy';
import { t } from '../../i18n';
import { useScanner } from '../../lib/useScanner';
import { CLOCK, MANAGER, makeStore } from '../../test/helpers';
import { TrialDatasetPanel } from './TrialDatasetPanel';

type Progress = { done: number; total: number };
const gate = vi.hoisted(() => ({
  onProgress: null as ((p: { done: number; total: number }) => void) | null,
  release: null as (() => void) | null,
}));

/** The loader is replaced by a controllable one: progress is pushed by the test, the end is a gate. */
vi.mock('@kilo/db', async (orig) => {
  const actual = await orig<typeof import('@kilo/db')>();
  return {
    ...actual,
    loadPilotDataset: (_k: unknown, _d: unknown, opts: { onProgress: (p: Progress) => void }) => {
      gate.onProgress = opts.onProgress;
      return new Promise((resolve) => {
        gate.release = () => resolve({ tickets: 0, deliveries: 0, closures: 0 });
      });
    },
  };
});

vi.mock('./pilotFixtures', async (orig) => {
  const actual = await orig<typeof import('./pilotFixtures')>();
  return { ...actual, loadTrialFixture: async () => ({ users: [] }) as unknown as PilotDataset };
});

const waitUi = { timeout: 20000 };

async function startLoad(user: ReturnType<typeof userEvent.setup>, scanner?: () => void) {
  const Early = () => {
    scanner?.();
    return null;
  };
  render(
    <ServicesProvider store={makeStore()} clock={CLOCK} initialUser={MANAGER} device={'device-1'}>
      <Early />
      <TrialDatasetPanel />
    </ServicesProvider>,
  );
  const panel = within(await screen.findByTestId('trial-panel'));
  await user.click(panel.getByRole('button', { name: t('trial.load') }));
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: t('trial.confirm.action'),
    }),
  );
  return within(await screen.findByTestId('trial-blocker'));
}

afterEach(() => {
  gate.release?.();
  gate.release = null;
  gate.onProgress = null;
});

describe('trial load: progress values', () => {
  it('has no value before the first count, then follows onProgress', async () => {
    const blocker = await startLoad(userEvent.setup());
    const bar = blocker.getByRole('progressbar');
    expect(bar).not.toHaveAttribute('aria-valuenow');
    await waitFor(() => expect(gate.onProgress).not.toBeNull());
    act(() => gate.onProgress!({ done: 3, total: 10 }));
    const moved = blocker.getByRole('progressbar');
    expect(moved).toHaveAttribute('aria-valuenow', '3');
    expect(moved).toHaveAttribute('aria-valuemax', '10');
    act(() => gate.onProgress!({ done: 10, total: 10 }));
    expect(blocker.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '10');
    act(() => gate.release!());
    await waitFor(() => expect(screen.queryByTestId('trial-blocker')).toBeNull(), waitUi);
  }, 60000);
});

describe('trial load: app busy flag', () => {
  it('a scanner registered before the blocker gets nothing during the load, and works after', async () => {
    const onScan = vi.fn();
    const blocker = await startLoad(userEvent.setup(), () => useScanner(onScan));
    expect(blocker.getByRole('progressbar')).toBeInTheDocument();
    expect(isAppBusy()).toBe(true);
    const burst = () => {
      for (const ch of '3017620422003') fireEvent.keyDown(document.body, { key: ch });
      fireEvent.keyDown(document.body, { key: 'Enter' });
    };
    burst();
    expect(onScan).not.toHaveBeenCalled();
    act(() => gate.release!());
    await waitFor(() => expect(screen.queryByTestId('trial-blocker')).toBeNull(), waitUi);
    expect(isAppBusy()).toBe(false);
    burst();
    expect(onScan).toHaveBeenCalledWith('3017620422003');
  }, 60000);
});
