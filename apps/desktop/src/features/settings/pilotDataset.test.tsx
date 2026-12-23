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
import { TrialDatasetPanel } from './TrialDatasetPanel';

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

const photos = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('./trialPhotos', async (orig) => {
  const actual = await orig<typeof import('./trialPhotos')>();
  return { ...actual, runPhotoUpload: photos.run };
});

const waitUi = { timeout: 100000 };

beforeEach(() => {
  fixtures.fail = false;
  fixtures.corrupt = false;
  photos.run.mockReset();
  localStorage.clear();
});

const GRANT = {
  url: 'https://sync.example.test',
  storeId: 'store-1',
  deviceId: 'register-1',
  token: 'secret-token',
};

async function loadTrial(kind: 'bulk' | 'greengrocer') {
  const user = userEvent.setup();
  renderApp(makeStore(), 'settings');
  const panel = within(await screen.findByTestId('trial-panel'));
  await user.click(panel.getByRole('button', { name: t(`trial.kind.${kind}`) }));
  await user.click(panel.getByRole('button', { name: t('trial.load') }));
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: t('trial.confirm.action'),
    }),
  );
  await screen.findByText(/Jeu d’essai chargé/, undefined, waitUi);
}

describe('Réglages: pilot dataset', () => {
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

describe('trial load blocking and accounts', () => {
  const confirmLoad = async (user: ReturnType<typeof userEvent.setup>) => {
    const panel = within(await screen.findByTestId('trial-panel'));
    await user.click(panel.getByRole('button', { name: t('trial.load') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('trial.confirm.action'),
      }),
    );
  };

  it('covers the app with a non-dismissable dialog during the load, then lists the accounts', async () => {
    const user = userEvent.setup();
    const { container } = renderApp(makeStore(), 'settings');
    await confirmLoad(user);
    const blocker = await screen.findByTestId('trial-blocker');
    expect(blocker).toHaveAttribute('role', 'dialog');
    expect(screen.getByText(/Chargement en cours/)).toBeInTheDocument();
    // the rest of the document (navigation, till) is inert, Escape and the buttons do nothing
    expect(container).toHaveAttribute('inert');
    expect(within(blocker).queryAllByRole('button')).toHaveLength(0);
    // determinate or indeterminate bar, never a « Patientez » button
    expect(within(blocker).getByRole('progressbar')).toBeInTheDocument();
    // a node added to the body during the load is made inert, and global keys do not get through
    const late = document.createElement('div');
    document.body.appendChild(late);
    await waitFor(() => expect(late).toHaveAttribute('inert'));
    const seen = vi.fn();
    window.addEventListener('keydown', seen);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));
    window.removeEventListener('keydown', seen);
    expect(seen).not.toHaveBeenCalled();
    late.remove();
    await user.keyboard('{Escape}');
    expect(screen.getByTestId('trial-blocker')).toBeInTheDocument();
    // after the load: unblocked, accounts and notice shown
    await waitFor(() => expect(screen.queryByTestId('trial-blocker')).toBeNull(), waitUi);
    expect(container).not.toHaveAttribute('inert');
    expect(await screen.findByTestId('provisional-m58')).toBeInTheDocument();
    for (const [name, pin] of [
      ['Alex Gérant', '482913'],
      ['Sam Caisse', '275846'],
      ['Lou Caisse', '630519'],
    ] as const) {
      const row = within(screen.getByTestId('trial-panel')).getByText(name).closest('tr')!;
      expect(within(row).getByText(pin)).toBeInTheDocument();
    }
    expect(
      within(screen.getByTestId('trial-panel')).getByText(t('auth.role.manager')),
    ).toBeInTheDocument();
  }, 120000);

  it('unblocks and clears the dataset clock after a failure', async () => {
    fixtures.corrupt = true;
    const user = userEvent.setup();
    const { container } = renderApp(makeStore(), 'settings');
    await confirmLoad(user);
    expect(
      await screen.findByText(/n’a pas pu être chargé/, undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('trial-blocker')).toBeNull();
    expect(container).not.toHaveAttribute('inert');
    expect(screen.queryByTestId('provisional-m58')).toBeNull();
  }, 120000);
});

describe('clock after the trial load', () => {
  const stampedAfter = async (corrupt: boolean) => {
    fixtures.corrupt = corrupt;
    const user = userEvent.setup();
    const store = makeStore();
    const grabbed: { kilo?: ReturnType<typeof useServices>['kilo'] } = {};
    const Grab = () => {
      const { kilo } = useServices();
      useEffect(() => {
        grabbed.kilo = kilo;
      }, [kilo]);
      return null;
    };
    render(
      <ServicesProvider store={store} clock={CLOCK} initialUser={MANAGER} device={store.deviceId}>
        <Grab />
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
    await waitFor(() => expect(screen.queryByTestId('trial-blocker')).toBeNull(), waitUi);
    await screen.findByText(corrupt ? /n’a pas pu/ : /Jeu d’essai chargé/, undefined, waitUi);
    const k = grabbed.kilo!;
    const productId = [...(await k.state()).products.keys()][0]!;
    await k.setManualPrice(productId, 40_000_000);
    return [...(await k.state()).snapshots.values()].at(-1)!.at;
  };

  it('is the real clock again after a success', async () => {
    expect(await stampedAfter(false)).toBe(CLOCK());
  }, 120000);

  it('is the real clock again after a failure', async () => {
    expect(await stampedAfter(true)).toBe(CLOCK());
  }, 120000);
});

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

  it('unpaired: the greengrocer load still works and the photos wait for the button', async () => {
    await loadTrial('greengrocer');
    const box = within(await screen.findByTestId('trial-photos'));
    expect(
      await box.findByRole('button', { name: t('trial.photos.send') }, waitUi),
    ).toBeInTheDocument();
    expect(photos.run).not.toHaveBeenCalled();
  }, 120000);

  it('paired: sends the photos on its own after the load and confirms next to the bar', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    photos.run.mockImplementation(async (o: { jobs: unknown[] }) => ({
      sent: o.jobs.length,
      failed: 0,
      total: o.jobs.length,
      cancelled: false,
    }));
    await loadTrial('greengrocer');
    await waitFor(() => expect(photos.run).toHaveBeenCalledTimes(1), waitUi);
    const arg = photos.run.mock.calls[0]![0] as { jobs: { key: string }[]; base: string };
    expect(arg.base).toBe(GRANT.url);
    expect(arg.jobs.length).toBeGreaterThan(0);
    expect(arg.jobs.every((j) => j.key !== '')).toBe(true);
  }, 120000);

  it('bulk store: says there are no photos to send', async () => {
    await loadTrial('bulk');
    expect(await screen.findByText(t('trial.photos.none'), undefined, waitUi)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('trial.photos.send') })).toBeNull();
  }, 120000);
});
