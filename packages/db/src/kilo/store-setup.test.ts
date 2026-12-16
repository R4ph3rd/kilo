import { describe, expect, it } from 'vitest';
import { defaultLegalMentions, renderSoftwareMention, storeSetup } from '@kilo/core';
import { KiloError } from './errors.js';
import { catalogueEvents, makePos } from './test-util.js';

const seedStock = (store: ReturnType<typeof makePos>['store'], withName: boolean) =>
  store.appendMany(
    catalogueEvents({
      products: [{ id: 'p1', kind: 'packaged', unit: 'piece', vatBps: 550 }],
      lots: [
        { id: 'l1', productId: 'p1', expiry: '2027-01-01', receivedAt: '2026-01-01', qty: 10000 },
      ],
      prices: [{ id: 'pr1', productId: 'p1', unitPriceMicros: 2_000_000, from: '2026-01-01' }],
    }).filter((e) => withName || e.type !== 'settings.changed'),
  );

describe('store setup (K-PLT-039)', () => {
  it('reports every missing item; only the store name blocks', async () => {
    const { kilo } = makePos();
    expect(await kilo.queries.storeSetup()).toEqual({
      complete: false,
      missing: ['storeName', 'address', 'siret', 'vatNumber', 'legalMentions'],
    });
    await kilo.setSetting('store.name', 'Chez Odile');
    expect(await kilo.queries.storeSetup()).toEqual({
      complete: true,
      missing: ['address', 'siret', 'vatNumber', 'legalMentions'],
    });
    await kilo.setSetting('store.address', '1 rue X');
    await kilo.setSetting('store.siret', '12345678901234');
    await kilo.setSetting('store.vatNumber', 'FR12345678901');
    await kilo.setSetting('store.receiptFooter', 'Merci');
    expect(await kilo.queries.storeSetup()).toEqual({ complete: true, missing: [] });
  });

  it('a blank name does not count as set', () => {
    expect(storeSetup({ 'store.name': '   ' }).complete).toBe(false);
  });

  it('proposes French default mentions with the version placeholder', async () => {
    const d = defaultLegalMentions();
    expect(d.receiptFooter).toBe('Merci de votre visite');
    expect(d.vatMention).toBe('Prix TTC, TVA incluse');
    expect(d.returnsNotice).not.toBe('');
    expect(renderSoftwareMention(d.softwareMention, '1.2.3')).toBe(
      'Logiciel de caisse Kilo, version 1.2.3',
    );
    const { kilo } = makePos();
    expect(await kilo.queries.defaultLegalMentions()).toEqual(d);
    await kilo.setSetting('store.receiptFooter', d.receiptFooter);
    expect((await kilo.queries.settings())['store.receiptFooter']).toBe(d.receiptFooter);
  });

  it('refuses an empty, blank or null store name', async () => {
    const { kilo } = makePos();
    for (const v of ['', '   ', null]) {
      await expect(kilo.setSetting('store.name', v)).rejects.toMatchObject({
        code: 'invalid_input',
      });
    }
    expect((await kilo.queries.settings())['store.name']).toBeUndefined();
  });

  it('refuses a sale with store_not_configured until the name is set', async () => {
    const { kilo, store } = makePos();
    await seedStock(store, false);
    const draft = {
      id: 't1',
      lines: [{ kind: 'product' as const, productId: 'p1', quantity: 1000 }],
      payments: [{ method: 'cash' as const, amountMicros: 2_000_000 }],
    } as never;
    const err = await kilo.completeSale(draft).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(KiloError);
    expect((err as KiloError).code).toBe('store_not_configured');
    await kilo.setSetting('store.name', 'Chez Odile');
    const err2 = await kilo.completeSale(draft).catch((e: unknown) => e);
    expect((err2 as KiloError).code ?? 'ok').not.toBe('store_not_configured');
  });
});
