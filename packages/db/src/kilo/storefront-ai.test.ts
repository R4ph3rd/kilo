import { describe, expect, it } from 'vitest';
import {
  basketImageInput,
  imageSourceHash,
  productImageInput,
  storefrontSourceFrom,
  validateEventShape,
  type GeneratedImage,
  type KiloEvent,
} from '@kilo/core';
import { KiloError } from './errors.js';
import { KiloState } from './state.js';
import { storefrontSourceOf } from './storefront-queries.js';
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
      ],
      lots: [{ id: 'l1', productId: 'tom', expiry: '2026-03-20', receivedAt: PAST, qty: 9000 }],
      prices: [{ id: 's1', productId: 'tom', unitPriceMicros: 4_000_000, from: PAST }],
    }),
  );
  return p;
}
type Pos = Awaited<ReturnType<typeof setup>>;

const record = (targetId: string, sourceHash: string, imageId = 'ai-1'): GeneratedImage => ({
  targetId,
  imageId,
  provider: 'fake',
  model: 'fake-1',
  promptHash: 'b'.repeat(64),
  sourceHash,
});
const hashOf = async (p: Pos, id: string) => {
  const src = storefrontSourceFrom(await p.store.all());
  return imageSourceHash((productImageInput(src, id) ?? basketImageInput(src, id))!);
};
const code = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => (e instanceof KiloError ? e.code : 'other'),
  );
const settings = { enabled: true, provider: 'gemini', model: 'image-model', dailyCap: 50 };

describe('AI image events (K-PLT-139)', () => {
  it('are manager only', async () => {
    for (const role of ['cashier', 'receiver'] as const) {
      const { kilo } = await setup(role);
      expect(await code(kilo.saveAiImageSettings(settings))).toBe('forbidden');
      expect(await code(kilo.recordGeneratedImage('product', record('tom', 'a'.repeat(64))))).toBe(
        'forbidden',
      );
    }
  });

  it('saves settings without any key, chained and skipping an identical write', async () => {
    const p = await setup();
    expect(await p.kilo.queries.storefrontAiSettings()).toBeNull();
    await p.kilo.saveAiImageSettings({ ...settings, apiKey: 'secret' } as never);
    const n = (await p.store.all()).length;
    await p.kilo.saveAiImageSettings(settings);
    const events = await p.store.all();
    expect(events.length).toBe(n);
    const last = events.at(-1)!;
    expect(last.type).toBe('storefront.ai_settings_set');
    expect(last.payload).toEqual(settings);
    expect(validateEventShape(last)).toBeUndefined();
    expect(last.prevHash).toBe(events.at(-2)!.hash);
    expect(JSON.stringify(events)).not.toContain('secret');
    expect(await p.kilo.queries.storefrontAiSettings()).toEqual(settings);
    expect(await code(p.kilo.saveAiImageSettings({ ...settings, dailyCap: -1 }))).toBe(
      'invalid_input',
    );
  });

  it('records a product image; a personal photo wins and saving settings keeps it generated', async () => {
    const p = await setup();
    await p.kilo.saveProductOnline({ productId: 'tom', published: true });
    await p.kilo.recordGeneratedImage('product', record('tom', await hashOf(p, 'tom')));
    const n = (await p.store.all()).length;
    await p.kilo.recordGeneratedImage('product', record('tom', await hashOf(p, 'tom')));
    expect((await p.store.all()).length).toBe(n);

    let row = (await p.kilo.queries.storefrontProducts())[0]!;
    expect(row.image).toEqual({ imageId: 'ai-1', generated: true });
    expect(row.settings.imageId).toBeUndefined();
    expect(await p.kilo.queries.productPhoto('tom')).toBeUndefined();
    expect((await p.kilo.queries.storefront(NOW)).products[0]).toMatchObject({
      imageId: 'ai-1',
      imageGenerated: true,
    });

    await p.kilo.setProductPhoto({ productId: 'tom', imageId: 'mine' });
    await p.kilo.recordGeneratedImage('product', record('tom', await hashOf(p, 'tom'), 'ai-2'));
    row = (await p.kilo.queries.storefrontProducts())[0]!;
    expect(row.image).toEqual({ imageId: 'mine', generated: false });
    expect(row.generated?.imageId).toBe('ai-2');

    await p.kilo.saveProductOnline({ productId: 'tom', published: true, imageRemoved: true });
    row = (await p.kilo.queries.storefrontProducts())[0]!;
    expect(row.image).toEqual({ imageId: 'ai-2', generated: true });
    // A second identical removal writes nothing, although a generated image is shown.
    const m = (await p.store.all()).length;
    await p.kilo.saveProductOnline({ productId: 'tom', published: true, imageRemoved: true });
    expect((await p.store.all()).length).toBe(m);
  });

  it('lists stale product and basket images', async () => {
    const p = await setup();
    const offer = await p.kilo.saveOffer({
      kind: 'basket',
      title: 'Panier',
      items: [{ productId: 'tom', quantity: 1000 }],
      priceTtcMicros: 3_000_000,
      validFrom: PAST,
      validTo: FUTURE,
    });
    await p.kilo.recordGeneratedImage('product', record('tom', await hashOf(p, 'tom')));
    await p.kilo.recordGeneratedImage('offer', record(offer.id, await hashOf(p, offer.id), 'ai-b'));
    expect(await p.kilo.queries.storefrontOfferImage(offer.id)).toEqual({
      imageId: 'ai-b',
      generated: true,
    });
    expect(await p.kilo.queries.staleGeneratedImages()).toEqual({ productIds: [], offerIds: [] });
    await p.kilo.saveOffer({
      id: offer.id,
      kind: 'basket',
      title: 'Panier',
      items: [{ productId: 'tom', quantity: 2000 }],
      priceTtcMicros: 3_000_000,
      validFrom: PAST,
      validTo: FUTURE,
    });
    expect(await p.kilo.queries.staleGeneratedImages()).toEqual({
      productIds: [],
      offerIds: [offer.id],
    });
    await p.store.appendMany([
      {
        type: 'product.updated',
        actor: 'u1',
        payload: { productId: 'tom', changes: { name: 'Tomates anciennes' } },
      },
    ]);
    expect(await p.kilo.queries.staleGeneratedImages()).toEqual({
      productIds: ['tom'],
      offerIds: [offer.id],
    });
    expect(await code(p.kilo.recordGeneratedImage('offer', record('nope', 'a'.repeat(64))))).toBe(
      'not_found',
    );
  });

  it('replays to the same projection duplicated and reordered, on a log with older events', async () => {
    const p = await setup();
    await p.kilo.saveProductOnline({ productId: 'tom', published: true });
    await p.kilo.saveAiImageSettings(settings);
    await p.kilo.recordGeneratedImage('product', record('tom', await hashOf(p, 'tom')));
    const events = await p.store.all();
    const replay = (list: KiloEvent[]) => {
      const state = new KiloState();
      const seen = new Set<string>();
      for (const e of list) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        state.apply(e);
      }
      return storefrontSourceOf(state);
    };
    const expected = replay(events);
    const late = events.filter((e) => e.type === 'product.image_generated');
    const rest = events.filter((e) => e.type !== 'product.image_generated');
    expect(replay([...late, ...rest, ...late])).toEqual(expected);
    expect(expected.generatedImages?.['tom']?.value.imageId).toBe('ai-1');
    expect(replay(rest)).not.toHaveProperty('generatedImages');
  });
});
