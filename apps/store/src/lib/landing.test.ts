import type { Storefront } from '@kilo/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_STOREFRONT } from './demo';
import { bulkProducts, decodeImages, heroPlateProducts } from './landing';

const BULK_AISLES = ['Vrac sucré', 'Vrac salé', 'Thés et cafés'];

/** A storefront with one kg product per aisle, the aisle being given by its slug. */
const aisles = (...slugs: string[]): Storefront => ({
  ...DEMO_STOREFRONT,
  categories: slugs.map((s) => ({ id: s, name: s, illustration: s })),
  products: slugs.map((s) => ({ ...DEMO_STOREFRONT.products[0]!, id: s, categoryId: s })),
});

describe('bulk products', () => {
  it('counts loose goods of the demo, never fresh produce', () => {
    const bulk = bulkProducts(DEMO_STOREFRONT);
    expect(bulk).toEqual(
      DEMO_STOREFRONT.products.filter((p) => BULK_AISLES.includes(p.categoryId)),
    );
    expect(bulk).toHaveLength(9);
  });

  it('knows the aisles of the trial stores', () => {
    const bulk = ['cereales', 'epices', 'farines', 'fruits-secs', 'legumineuses', 'pates'];
    const fresh = [
      'fruits',
      'legumes',
      'agrumes',
      'champignons',
      'fruits-exotiques',
      'salades-herbes',
      'frais',
    ];
    expect(bulkProducts(aisles(...bulk, ...fresh)).map((p) => p.categoryId)).toEqual(bulk);
  });
});

describe('hero plates', () => {
  it('takes three distinct photos, featured first', () => {
    const plates = heroPlateProducts(DEMO_STOREFRONT);
    expect(plates.map((p) => p.id)).toEqual(['p-pommes', 'p-carottes', 'p-poires']);
  });
});

describe('decodeImages', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const stubImage = (decode: () => Promise<void>) =>
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        decode = decode;
      },
    );

  it('waits for each picture and ignores a broken one', async () => {
    const decode = vi.fn(() => Promise.reject(new Error('broken')));
    stubImage(decode);
    await decodeImages(['a.webp', undefined, 'b.webp']);
    expect(decode).toHaveBeenCalledTimes(2);
  });

  it('gives up on a picture that never arrives', async () => {
    vi.useFakeTimers();
    stubImage(() => new Promise<void>(() => undefined));
    let done = false;
    void decodeImages(['a.webp']).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(2999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });
});
