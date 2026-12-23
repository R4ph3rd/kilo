import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { KiloEvent } from '../events/types.js';
import { buildStorefront, storefrontSourceFrom } from './index.js';
import { effectiveImageId } from './source.js';

// Precedence (K-PLT-129): the latest write wins between the storefront settings image and the
// photo event, ordered by (event time, event id); a photo never publishes a product.
const ev = (id: string, at: string, type: string, payload: unknown): KiloEvent =>
  ({ id, at, type, payload }) as unknown as KiloEvent;
const settings = (
  id: string,
  at: string,
  imageId?: string,
  productId = 'p1',
  published = false,
  imageRemoved = false,
) =>
  ev(id, at, 'storefront.product_set', {
    settings: {
      productId,
      published,
      ...(imageId ? { imageId } : {}),
      ...(imageRemoved ? { imageRemoved: true } : {}),
    },
  });
const removal = (id: string, at: string, productId = 'p1') =>
  settings(id, at, undefined, productId, false, true);
const photo = (id: string, at: string, imageId: string, productId = 'p1') =>
  ev(id, at, 'product.photo_set', { productId, imageId });
const T1 = '2026-03-01T08:00:00.000Z';
const T2 = '2026-03-02T08:00:00.000Z';
const T3 = '2026-03-03T08:00:00.000Z';

describe('effectiveImageId', () => {
  it('is undefined without any image', () => {
    expect(effectiveImageId(storefrontSourceFrom([]), 'p1')).toBeUndefined();
    expect(effectiveImageId(storefrontSourceFrom([settings('a', T1)]), 'p1')).toBeUndefined();
  });

  it('uses the storefront image alone', () => {
    expect(effectiveImageId(storefrontSourceFrom([settings('a', T1, 'img-s')]), 'p1')).toBe(
      'img-s',
    );
  });

  it('uses a photo alone and does not make the product online', () => {
    const src = storefrontSourceFrom([photo('a', T1, 'img-p')]);
    expect(effectiveImageId(src, 'p1')).toBe('img-p');
    expect(src.online['p1']).toBeUndefined();
  });

  it('keeps the online flag of an unpublished product when a photo is set', () => {
    const src = storefrontSourceFrom([
      settings('a', T1, undefined, 'p1', false),
      photo('b', T2, 'x'),
    ]);
    expect(src.online['p1']?.value.published).toBe(false);
  });

  it('with both, the latest write wins (matches the brief: latest event wins)', () => {
    const photoLater = storefrontSourceFrom([settings('a', T1, 'img-s'), photo('b', T2, 'img-p')]);
    expect(effectiveImageId(photoLater, 'p1')).toBe('img-p');
    const settingsLater = storefrontSourceFrom([
      photo('a', T1, 'img-p'),
      settings('b', T2, 'img-s'),
    ]);
    expect(effectiveImageId(settingsLater, 'p1')).toBe('img-s');
  });

  it('breaks a same-instant tie by event id, whatever the arrival order', () => {
    const a = [settings('a', T1, 'img-s'), photo('b', T1, 'img-p')];
    expect(effectiveImageId(storefrontSourceFrom(a), 'p1')).toBe('img-p');
    expect(effectiveImageId(storefrontSourceFrom([...a].reverse()), 'p1')).toBe('img-p');
    const b = [photo('a', T1, 'img-p'), settings('b', T1, 'img-s')];
    expect(effectiveImageId(storefrontSourceFrom(b), 'p1')).toBe('img-s');
  });

  it('a later photo replaces an earlier one, in any order', () => {
    const evs = [photo('a', T1, 'old'), photo('b', T2, 'new')];
    expect(effectiveImageId(storefrontSourceFrom(evs), 'p1')).toBe('new');
    expect(effectiveImageId(storefrontSourceFrom([...evs].reverse()), 'p1')).toBe('new');
  });

  it('an explicit removal after a photo removes it (U6)', () => {
    const evs = [photo('a', T1, 'img-p'), removal('b', T2)];
    expect(effectiveImageId(storefrontSourceFrom(evs), 'p1')).toBeUndefined();
    expect(effectiveImageId(storefrontSourceFrom([...evs].reverse()), 'p1')).toBeUndefined();
    const withImg = [settings('a', T1, 'img-s'), photo('b', T2, 'img-p'), removal('c', T3)];
    expect(effectiveImageId(storefrontSourceFrom(withImg), 'p1')).toBeUndefined();
  });

  it('a settings write without image and without marker leaves the image alone (K-PLT-134)', () => {
    const evs = [settings('a', T1), photo('b', T2, 'img-p'), settings('c', T3)];
    expect(effectiveImageId(storefrontSourceFrom(evs), 'p1')).toBe('img-p');
    expect(effectiveImageId(storefrontSourceFrom([...evs].reverse()), 'p1')).toBe('img-p');
    const kept = [settings('a', T1, 'img-s'), settings('b', T2)];
    expect(effectiveImageId(storefrontSourceFrom(kept), 'p1')).toBe('img-s');
    const afterRemoval = [...evs, removal('d', '2026-03-04T08:00:00.000Z')];
    expect(effectiveImageId(storefrontSourceFrom(afterRemoval), 'p1')).toBeUndefined();
  });

  it('a later photo replaces the image after a removal; an older removal does not hide a newer photo', () => {
    const evs = [settings('a', T1), photo('b', T2, 'img-p')];
    expect(effectiveImageId(storefrontSourceFrom(evs), 'p1')).toBe('img-p');
    const again = [...evs, settings('c', T3), photo('d', '2026-03-04T08:00:00.000Z', 'img-q')];
    expect(effectiveImageId(storefrontSourceFrom(again), 'p1')).toBe('img-q');
  });

  it('ignores the photo of another product', () => {
    const src = storefrontSourceFrom([settings('a', T1, 'img-s'), photo('b', T2, 'other', 'p2')]);
    expect(effectiveImageId(src, 'p1')).toBe('img-s');
    expect(effectiveImageId(storefrontSourceFrom([photo('b', T2, 'other', 'p2')]), 'p1')).toBe(
      undefined,
    );
  });
});

