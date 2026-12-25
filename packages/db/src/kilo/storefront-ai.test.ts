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
import { KiloState } from './state.js';
import { storefrontSourceOf } from './storefront-queries.js';
import { catalogueEvents, makePos } from './test-util.js';

const NOW = '2026-03-10T12:00:00.000Z';
const PAST = '2026-03-01T00:00:00.000Z';
const FUTURE = '2026-03-31T00:00:00.000Z';

async function setup() {
  const p = makePos({ role: 'manager', start: NOW });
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
/** AI events are written by the server only (decision P2): tests append them as pulled events. */
const generated = (p: Pos, target: 'product' | 'offer', payload: GeneratedImage) =>
  p.store.appendMany([{ type: `${target}.image_generated`, actor: 'server', payload }]);
const saveSettings = (p: Pos) =>
  p.store.appendMany([{ type: 'storefront.ai_settings_set', actor: 'server', payload: settings }]);
const settings = { enabled: true, provider: 'gemini', model: 'image-model', dailyCap: 50 };

describe('AI image events (K-PLT-139)', () => {
  it('has no local command: only the server writes them', async () => {
    const { kilo } = await setup();
    expect(kilo).not.toHaveProperty('saveAiImageSettings');
    expect(kilo).not.toHaveProperty('recordGeneratedImage');
  });

  it('projects the settings pulled from the server', async () => {
    const p = await setup();
    expect(await p.kilo.queries.storefrontAiSettings()).toBeNull();
    await saveSettings(p);
    const last = (await p.store.all()).at(-1)!;
    expect(validateEventShape(last)).toBeUndefined();
    expect(await p.kilo.queries.storefrontAiSettings()).toEqual(settings);
  });

  it('shows a product image; a personal photo wins and removing it brings it back', async () => {
    const p = await setup();
    await p.kilo.saveProductOnline({ productId: 'tom', published: true });
    await generated(p, 'product', record('tom', await hashOf(p, 'tom')));

    let row = (await p.kilo.queries.storefrontProducts())[0]!;
    expect(row.image).toEqual({ imageId: 'ai-1', generated: true });
    expect(row.settings.imageId).toBeUndefined();
    expect(await p.kilo.queries.productPhoto('tom')).toBeUndefined();
    expect((await p.kilo.queries.storefront(NOW)).products[0]).toMatchObject({
      imageId: 'ai-1',
      imageGenerated: true,
    });

    await p.kilo.setProductPhoto({ productId: 'tom', imageId: 'mine' });
    await generated(p, 'product', record('tom', await hashOf(p, 'tom'), 'ai-2'));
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
    await generated(p, 'product', record('tom', await hashOf(p, 'tom')));
    await generated(p, 'offer', record(offer.id, await hashOf(p, offer.id), 'ai-b'));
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
  });

  it('replays to the same projection duplicated and reordered, on a log with older events', async () => {
    const p = await setup();
    await p.kilo.saveProductOnline({ productId: 'tom', published: true });
    await saveSettings(p);
    await generated(p, 'product', record('tom', await hashOf(p, 'tom')));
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
