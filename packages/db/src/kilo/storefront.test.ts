import { describe, expect, it } from 'vitest';
import { reduceStorefrontSource, buildStorefront, storefrontSourceFrom } from '@kilo/core';
import { KiloError } from './errors.js';
import { KiloState } from './state.js';
import { catalogueEvents, makePos } from './test-util.js';

const NOW = '2026-03-10T12:00:00.000Z';
const PAST = '2026-03-01T00:00:00.000Z';
const FUTURE = '2026-03-31T00:00:00.000Z';

async function setup(role: 'manager' | 'cashier' | 'receiver' = 'manager') {
  const p = makePos({ role, start: NOW });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        {
          id: 'tom',
          kind: 'produce',
          unit: 'kg',
          vatBps: 550,
          category: 'Fruits',
          name: 'Tomates',
        },
        {
          id: 'len',
          kind: 'packaged',
          unit: 'piece',
          vatBps: 550,
          category: 'Epicerie',
          name: 'Lentilles',
        },
      ],
      lots: [
        { id: 'l1', productId: 'tom', expiry: '2026-03-20', receivedAt: PAST, qty: 9000 },
        { id: 'l2', productId: 'len', expiry: '2026-09-01', receivedAt: PAST, qty: 5000 },
      ],
      prices: [
        { id: 's1', productId: 'tom', unitPriceMicros: 4_000_000, from: PAST },
        { id: 's2', productId: 'len', unitPriceMicros: 2_000_000, from: PAST },
      ],
    }),
  );
  return p;
}

const code = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => (e instanceof KiloError ? e.code : 'other'),
  );

describe('storefront commands', () => {
  it('are manager only', async () => {
    for (const role of ['cashier', 'receiver'] as const) {
      const { kilo } = await setup(role);
      expect(await code(kilo.saveProductOnline({ productId: 'tom', published: true }))).toBe(
        'forbidden',
      );
      expect(await code(kilo.saveBanner({ title: 'x', startsAt: PAST, endsAt: FUTURE }))).toBe(
        'forbidden',
      );
      expect(
        await code(
          kilo.savePickupInfo({
            storeName: 'S',
            address: '',
            phone: '',
            hours: '',
            pickupInstructions: '',
          }),
        ),
      ).toBe('forbidden');
    }
  });

  it('publishes a product, latest write wins, an identical write is skipped', async () => {
    const { kilo, store } = await setup();
    await kilo.saveProductOnline({ productId: 'tom', published: true, description: 'Bonnes' });
    const n = (await store.all()).length;
    await kilo.saveProductOnline({ productId: 'tom', published: true, description: 'Bonnes' });
    expect((await store.all()).length).toBe(n);
    await kilo.saveProductOnline({
      productId: 'tom',
      published: true,
      description: 'Mieux',
      featured: true,
    });
    const rows = await kilo.queries.storefrontProducts();
    expect(rows.find((r) => r.productId === 'tom')!.settings).toEqual({
      productId: 'tom',
      published: true,
      description: 'Mieux',
      featured: true,
    });
    expect(rows.find((r) => r.productId === 'len')!.settings.published).toBe(false);
    const sf = await kilo.queries.storefront(NOW);
    expect(sf.products.map((p) => [p.id, p.description, p.availability])).toEqual([
      ['tom', 'Mieux', 'in_stock'],
    ]);
  });

  it('validates input', async () => {
    const { kilo } = await setup();
    expect(await code(kilo.saveProductOnline({ productId: 'nope', published: true }))).toBe(
      'not_found',
    );
    expect(
      await code(
        kilo.saveProductOnline({ productId: 'tom', published: true, description: 'x'.repeat(501) }),
      ),
    ).toBe('invalid_input');
    expect(await code(kilo.saveBanner({ title: 'x', startsAt: FUTURE, endsAt: PAST }))).toBe(
      'invalid_input',
    );
    expect(
      await code(
        kilo.saveBanner({
          title: 'x',
          startsAt: PAST,
          endsAt: FUTURE,
          link: { kind: 'product', targetId: 'zz' },
        }),
      ),
    ).toBe('not_found');
    expect(
      await code(
        kilo.saveOffer({
          kind: 'basket',
          title: 'P',
          items: [{ productId: 'zz', quantity: 1000 }],
          priceTtcMicros: 1,
          validFrom: PAST,
          validTo: FUTURE,
        }),
      ),
    ).toBe('not_found');
    expect(
      await code(
        kilo.saveOffer({
          kind: 'basket',
          title: 'P',
          items: [{ productId: 'tom', quantity: 1000 }],
          priceTtcMicros: -5,
          validFrom: PAST,
          validTo: FUTURE,
        }),
      ),
    ).toBe('invalid_input');
    for (const percentBps of [0, 9001])
      expect(
        await code(
          kilo.saveOffer({
            kind: 'percent',
            title: 'P',
            productIds: ['tom'],
            percentBps,
            validFrom: PAST,
            validTo: FUTURE,
          }),
        ),
      ).toBe('invalid_input');
    expect(
      await code(
        kilo.savePickupInfo({
          storeName: '',
          address: '',
          phone: '',
          hours: '',
          pickupInstructions: '',
        }),
      ),
    ).toBe('invalid_input');
  });

  it('edits and removes banners and offers as new events, never deleting', async () => {
    const { kilo, store } = await setup();
    await kilo.saveProductOnline({ productId: 'tom', published: true });
    const b = await kilo.saveBanner({ title: 'Promo', startsAt: PAST, endsAt: FUTURE, order: 2 });
    const o = await kilo.saveOffer({
      kind: 'percent',
      title: 'Tomates -20 %',
      productIds: ['tom'],
      percentBps: 2000,
      validFrom: PAST,
      validTo: FUTURE,
    });
    await kilo.saveBanner({ id: b.id, title: 'Promo 2', startsAt: PAST, endsAt: FUTURE });
    expect((await kilo.queries.storefrontBanners()).map((x) => [x.title, x.order])).toEqual([
      ['Promo 2', 2],
    ]);
    const before = (await store.all()).length;
    let sf = await kilo.queries.storefront(NOW);
    expect(sf.banners).toHaveLength(1);
    expect(sf.products[0]!.promo).toMatchObject({ priceTtcMicros: 3_200_000, percentBps: 2000 });
    await kilo.retireBanner(b.id);
    await kilo.retireOffer(o.id);
    await kilo.retireOffer(o.id);
    expect((await store.all()).length).toBe(before + 2);
    sf = await kilo.queries.storefront(NOW);
    expect(sf.banners).toEqual([]);
    expect(sf.offers).toEqual([]);
    expect(sf.products[0]!.promo).toBeUndefined();
    expect(await kilo.queries.storefrontBanners()).toEqual([]);
    expect(await kilo.queries.storefrontBanners({ includeRemoved: true })).toHaveLength(1);
    expect(await code(kilo.retireBanner('nope'))).toBe('not_found');
    expect(
      await code(kilo.saveBanner({ id: 'nope', title: 'x', startsAt: PAST, endsAt: FUTURE })),
    ).toBe('not_found');
  });

  it('links a banner to an existing offer, product or category only', async () => {
    const { kilo } = await setup();
    const o = await kilo.saveOffer({
      kind: 'basket',
      title: 'Panier',
      items: [{ productId: 'tom', quantity: 2000 }],
      priceTtcMicros: 7_000_000,
      validFrom: PAST,
      validTo: FUTURE,
    });
    for (const link of [
      { kind: 'offer', targetId: o.id },
      { kind: 'product', targetId: 'tom' },
      { kind: 'category', targetId: 'Fruits' },
    ] as const)
      await kilo.saveBanner({ title: link.kind, startsAt: PAST, endsAt: FUTURE, link });
    expect(
      await code(
        kilo.saveBanner({
          title: 'x',
          startsAt: PAST,
          endsAt: FUTURE,
          link: { kind: 'category', targetId: 'Rien' },
        }),
      ),
    ).toBe('not_found');
  });

  it('saves pickup info, which feeds the store block', async () => {
    const { kilo } = await setup();
    await kilo.savePickupInfo({
      storeName: ' Vrac & Co ',
      address: '1 rue X',
      phone: '0102030405',
      hours: 'Mar-Sam 9h-19h',
      pickupInstructions: 'A la caisse',
    });
    expect((await kilo.queries.storefrontPickup())?.storeName).toBe('Vrac & Co');
    expect((await kilo.queries.storefront(NOW)).store).toEqual({
      name: 'Vrac & Co',
      address: '1 rue X',
      phone: '0102030405',
      hours: 'Mar-Sam 9h-19h',
      pickupInfo: 'A la caisse',
    });
  });
});

