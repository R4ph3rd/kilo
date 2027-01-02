import { describe, expect, it } from 'vitest';
import { GENESIS_HASH, hashEvent, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import { KiloState } from './state.js';
import { catalogueEvents, makePos } from './test-util.js';

// R2-1: the current lot of a bin is decided by fill time, never by arrival order.

/** Canonical projection without `pos`, which records arrival order by design. */
const canon = (s: KiloState): string =>
  JSON.stringify(s.toJSON(), (k, v) => (k === 'pos' ? undefined : v));

const fillEvent = async (
  deviceId: string,
  id: string,
  containerId: string,
  lotId: string,
  filledAt: string,
): Promise<KiloEvent> => {
  const unhashed = {
    id,
    storeId: 'S',
    deviceId,
    seq: 1,
    at: filledAt,
    actor: 'u',
    type: 'container.filled',
    payload: { fill: { id: `f-${id}`, containerId, lotId, filledAt, quantityGrams: 1000 } },
  } as UnhashedEvent;
  return {
    ...unhashed,
    prevHash: GENESIS_HASH,
    hash: await hashEvent(GENESIS_HASH, unhashed),
  } as KiloEvent;
};

async function setup() {
  const p = makePos({ start: '2026-03-10T09:00:00.000Z' });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'riz', kind: 'bulk', unit: 'kg', vatBps: 550, category: 'Vrac', name: 'Riz' },
      ],
      lots: ['riz1', 'riz2', 'riz3'].map((id, i) => ({
        id,
        productId: 'riz',
        expiry: `2026-1${i}-01`,
        receivedAt: '2026-03-01T08:00:00Z',
        qty: 5000,
      })),
      prices: [
        {
          id: 'snap-riz',
          productId: 'riz',
          unitPriceMicros: 3_000_000,
          from: '2026-03-01T00:00:00Z',
        },
      ],
    }),
  );
  const bin = await p.kilo.createContainer({ code: 'BIN1' });
  return { ...p, bin };
}

describe('R2-1: bin lot by fill time', () => {
  it('a fill that arrives late but is older does not become the current lot, live or rebuilt', async () => {
    const { kilo, store, ctl, bin } = await setup();
    // local fill at 11:00 with riz1, then B's older fill (10:00, riz2) is imported afterwards
    await kilo.state();
    ctl.now = '2026-03-10T11:00:00.000Z';
    await kilo.fillContainer({ containerId: bin.id, lotId: 'riz1', qty: 1000 });
    const older = await fillEvent('B', 'b1', bin.id, 'riz2', '2026-03-10T10:00:00.000Z');
    expect((await store.importRemote([older])).imported).toBe(1);

    const live = await kilo.state();
    const rebuilt = KiloState.rebuild(await store.all());
    expect(live.containers.get(bin.id)!.currentLotId).toBe('riz1');
    expect(rebuilt.containers.get(bin.id)!.currentLotId).toBe('riz1');
    expect(live.lotClosedAt.get('riz2')).toBe('2026-03-10T11:00:00.000Z');
    expect(canon(live)).toBe(canon(rebuilt));
  });

  it('two fills imported in either order give the same state, with ties broken by chain position', async () => {
    const { store, bin } = await setup();
    const base = await store.all();
    const a = await fillEvent('A', 'a1', bin.id, 'riz1', '2026-03-10T10:00:00.000Z');
    const b = await fillEvent('B', 'b1', bin.id, 'riz2', '2026-03-10T10:00:00.000Z'); // same instant
    const c = await fillEvent('C', 'c1', bin.id, 'riz3', '2026-03-10T09:30:00.000Z');
    const orders = [
      [a, b, c],
      [b, a, c],
      [c, b, a],
      [b, c, a],
    ];
    const jsons = orders.map((o) => canon(KiloState.rebuild([...base, ...o])));
    expect(new Set(jsons).size).toBe(1);
    const s = KiloState.rebuild([...base, ...orders[0]!]);
    expect(s.containers.get(bin.id)!.currentLotId).toBe('riz2'); // device B > device A
    expect(s.containers.get(bin.id)!.fillCount).toBe(3);
  });

  it('the sale draws the lot of the latest fill, whatever the arrival order', async () => {
    for (const lateFirst of [true, false]) {
      const { kilo, store, bin } = await setup();
      const early = await fillEvent('B', 'b1', bin.id, 'riz1', '2026-03-10T10:00:00.000Z');
      const late = await fillEvent('B2', 'b2', bin.id, 'riz2', '2026-03-10T11:00:00.000Z');
      await store.importRemote(lateFirst ? [late, early] : [early, late]);
      const r = await kilo.completeSale({
        lines: [{ kind: 'weight', productId: 'riz', grossGrams: 1000 }],
        payments: [{ method: 'cash', amountMicros: 3_000_000 }],
      });
      expect(r.sale.lines[0]!.allocations).toEqual([{ lotId: 'riz2', quantity: 1000 }]);
    }
  });
});