describe('buildStorefront uses the effective image', () => {
  const vector = JSON.parse(readFileSync(new URL('./vectors.json', import.meta.url), 'utf8')) as {
    now: string;
    events: KiloEvent[];
  };
  const imageOf = (extra: KiloEvent[], id: string) =>
    buildStorefront(storefrontSourceFrom([...vector.events, ...extra]), vector.now).products.find(
      (p) => p.id === id,
    )?.imageId;

  it('shows a photo on a published product without storefront image', () => {
    expect(imageOf([], 'qui')).toBeUndefined();
    expect(imageOf([photo('z1', T3, 'img-photo', 'qui')], 'qui')).toBe('img-photo');
  });

  it('a later photo overrides the settings image, an earlier one does not', () => {
    expect(imageOf([photo('z1', '2026-03-05T00:00:00.000Z', 'img-new', 'tom')], 'tom')).toBe(
      'img-new',
    );
    expect(imageOf([photo('z1', '2026-02-01T00:00:00.000Z', 'img-old', 'tom')], 'tom')).toBe(
      'img-tom',
    );
  });

  it('a later removal removes the photo from the built storefront, a plain save does not', () => {
    const photoEv = photo('z1', '2026-03-05T00:00:00.000Z', 'img-new', 'tom');
    const plain = settings('z2', '2026-03-06T00:00:00.000Z', undefined, 'tom', true);
    expect(imageOf([photoEv, plain], 'tom')).toBe('img-new');
    const rm = settings('z2', '2026-03-06T00:00:00.000Z', undefined, 'tom', true, true);
    expect(imageOf([photoEv, rm], 'tom')).toBeUndefined();
  });

  it('a photo does not publish an unpublished product', () => {
    const built = buildStorefront(
      storefrontSourceFrom([...vector.events, photo('z1', T3, 'img-x', 'sec')]),
      vector.now,
    );
    const base = buildStorefront(storefrontSourceFrom(vector.events), vector.now);
    expect(built.products.map((p) => p.id)).toEqual(base.products.map((p) => p.id));
  });
});