describe('storefront projection equivalence and replay', () => {
  it('the db projection and the core fold of the event log give the same storefront', async () => {
    const { kilo, store } = await setup();
    await kilo.saveProductOnline({
      productId: 'tom',
      published: true,
      featured: true,
      sortRank: 1,
    });
    await kilo.saveProductOnline({ productId: 'len', published: true });
    await kilo.setSetting('lowStock:len', 6000);
    await kilo.saveOffer({
      kind: 'percent',
      title: 'Promo',
      productIds: ['tom', 'len'],
      percentBps: 1500,
      validFrom: PAST,
      validTo: FUTURE,
    });
    await kilo.saveBanner({ title: 'B', startsAt: PAST, endsAt: FUTURE });
    const events = await store.all();
    const viaDb = await kilo.queries.storefront(NOW);
    expect(buildStorefront(storefrontSourceFrom(events), NOW)).toEqual(viaDb);
    expect(viaDb.products.find((p) => p.id === 'len')!.availability).toBe('low');
    // order tolerance and duplicates: reversed, doubled
    const src = storefrontSourceFrom([...events].reverse());
    const rebuilt = buildStorefront(src, NOW);
    expect(rebuilt.banners).toEqual(viaDb.banners);
    expect(rebuilt.offers).toEqual(viaDb.offers);
    const state = KiloState.rebuild([...events, ...events]);
    expect(state.storefront.offers).toEqual(KiloState.rebuild(events).storefront.offers);
    const again = storefrontSourceFrom(events);
    for (const e of events) reduceStorefrontSource(again, e);
    expect(again.online).toEqual(src.online);
  });

  it('rejects malformed storefront events without breaking the projection', () => {
    const s = new KiloState();
    s.apply({
      id: 'x',
      storeId: 'S',
      deviceId: 'D',
      seq: 1,
      at: NOW,
      actor: 'u',
      prevHash: '0',
      hash: '0',
      type: 'storefront.offer_set',
      payload: { offer: { id: 'o', kind: 'percent', percentBps: 99999 } },
    } as never);
    expect(s.invalidEvents).toHaveLength(1);
    expect(Object.keys(s.storefront.offers)).toEqual([]);
  });
});
