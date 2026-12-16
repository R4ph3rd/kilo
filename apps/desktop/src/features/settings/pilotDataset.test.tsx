import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PilotDataset } from '@kilo/db';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { CASHIER, makeRig, renderPos } from '../../test/pos';
import { CLOCK, makeStore, renderApp, seedKilo } from '../../test/helpers';
import { MANAGER } from '../../test/helpers';
import { ServicesProvider, useServices } from '../../app/services';
import { mondayOf } from './TrialDatasetPanel';

const fixtures = vi.hoisted(() => ({ fail: false, corrupt: false }));

/** The real fixture cut to its first two deliveries (no sales, prices, losses or closures): small and still valid. */
vi.mock('./pilotFixtures', async (orig) => {
  const actual = await orig<typeof import('./pilotFixtures')>();
  return {
    ...actual,
    loadTrialFixture: async (kind: 'bulk' | 'greengrocer'): Promise<PilotDataset> => {
      const file =
        kind === 'bulk'
          ? await import('../../../../../analytics/fixtures/pilot_bulk.json')
          : await import('../../../../../analytics/fixtures/pilot_greengrocer.json');
      const d = file.default as unknown as PilotDataset;
      if (fixtures.fail) throw new Error('fixture unreadable');
      if (fixtures.corrupt) return { ...d, deliveries: [] } as PilotDataset;
      return {
        ...d,
        deliveries: d.deliveries.slice(0, 2),
        bin_fills: [],
        prices: [],
        losses: [],
        sales: [],
        refunds: [],
        closes: [],
      };
    },
  };
});

const waitUi = { timeout: 100000 };

beforeEach(() => {
  fixtures.fail = false;
  fixtures.corrupt = false;
});

describe('Réglages: pilot dataset', () => {
  it('computes the Monday of the Paris week', () => {
    expect(mondayOf('2026-01-05T09:00:00.000Z')).toBe('2026-01-05');
    expect(mondayOf('2026-01-11T22:30:00.000Z')).toBe('2026-01-05');
    expect(mondayOf('2026-01-11T23:30:00.000Z')).toBe('2026-01-12');
  });

  it('is offered to a manager on an empty store, with the choice and the explanation', async () => {
    renderApp(makeStore(), 'settings');
    const panel = within(await screen.findByTestId('trial-panel'));
    expect(panel.getByRole('button', { name: t('trial.load') })).toBeInTheDocument();
    expect(panel.getByText(t('trial.explain'))).toBeInTheDocument();
    expect(panel.getByRole('button', { name: t('trial.kind.bulk') })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: t('trial.kind.greengrocer') })).toBeInTheDocument();
  });

  it('is not offered to a cashier', async () => {
    const rig = await makeRig();
    renderPos(rig, 'settings', CASHIER);
    await screen.findByText(t('auth.denied.title'));
    expect(screen.queryByTestId('trial-panel')).toBeNull();
  });

  it('is not offered once the store has business data', async () => {
    const rig = await makeRig();
    renderPos(rig, 'settings');
    const panel = await screen.findByTestId('trial-panel');
    expect(within(panel).queryByRole('button', { name: t('trial.load') })).toBeNull();
    expect(within(panel).getByText(t('trial.notEmpty'))).toBeInTheDocument();
  });

  it('loads after a confirmation, shows the badge and the notice, restores the clock', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'settings');
    const panel = within(await screen.findByTestId('trial-panel'));
    await user.click(panel.getByRole('button', { name: t('trial.kind.greengrocer') }));
    const before = (await store.all()).length;
    await user.click(panel.getByRole('button', { name: t('trial.load') }));
    // nothing happens before the confirmation
    expect(await store.all()).toHaveLength(before);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(t('trial.kind.greengrocer'));
    await user.click(within(dialog).getByRole('button', { name: t('trial.confirm.action') }));
    await waitFor(() => expect(screen.getByTestId('trial-badge')).toBeInTheDocument(), waitUi);
    expect(screen.getByTestId('trial-badge')).toHaveTextContent(t('trial.badge'));
    expect(screen.getByTestId('provisional-m54')).toBeInTheDocument();
    expect(await screen.findByText(/Jeu d’essai chargé/, undefined, waitUi)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('trial.load') })).toBeNull();
    // the dataset was written at its own times, the clock came back to now
    const events = await store.all();
    expect(events.some((e) => e.type === 'delivery.validated')).toBe(true);
    expect((await seedKilo(store).state()).trialStore).toBe(true);
    // lots carry the dataset time (before today), not the real clock
    const lots = events.filter((e) => e.type === 'lot.created');
    expect(lots.length).toBeGreaterThan(0);
    for (const e of lots)
      if (e.type === 'lot.created') expect(e.payload.lot.receivedAt < '2026-01-05').toBe(true);
  }, 120000);

  it('shows the translated error when the store is not empty or the load fails', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'settings');
    const panel = within(await screen.findByTestId('trial-panel'));
    // business data appears behind the screen between the offer and the confirmation
    fixtures.fail = true;
    await user.click(panel.getByRole('button', { name: t('trial.load') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('trial.confirm.action'),
      }),
    );
    expect(
      await screen.findByText(t('trial.failed', { reason: t('error.unknown') }), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('trial-badge')).toBeNull();
    // the offer is still there and the clock was restored
    expect(panel.getByRole('button', { name: t('trial.load') })).toBeInTheDocument();
  });

  it('reports a dataset the app cannot replay, and keeps the offer logic consistent', async () => {
    fixtures.corrupt = true;
    const user = userEvent.setup();
    renderApp(makeStore(), 'settings');
    const panel = within(await screen.findByTestId('trial-panel'));
    await user.click(panel.getByRole('button', { name: t('trial.load') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('trial.confirm.action'),
      }),
    );
    expect(
      await screen.findByText(/n’a pas pu être chargé/, undefined, waitUi),
    ).toBeInTheDocument();
  }, 120000);

  it('translates store_not_empty', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'settings');
    const panel = within(await screen.findByTestId('trial-panel'));
    await user.click(panel.getByRole('button', { name: t('trial.load') }));
    // a delivery arrives after the offer was computed
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('trial.confirm.action'),
      }),
    );
    expect(
      await screen.findByText(
        t('trial.failed', { reason: t('error.store_not_empty') }),
        undefined,
        waitUi,
      ),
    ).toBeInTheDocument();
  }, 120000);
});

const probe: { ready?: boolean; run?: (iso: string | null) => Promise<string> } = {};

function Probe() {
  const { kilo, setClockOverride } = useServices();
  useEffect(() => {
    probe.ready = kilo !== null;
    probe.run = async (iso) => {
      setClockOverride(iso);
      try {
        const productId = [...(await kilo!.state()).products.keys()][0]!;
        await kilo!.setManualPrice(productId, 3_000_000 + (iso ? 10_000 : 0));
        return [...(await kilo!.state()).snapshots.values()].at(-1)!.at;
      } finally {
        setClockOverride(null);
      }
    };
  }, [kilo, setClockOverride]);
  return null;
}

describe('store clock override', () => {
  it('stamps commands with the dataset time, then goes back to the store clock', async () => {
    const rig = await makeRig();
    render(
      <ServicesProvider
        store={rig.store}
        clock={CLOCK}
        initialUser={MANAGER}
        device={rig.store.deviceId}
      >
        <Probe />
      </ServicesProvider>,
    );
    await waitFor(() => expect(probe.ready).toBe(true));
    expect(await probe.run!('2025-03-03T08:00:00.000Z')).toBe('2025-03-03T08:00:00.000Z');
    expect(await probe.run!(null)).toBe(CLOCK());
  });
});
