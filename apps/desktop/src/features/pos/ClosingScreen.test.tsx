import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKilo } from '@kilo/db';
import { App } from '../../App';
import { t } from '../../i18n';
import { MANAGER } from '../../test/helpers';
import { makeRig, type Rig } from '../../test/pos';

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Clôture Z across Paris midnight', () => {
  it('turns the proposed day into a late Z when the Paris date changes while open', async () => {
    const seller = createKilo({
      store: rig.store,
      clock: () => '2026-03-10T09:00:00.000Z',
      actor: 'seed',
      deviceId: rig.store.deviceId,
      role: 'manager',
    });
    await seller.completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 2000 }],
      payments: [{ method: 'cash', amountMicros: 5_000_000 }],
    });
    // 22:59 in Paris (UTC+1): still the 10th. Midnight Paris is 23:00 UTC.
    let nowIso = '2026-03-10T21:59:00.000Z';
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.location.hash = '#/closing';
    render(
      <App
        store={rig.store}
        clock={() => nowIso}
        initialUser={MANAGER}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
        drafts={rig.drafts}
      />,
    );
    expect(await screen.findByText(/Clôture journalière \(Z\)/)).toBeInTheDocument();
    expect(screen.queryByText(t('pos.z.unclosed', { day: '10/03/2026' }))).toBeNull();
    nowIso = '2026-03-10T23:01:00.000Z';
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    await waitFor(() =>
      expect(screen.getByText(t('pos.z.unclosed', { day: '10/03/2026' }))).toBeInTheDocument(),
    );
  });
});
