import { describe, expect, it } from 'vitest';
import type { KiloEvent } from '../events/types.js';
import { validateEventPayload } from '../events/payload.js';
import {
  buildImagePrompt,
  buildStorefront,
  basketImageInput,
  canonicalImageInput,
  effectiveImage,
  effectiveImageId,
  effectiveOfferImage,
  imagePromptHash,
  imageSourceHash,
  isGeneratedImageStale,
  personalImageId,
  productImageInput,
  storefrontSourceFrom,
  type BasketImageInput,
  type ProductImageInput,
} from './index.js';

const ev = (id: string, at: string, type: string, payload: unknown): KiloEvent =>
  ({ id, at, type, payload }) as unknown as KiloEvent;
const T1 = '2026-03-01T08:00:00.000Z';
const T2 = '2026-03-02T08:00:00.000Z';
const T3 = '2026-03-03T08:00:00.000Z';
const HASH = 'a'.repeat(64);
const image = (targetId: string, imageId: string) => ({
  targetId,
  imageId,
  provider: 'fake',
  model: 'fake-1',
  promptHash: HASH,
  sourceHash: HASH,
});
const gen = (id: string, at: string, imageId: string, targetId = 'p1') =>
  ev(id, at, 'product.image_generated', image(targetId, imageId));
const offerGen = (id: string, at: string, imageId: string, targetId = 'o1') =>
  ev(id, at, 'offer.image_generated', image(targetId, imageId));
const photo = (id: string, at: string, imageId: string) =>
  ev(id, at, 'product.photo_set', { productId: 'p1', imageId });
const settings = (id: string, at: string, extra: object) =>
  ev(id, at, 'storefront.product_set', {
    settings: { productId: 'p1', published: true, ...extra },
  });

/** Every order of a small event list. */
function permutations<T>(list: T[]): T[][] {
  if (list.length < 2) return [list];
  return list.flatMap((x, i) =>
    permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]),
  );
}
const shown = (events: KiloEvent[]) => {
  const results = permutations(events).map((p) => effectiveImage(storefrontSourceFrom(p), 'p1'));
  for (const r of results) expect(r).toEqual(results[0]);
  return results[0];
};

describe('effectiveImage precedence', () => {
  it('shows a generated image without a personal one', () => {
    expect(shown([])).toBeUndefined();
    expect(shown([gen('a', T1, 'ai')])).toEqual({ imageId: 'ai', generated: true });
  });

  it('a personal image beats a generated one, whatever the dates', () => {
    for (const personal of [
      photo,
      (i: string, a: string, m: string) => settings(i, a, { imageId: m }),
    ]) {
      expect(shown([personal('a', T1, 'mine'), gen('b', T3, 'ai')])).toEqual({
        imageId: 'mine',
        generated: false,
      });
      expect(shown([gen('a', T1, 'ai'), personal('b', T3, 'mine')])).toEqual({
        imageId: 'mine',
        generated: false,
      });
    }
  });

  it('shows the generated image again after the removal marker, even an older one', () => {
    const removal = settings('c', T3, { imageRemoved: true });
    expect(shown([gen('a', T1, 'ai'), photo('b', T2, 'mine'), removal])).toEqual({
      imageId: 'ai',
      generated: true,
    });
    const src = storefrontSourceFrom([photo('b', T2, 'mine'), removal]);
    expect(effectiveImageId(src, 'p1')).toBeUndefined();
  });

  it('keeps the latest generated image, ties broken by event id', () => {
    expect(shown([gen('a', T1, 'old'), gen('b', T2, 'new')])?.imageId).toBe('new');
    expect(shown([gen('b', T1, 'second'), gen('a', T1, 'first')])?.imageId).toBe('second');
  });

  it('is idempotent on duplicated events', () => {
    const a = gen('a', T1, 'ai');
    const once = storefrontSourceFrom([a]);
    expect(storefrontSourceFrom([a, a, a])).toEqual(once);
    expect(personalImageId(once, 'p1')).toBeUndefined();
  });
});

const created = (id: string, kind: string, saleUnit: string, name: string, origin: string | null) =>
  ev(`c-${id}`, T1, 'product.created', {
    product: { id, name, category: 'Fruits', kind, saleUnit, defaultOrigin: origin },
  });
const basket = (extra: object = {}, at = T1, id = 'ob') =>
  ev(id, at, 'storefront.offer_set', {
    offer: {
      id: 'o1',
      kind: 'basket',
      title: 'Panier',
      description: '',
      validFrom: T1,
      validTo: '2026-12-01T00:00:00.000Z',
      items: [
        { productId: 'p1', quantity: 1250 },
        { productId: 'p2', quantity: 2000 },
      ],
      priceTtcMicros: 9_000_000,
      ...extra,
    },
  });
