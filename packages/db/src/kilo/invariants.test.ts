import { describe, expect, it } from 'vitest';
import type { KiloEvent, TicketDraft } from '@kilo/core';
import { catalogueEvents, makePos } from './test-util.js';

/** Small seeded PRNG so failures reproduce. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('invariant 1: commands only append', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`random command sequence, seed ${seed}: the log is only ever extended`, async () => {
      const rand = rng(seed);
      const { kilo, store, ctl } = makePos({ start: '2026-03-10T08:00:00Z' });
      await store.appendMany(
        catalogueEvents({
          products: [
            { id: 'a', kind: 'packaged', unit: 'piece', vatBps: 550 },
            { id: 'b', kind: 'produce', unit: 'kg', vatBps: 2000 },
          ],
          lots: [
            {
              id: 'la',
              productId: 'a',
              expiry: '2027-01-01',
              receivedAt: '2026-03-01T00:00:00Z',
              qty: 50000,
            },
            {
              id: 'lb',
              productId: 'b',
              expiry: '2026-04-01',
              receivedAt: '2026-03-01T00:00:00Z',
              qty: 50000,
            },
          ],
          prices: [
            { id: 'sa', productId: 'a', unitPriceMicros: 1_990_000, from: '2026-03-01T00:00:00Z' },
            { id: 'sb', productId: 'b', unitPriceMicros: 3_450_000, from: '2026-03-01T00:00:00Z' },
          ],
        }),
      );
      let snapshot: KiloEvent[] = await store.all();
      const sales: { id: string; lines: string[] }[] = [];
      for (let step = 0; step < 40; step++) {
        ctl.now = `2026-03-10T${String(8 + Math.floor(step / 4)).padStart(2, '0')}:${String((step % 4) * 10).padStart(2, '0')}:00Z`;
        const pick = Math.floor(rand() * 6);
        const draft: TicketDraft = {
          lines: [
            rand() < 0.5
              ? { kind: 'unit', productId: 'a', quantityMilli: 1000 * (1 + Math.floor(rand() * 5)) }
              : {
                  kind: 'weight',
                  productId: 'b',
                  grossGrams: 100 + Math.floor(rand() * 2000),
                  tareGrams: 0,
                },
          ],
          payments: [{ method: 'cash', amountMicros: 100_000_000 }],
        };
        try {
          if (pick <= 2) {
            const r = await kilo.completeSale(draft);
            sales.push({ id: r.sale.id, lines: r.sale.lines.map((l) => l.id) });
          } else if (pick === 3 && sales.length > 0) {
            const s = sales[Math.floor(rand() * sales.length)]!;
            await kilo.refund(
              s.id,
              [{ saleLineId: s.lines[0]!, quantity: 1, restock: rand() < 0.5 }],
              'cash',
            );
          } else if (pick === 4) {
            await kilo.abandonTicket(draft);
          } else if (pick === 5) {
            await kilo.setManualPrice('a', 1_900_000 + Math.floor(rand() * 10) * 10_000);
          }
        } catch {
          // rejected commands must not write either
        }
        const now = await store.all();
        expect(now.length).toBeGreaterThanOrEqual(snapshot.length);
        // every previously stored event is byte-identical, in the same position
        for (let i = 0; i < snapshot.length; i++) expect(now[i]).toEqual(snapshot[i]);
        snapshot = now;
      }
      await kilo.closeDay(0, 0);
      const final = await store.all();
      for (let i = 0; i < snapshot.length; i++) expect(final[i]).toEqual(snapshot[i]);
      expect((await store.verify()).ok).toBe(true);
    });
  }

  it('a rejected command writes nothing', async () => {
    const { kilo, store } = makePos();
    const n = (await store.all()).length;
    await expect(kilo.completeSale({ lines: [] })).rejects.toBeDefined();
    await expect(kilo.refund('x', [], 'cash')).rejects.toBeDefined();
    expect((await store.all()).length).toBe(n);
  });
});
