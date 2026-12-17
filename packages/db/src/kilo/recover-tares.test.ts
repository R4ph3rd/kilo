import { describe, expect, it } from 'vitest';
import type { DraftLine } from '@kilo/core';
import { MemoryDraftStore } from '../drafts.js';
import { KiloError } from './errors.js';
import { catalogueEvents, makePos } from './test-util.js';

const DAY1 = '2026-03-10T09:00:00.000Z';

async function setup(role: 'manager' | 'cashier' = 'manager') {
  const p = makePos({ role, start: DAY1 });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        {
          id: 'pk',
          kind: 'packaged',
          unit: 'piece',
          vatBps: 550,
          category: 'E',
          name: 'Lentilles',
        },
        { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550, category: 'F', name: 'Tomates' },
      ],
      lots: [
        {
          id: 'pk1',
          productId: 'pk',
          expiry: '2026-06-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 10000,
        },
        {
          id: 'tom1',
          productId: 'tom',
          expiry: '2026-03-15',
          receivedAt: '2026-03-09T08:00:00Z',
          qty: 5000,
        },
      ],
      prices: [
        {
          id: 'snap-pk',
          productId: 'pk',
          unitPriceMicros: 2_500_000,
          from: '2026-03-01T00:00:00Z',
        },
        {
          id: 'snap-tom',
          productId: 'tom',
          unitPriceMicros: 4_000_000,
          from: '2026-03-01T00:00:00Z',
        },
      ],
    }),
  );
  return p;
}

const unit = (q: number): DraftLine => ({ kind: 'unit', productId: 'pk', quantityMilli: q });
const weight: DraftLine = { kind: 'weight', productId: 'tom', grossGrams: 1250, tareGrams: 50 };

describe('recoverAbandonedTicket (K-POS-034)', () => {
  it('opens a new ticket with the same lines on their old snapshots, linked, append-only', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.abandonTicket({ id: 'A1', lines: [unit(2000), weight] }, 'interrupted');
    const q = await kilo.queries.recoverableAbandonedTicket();
    expect(q).toMatchObject({ ticketId: 'A1', lineCount: 2, reason: 'interrupted' });
    ctl.now = '2026-03-10T10:00:00Z';
    await kilo.setManualPrice('pk', 3_000_000); // price changes afterwards
    const drafts = new MemoryDraftStore();
    const before = (await store.all()).length;
    const r = await kilo.recoverAbandonedTicket('A1', drafts);
    expect(r.recoveredFrom).toBe('A1');
    expect(r.draft.id).not.toBe('A1');
    expect(r.draft.recoveredFrom).toBe('A1');
    expect(r.priceChangedProductIds).toEqual(['pk']);
    expect((await drafts.loadOpen())?.id).toBe(r.draft.id);
    expect((await store.all()).length).toBe(before + 1);
    expect((await store.byType('sale.abandoned')).length).toBe(1); // history stays
    expect(await kilo.queries.recoverableAbandonedTicket()).toBeNull();
    // snapshots kept: sells at the abandoned price, not the new one
    const sale = await kilo.completeSale({
      ...r.draft,
      payments: [{ method: 'cash', amountMicros: 20_000_000 }],
    });
    expect(sale.sale.lines[0]!.unitPriceMicros).toBe(2_500_000);
    expect(sale.sale.lines[1]!.grossGrams).toBe(1250);
    expect(sale.sale.lines[1]!.tareGrams).toBe(50);
    expect((await store.verify()).ok).toBe(true);
  });

  it('refuses a second recovery, an unknown id and a non-latest ticket', async () => {
    const { kilo } = await setup();
    await kilo.abandonTicket({ id: 'A1', lines: [unit(1000)] }, null);
    await kilo.abandonTicket({ id: 'A2', lines: [unit(1000)] }, null);
    expect(await kilo.queries.recoverableAbandonedTicket()).toMatchObject({ ticketId: 'A2' });
    const code = async (p: Promise<unknown>) =>
      p.then(
        () => 'ok',
        (e) => (e as KiloError).code,
      );
    expect(await code(kilo.recoverAbandonedTicket('nope'))).toBe('not_found');
    expect(await code(kilo.recoverAbandonedTicket('A1'))).toBe('not_recoverable');
    expect(await code(kilo.recoverAbandonedTicket('A2'))).toBe('ok');
    expect(await code(kilo.recoverAbandonedTicket('A2'))).toBe('already_recovered');
    expect(await code(kilo.recoverAbandonedTicket('A1'))).toBe('not_recoverable');
  });

  it('refuses another business day, and a busy open-ticket slot writes nothing', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.abandonTicket({ id: 'A1', lines: [unit(1000)] }, null);
    const drafts = new MemoryDraftStore();
    await drafts.saveOpen({ id: 'busy', lines: [unit(1000)] });
    const n = (await store.all()).length;
    await expect(kilo.recoverAbandonedTicket('A1', drafts)).rejects.toMatchObject({
      code: 'open_ticket_conflict',
    });
    expect((await store.all()).length).toBe(n);
    ctl.now = '2026-03-11T08:00:00Z';
    expect(await kilo.queries.recoverableAbandonedTicket()).toBeNull();
    await expect(kilo.recoverAbandonedTicket('A1')).rejects.toMatchObject({
      code: 'not_recoverable',
    });
  });
});

describe('bag tares (K-POS-034)', () => {
  it('has defaults, is set by the manager only, validated 0..200 g', async () => {
    const { kilo, store } = await setup();
    expect(await kilo.queries.bagTares()).toEqual({ kraftGrams: 8, plasticGrams: 3 });
    await kilo.saveBagTares({ kraftGrams: 12 });
    expect(await kilo.queries.bagTares()).toEqual({ kraftGrams: 12, plasticGrams: 3 });
    const n = (await store.byType('settings.changed')).length;
    await kilo.saveBagTares({ kraftGrams: 12 }); // unchanged: skipped
    expect((await store.byType('settings.changed')).length).toBe(n);
    for (const bad of [-1, 201, 1.5, Number.NaN])
      await expect(kilo.saveBagTares({ plasticGrams: bad })).rejects.toMatchObject({
        code: 'invalid_input',
      });
    await expect(kilo.setSetting('tare:bag_plastic', '5')).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await kilo.setSetting('tare:bag_plastic', 0);
    expect((await kilo.queries.bagTares()).plasticGrams).toBe(0);
  });

  it('refuses a cashier', async () => {
    const { kilo } = await setup('cashier');
    await expect(kilo.saveBagTares({ kraftGrams: 10 })).rejects.toMatchObject({
      code: 'forbidden',
    });
  });
});