const catalogue = [
  created('p1', 'produce', 'kg', 'Tomates', 'France'),
  created('p2', 'packaged', 'piece', 'Lentilles', null),
  ev('pp', T1, 'price.proposed', { proposalId: 'x', productId: 'p1', unitPriceMicros: 4_000_000 }),
  ev('pv', T1, 'price.validated', { proposalId: 'x', productId: 'p1', validFrom: T1 }),
  ev('qp', T1, 'price.proposed', { proposalId: 'y', productId: 'p2', unitPriceMicros: 2_000_000 }),
  ev('qv', T1, 'price.validated', { proposalId: 'y', productId: 'p2', validFrom: T1 }),
  settings('s', T1, {}),
  ev('s2', T1, 'storefront.product_set', { settings: { productId: 'p2', published: true } }),
  basket(),
];

describe('generated images in the public storefront', () => {
  it('flags generated images only', () => {
    const plain = buildStorefront(storefrontSourceFrom(catalogue), T2);
    expect(JSON.stringify(plain)).not.toContain('imageGenerated');
    const sf = buildStorefront(
      storefrontSourceFrom([...catalogue, gen('g', T2, 'ai'), offerGen('h', T2, 'aib')]),
      T2,
    );
    expect(sf.products.find((p) => p.id === 'p1')).toMatchObject({
      imageId: 'ai',
      imageGenerated: true,
    });
    expect(sf.products.find((p) => p.id === 'p2')).not.toHaveProperty('imageId');
    expect(sf.offers[0]).toMatchObject({ imageId: 'aib', imageGenerated: true });
  });

  it('keeps the manager image of an offer over a generated one', () => {
    const src = storefrontSourceFrom([
      ...catalogue,
      basket({ imageId: 'mine' }, T2, 'ob2'),
      offerGen('h', T3, 'aib'),
    ]);
    expect(effectiveOfferImage(src, 'o1')).toEqual({ imageId: 'mine', generated: false });
    expect(buildStorefront(src, T3).offers[0]).not.toHaveProperty('imageGenerated');
  });

  it('derives the prompt inputs and detects stale images', async () => {
    const src = storefrontSourceFrom(catalogue);
    const product = productImageInput(src, 'p1')!;
    const offer = basketImageInput(src, 'o1')!;
    expect(product).toEqual({
      type: 'product',
      name: 'Tomates',
      kind: 'produce',
      category: 'Fruits',
      origin: 'France',
    });
    const hp = await imageSourceHash(product);
    const ho = await imageSourceHash(offer);
    const renamed = storefrontSourceFrom([
      ...catalogue,
      basket({ title: 'Autre', priceTtcMicros: 1 }, T2, 'ob2'),
    ]);
    expect(await isGeneratedImageStale(ho, basketImageInput(renamed, 'o1')!)).toBe(false);
    const changed = storefrontSourceFrom([
      ...catalogue,
      ev('u', T2, 'product.updated', { productId: 'p1', changes: { defaultOrigin: null } }),
    ]);
    expect(await isGeneratedImageStale(hp, productImageInput(changed, 'p1')!)).toBe(true);
    expect(await isGeneratedImageStale(ho, basketImageInput(changed, 'o1')!)).toBe(true);
    const less = storefrontSourceFrom([
      ...catalogue,
      basket({ items: [{ productId: 'p1', quantity: 1250 }] }, T2, 'ob2'),
    ]);
    expect(await isGeneratedImageStale(ho, basketImageInput(less, 'o1')!)).toBe(true);
    expect(productImageInput(src, 'nope')).toBeUndefined();
    expect(basketImageInput(src, 'nope')).toBeUndefined();
  });
});

const product: ProductImageInput = {
  type: 'product',
  name: 'Lentilles vertes',
  kind: 'bulk',
  category: 'Légumineuses',
  origin: 'France',
  labelWords: ['bio'],
};
const panier: BasketImageInput = {
  type: 'basket',
  lines: [
    { name: 'Tomates', kind: 'produce', quantity: 1250, unit: 'kg', variety: 'cœur de bœuf' },
    { name: 'Riz', kind: 'bulk', quantity: 500, unit: 'kg' },
    { name: 'Confiture', kind: 'packaged', quantity: 1000, unit: 'piece' },
    { name: 'Oeufs', kind: 'packaged', quantity: 6000, unit: 'piece' },
  ],
};

