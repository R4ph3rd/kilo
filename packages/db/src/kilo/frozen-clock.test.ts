import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SimulatedSigner } from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';
import { loadPilotDataset, type PilotDataset } from './pilot-seed.js';
import { priceRuleKey, KiloState } from './state.js';
import { seedCatalogue } from './test-util.js';

const FROZEN = '2026-12-16T09:00:00.000Z';
const FX = resolve(__dirname, '../../../../analytics/fixtures');

/** Ids that sort backwards: a tie broken by id then always picks the older record. */
const descendingIds = () => {
  let n = 0;
  return () => `id${String(1_000_000_000 - ++n)}`;
};

describe('trial dataset with a clock that does not move (K-RCV-040)', () => {
  it.each(['pilot_bulk.json', 'pilot_greengrocer.json'])(
    '%s loads with every event on the same instant',
    async (file) => {
      const dataset = JSON.parse(readFileSync(resolve(FX, file), 'utf8')) as PilotDataset;
      const newId = descendingIds();
      const store = new MemoryEventStore({
        storeId: 'S',
        deviceId: 'D',
        now: () => FROZEN,
        newId,
      });
      let clock = FROZEN;
      const kilo = createKilo({
        store,
        clock: () => clock,
        actor: 'u1',
        role: 'manager',
        newId,
        signer: new SimulatedSigner('pilot-register'),
      });
      await loadPilotDataset(kilo, dataset, {
        store,
        now: FROZEN,
        setClock: (iso) => {
          clock = iso;
        },
      });
      const events = await store.all();
      expect(new Set(events.map((e) => e.at))).toEqual(new Set([FROZEN]));
      expect(await store.verify()).toEqual({ ok: true });
    },
    600_000,
  );
});

describe('ties on the same instant follow the order of writing', () => {
  async function setup() {
    const newId = descendingIds();
    const store = new MemoryEventStore({ storeId: 'S', deviceId: 'D', now: () => FROZEN, newId });
    const kilo = createKilo({
      store,
      clock: () => FROZEN,
      actor: 'u1',
      role: 'manager',
      newId,
    });
    return { store, kilo, ...(await seedCatalogue(kilo)) };
  }

  it('margin rules, settings and bin fills: the last write wins, live and rebuilt', async () => {
    const { store, kilo, supplier, bulk } = await setup();
    const container = await kilo.createContainer({ code: 'BAC1' });
    for (const targetMarginBps of [3000, 4000])
      await kilo.savePriceRule({ level: 'store', targetMarginBps, floorMarginBps: 1000 });
    for (const value of ['a', 'b']) await kilo.setSetting('store.receiptFooter', value);
    const lots = ['lot-z', 'lot-a'];
    await store.appendMany(
      lots.map((id) => ({
        type: 'lot.created' as const,
        actor: 'u1',
        payload: {
          lot: {
            id,
            productId: bulk.id,
            supplierId: supplier.id,
            supplierProductId: 'sp',
            deliveryId: 'del',
            lotNumber: id,
            internal: false,
            expiry: null,
            expiryKind: 'none' as const,
            origin: null,
            receivedAt: FROZEN,
          },
        },
      })),
    );
    for (const lotId of lots)
      await kilo.fillContainer({ containerId: container.id, lotId, qty: 1000 });

    const live = await kilo.state();
    for (const s of [live, KiloState.rebuild(await store.all())]) {
      expect(s.priceRules.get(priceRuleKey('store', null))!.targetMarginBps).toBe(4000);
      expect(s.settingsHistory.get('store.receiptFooter')!.map((c) => c.value)).toEqual(['a', 'b']);
      expect(s.containers.get(container.id)!.currentLotId).toBe('lot-a');
      expect(s.lotClosedAt.has('lot-z')).toBe(true);
    }
    expect(await store.verify()).toEqual({ ok: true });
  });

  it('the latest proposal of a product stays pending, and the latest price is in force', async () => {
    const { store, kilo, produce } = await setup();
    const propose = (proposalId: string, priceTtcMicros: number) =>
      store.append({
        type: 'price.proposed',
        actor: 'u1',
        payload: {
          proposalId,
          productId: produce.id,
          costMicros: 1_000_000 as never,
          priceTtcMicros: priceTtcMicros as never,
          unitPriceMicros: priceTtcMicros as never,
          origin: 'delivery',
          deliveryId: null,
        },
      });
    // the older proposal has the greater id
    await propose('p-z', 2_000_000);
    await propose('p-a', 3_000_000);
    await expect(kilo.acceptProposal('p-z')).rejects.toThrow('proposal is superseded');
    const first = await kilo.acceptProposal('p-a');
    await propose('p-0', 4_000_000);
    const second = await kilo.acceptProposal('p-0');

    for (const s of [await kilo.state(), KiloState.rebuild(await store.all())]) {
      expect(s.currentSnapshot(produce.id, FROZEN)!.id).toBe(second.id);
      expect(s.snapshotsByProduct.get(produce.id)!.map((x) => x.id)).toEqual([first.id, second.id]);
    }
  });
});
