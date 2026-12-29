// 3,000 products: the import and the replay of its events stay far from quadratic.
import type { ImportInput, ProductRow, StockRow } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';

/** A valid EAN-13 for n. */
function ean(n: number): string {
  const d = `300${String(n).padStart(9, '0')}`;
  const sum = [...d].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return d + ((10 - (sum % 10)) % 10);
}

function catalogue(size: number): ImportInput {
  const products: ProductRow[] = [];
  const stock: StockRow[] = [];
  for (let i = 0; i < size; i++) {
    const base = { file: 'a.csv', line: i + 2, issues: [], externalId: `A${i}` };
    const packaged = i % 2 === 0;
    products.push({
      ...base,
      name: `Produit ${i}`,
      saleUnit: packaged ? 'piece' : 'kg',
      gtin: ean(i),
      supplierName: `Fournisseur ${i % 30}`,
      purchasePriceHtMicros: 1_000_000 as never,
      sellingPriceTtcMicros: 2_500_000 as never,
    });
    stock.push({
      ...base,
      quantity: 5_000,
      ...(packaged ? { lotNumber: `L${i}`, expiry: '2027-01-01' } : {}),
    });
  }
  return { source: 'geskopro', products, stock };
}

function make(deviceId: string) {
  const store = new MemoryEventStore({ storeId: 'S', deviceId });
  const kilo = createKilo({
    store,
    clock: () => '2026-01-05T09:00:00.000Z',
    actor: 'u1',
    role: 'manager',
  });
  return { kilo, store };
}

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const start = performance.now();
  return [await fn(), Math.round(performance.now() - start)];
}

describe('import of 3,000 products', () => {
  it('plans, applies, re-runs and replays', async () => {
    const data = catalogue(3_000);
    const a = make('A');
    const [plan, planMs] = await timed(() => a.kilo.planImport(data));
    const [res, applyMs] = await timed(() => a.kilo.applyImport(plan));
    expect(res.complete).toBe(true);
    const [again, againMs] = await timed(() => a.kilo.planImport(data));
    expect(again.items.every((i) => i.action === 'unchanged')).toBe(true);

    const events = await a.store.all();
    const b = make('B');
    const [, importMs] = await timed(() => b.store.importRemote(events));
    const [state, replayMs] = await timed(() => b.kilo.state());
    expect(state.products.size).toBe(3_000);
    expect(state.stockByProduct.size).toBe(3_000);
    // One more command on the full catalogue (a settle over every code claim).
    const [, oneMs] = await timed(() =>
      b.kilo.createFromScan({
        raw: ean(999_999),
        supplierId: [...state.suppliers.keys()][0]!,
        product: {
          name: 'Nouveau',
          category: 'c',
          kind: 'packaged',
          saleUnit: 'piece',
          vatBps: 550,
          allergens: [],
        },
        reference: { purchasePriceHtMicros: 0 },
      }),
    );
    console.log(
      `3000 products, ${events.length} events: plan ${planMs} ms, apply ${applyMs} ms, ` +
        `re-plan ${againMs} ms, sync import ${importMs} ms, replay ${replayMs} ms, ` +
        `next creation ${oneMs} ms`,
    );
  }, 120_000);
});