describe('buildImagePrompt', () => {
  it('builds the product prompt', () => {
    expect(buildImagePrompt(product)).toMatchInlineSnapshot(`
      "Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
      Product: "Lentilles vertes".
      Details (never written in the image): category: Légumineuses; origin: France; characteristics: bio.
      Presentation: loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.
      Show only this product.
      Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
      Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands."
    `);
  });

  it('builds the basket prompt', () => {
    expect(buildImagePrompt(panier)).toMatchInlineSnapshot(`
      "Photorealistic photograph of one grocery basket for the online shop of a French bulk grocer and greengrocer. The product names are in French.
      Contents, all visible and recognisable, and nothing else (details are never written in the image):
      - 500 g of "Riz": loose in an open kraft paper bag.
      - 1 piece of "Confiture": in plain unlabelled packaging.
      - 6 pieces of "Oeufs": in plain unlabelled packaging.
      - 1.25 kg of "Tomates", variety "cœur de bœuf": fresh whole produce.
      Presentation: everything arranged together in one light wooden crate.
      Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
      Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands."
    `);
  });

  it('is deterministic whatever the order of lines, words, spaces and unicode form', async () => {
    const reversed = { ...panier, lines: [...panier.lines].reverse() };
    expect(buildImagePrompt(reversed)).toBe(buildImagePrompt(panier));
    expect(await imageSourceHash(reversed)).toBe(await imageSourceHash(panier));
    const messy = {
      ...product,
      name: '  Lentilles\n\t"vertes" ',
      category: 'Le\u0301gumineuses',
      variety: '   ',
      labelWords: ['bio', 'bio', ''],
    };
    expect(buildImagePrompt(messy)).toBe(buildImagePrompt(product));
    expect(await imageSourceHash(messy)).toBe(await imageSourceHash(product));
  });

  it('has stable hashes', async () => {
    expect(await imageSourceHash(product)).toMatchInlineSnapshot(
      `"085c28ab5497414973e406131a6b71bbb93cee712905007478f2abdb2b750a02"`,
    );
    expect(await imageSourceHash(panier)).toMatchInlineSnapshot(
      `"d9edd6f2e7957c1564e7d26b012c36ce00f605cedf5163858c7cdcfc512f5425"`,
    );
    expect(await imagePromptHash(buildImagePrompt(product))).toMatchInlineSnapshot(
      `"3cf761e9913ecb41dfa1a2dd73b5fb3afb7fc623a7a7d9e2d45efde20849456c"`,
    );
  });

  it('asks for every product kind without text, logo, people or brand', () => {
    for (const kind of ['bulk', 'produce', 'packaged'] as const) {
      const p = buildImagePrompt({ type: 'product', name: 'X', kind });
      expect(p).toContain('Photorealistic');
      expect(p).toContain('wooden');
      expect(p).toContain('no text');
      expect(p).toContain('no logo');
      expect(p).toContain('no brand, no people');
    }
  });

  it('cuts long fields and refuses unusable inputs', () => {
    const long = canonicalImageInput({ type: 'product', name: 'é'.repeat(200), kind: 'bulk' });
    expect((long as ProductImageInput).name).toHaveLength(80);
    for (const bad of [
      { type: 'product', name: ' ', kind: 'bulk' },
      { type: 'product', name: 'x', kind: 'other' },
      { type: 'basket', lines: [] },
      { type: 'basket', lines: [{ name: 'x', kind: 'bulk', quantity: 1.5, unit: 'kg' }] },
      { type: 'other' },
    ]) {
      expect(() => buildImagePrompt(bad as never)).toThrow(TypeError);
    }
  });
});

describe('payload guards never let a key into the log', () => {
  const good = { enabled: true, provider: 'gemini', model: 'gemini-x.y-image', dailyCap: 50 };

  it('accepts the three events', () => {
    expect(validateEventPayload('storefront.ai_settings_set', good)).toBeUndefined();
    expect(validateEventPayload('product.image_generated', image('p', 'i'))).toBeUndefined();
    expect(validateEventPayload('offer.image_generated', image('o', 'i'))).toBeUndefined();
  });

  it('refuses extra fields, key-like names and bad values', () => {
    const settingsBad = [
      { ...good, apiKey: 'secret' },
      { ...good, key: 'secret' },
      { ...good, model: 'AIzaSyA-fake' },
      { ...good, provider: 'sk-fake' },
      { ...good, dailyCap: 1.5 },
      { ...good, dailyCap: 1001 },
      { ...good, enabled: 'yes' },
    ];
    for (const p of settingsBad)
      expect(validateEventPayload('storefront.ai_settings_set', p)).toBeDefined();
    for (const p of [
      { ...image('p', 'i'), apiKey: 'secret' },
      { ...image('p', 'i'), sourceHash: 'x' },
      { ...image('p', 'i'), imageId: '' },
    ])
      expect(validateEventPayload('product.image_generated', p)).toBeDefined();
  });

  it('the reducer copies only the known fields', () => {
    const src = storefrontSourceFrom([
      ev('a', T1, 'storefront.ai_settings_set', { ...good, apiKey: 'secret' }),
      ev('b', T1, 'product.image_generated', { ...image('p1', 'i'), apiKey: 'secret' }),
    ]);
    expect(src.aiSettings?.value).toEqual(good);
    expect(JSON.stringify(src)).not.toContain('secret');
  });
});
