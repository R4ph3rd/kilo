import { describe, expect, it } from 'vitest';
import type { EventDraft, Sale, TicketDraft } from '@kilo/core';
import { catalogueEvents, makePos } from './test-util.js';

const PRODUCTS = 60;

describe('performance on one year of data', () => {
  it('completes a 50-line sale in under 500 ms', async () => {
    const { kilo, store, ctl } = makePos({ start: '2027-03-10T09:00:00Z' });
    const products = Array.from({ length: PRODUCTS }, (_, i) => ({
      id: `p${i}`,
      kind: (i % 3 === 0 ? 'bulk' : i % 3 === 1 ? 'produce' : 'packaged') as
        'bulk' | 'produce' | 'packaged',
      unit: (i % 3 === 2 ? 'piece' : 'kg') as 'kg' | 'piece',
      vatBps: 550,
    }));
    const lots = products.flatMap((p, i) =>
      Array.from({ length: 52 }, (_, w) => ({
        id: `l${i}-${w}`,
        productId: p.id,
        expiry: `2027-${String(1 + (w % 12)).padStart(2, '0')}-28`,
        receivedAt: `2026-${String(1 + (w % 12)).padStart(2, '0')}-0${1 + (w % 7)}T08:00:00Z`,
        qty: 400_000,
      })),
    );
    const seed = catalogueEvents({
      products,
      lots,
      prices: products.map((p, i) => ({
        id: `s${i}`,
        productId: p.id,
        unitPriceMicros: 1_000_000 + i * 10_000,
        from: '2026-01-01T00:00:00Z',
      })),
    });
    await store.appendMany(seed);
    // one year of sales: 365 days x 100 tickets x 2 lines
    let batch: EventDraft[] = [];
    let id = 0;
    const flush = async () => {
      await store.appendMany(batch);
      batch = [];
    };
    for (let day = 0; day < 365; day++) {
      const d = new Date(Date.UTC(2026, 2, 10) + day * 86_400_000);
      const iso = d.toISOString().slice(0, 10);
      for (let t = 0; t < 100; t++) {
        const lines = [0, 1].map((k) => {
          const pi = (day * 7 + t * 3 + k) % PRODUCTS;
          const q = 500 + ((t * 37 + k) % 900);
          return {
            id: `sl${++id}`,
            productId: `p${pi}`,
            unit: products[pi]!.unit,
            quantity: q as never,
            unitPriceMicros: 1_000_000 as never,
            priceSnapshotId: `s${pi}`,
            vatBps: 550 as never,
            totalMicros: 10_000 as never,
            allocations: [{ lotId: `l${pi}-${(day + t) % 52}`, quantity: q as never }],
          };
        });
        const sale: Sale = {
          id: `sale${id}`,
          at: `${iso}T${String(8 + (t % 11)).padStart(2, '0')}:00:00.000Z`,
          lines,
          totalMicros: 20_000 as never,
          payments: [{ method: 'card', amountMicros: 20_000 as never }],
          ticketNumber: t + 1,
          deviceId: 'D',
          businessDay: iso,
        };
        batch.push({ type: 'sale.completed', actor: 'u', payload: { sale } });
        for (const l of lines)
          batch.push({
            type: 'stock.moved',
            actor: 'u',
            payload: {
              lotId: l.allocations[0]!.lotId,
              productId: l.productId,
              quantity: -l.quantity as never,
              reason: 'sale',
              refId: sale.id,
            },
          });
      }
      if (batch.length > 6000) await flush();
    }
    await flush();
    expect((await store.all()).length).toBeGreaterThan(100_000);

    const draft: TicketDraft = {
      lines: Array.from({ length: 50 }, (_, i): TicketDraft['lines'][number] =>
        i % 3 === 2
          ? { kind: 'unit', productId: `p${i + 3 - ((i + 3) % 3) + 2}`, quantityMilli: 1000 }
          : { kind: 'weight', productId: `p${i}`, grossGrams: 750 + i, tareGrams: 50 },
      ),
      payments: [{ method: 'cash', amountMicros: 1_000_000_000 }],
    };
    // fix up: unit lines need piece products (p2, p5, ...)
    draft.lines = draft.lines.map((l, i) =>
      l.kind === 'unit'
        ? { ...l, productId: `p${(i % 20) * 3 + 2}` }
        : { ...l, productId: `p${(i % 20) * 3 + (i % 2)}` },
    );
    // Register start-up: the projection catches up with the whole log once (not a sale).
    const w0 = performance.now();
    await kilo.state();
    console.log('projection catch-up of the year (ms):', Math.round(performance.now() - w0));
    const times: number[] = [];
    for (let run = 0; run < 3; run++) {
      ctl.now = `2027-03-10T09:0${run}:00Z`;
      const t0 = performance.now();
      const r = await kilo.completeSale(draft);
      times.push(performance.now() - t0);
      expect(r.sale.lines).toHaveLength(50);
    }
    console.log('completeSale x50 lines (ms):', times.map((t) => Math.round(t)).join(', '));
    for (const t of times) expect(t).toBeLessThan(500);
  }, 120_000);
});
