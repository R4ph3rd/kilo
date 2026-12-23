import { describe, expect, it } from 'vitest';
import { DEMO_STOREFRONT } from './demo';
import { demoPhotoSrc, preloadDemoPhotos } from './demoPhotos';

const PRODUCE = ['Fruits', 'Légumes'];

describe('demo photos', () => {
  it('gives a photo to fresh produce only', () => {
    for (const p of DEMO_STOREFRONT.products)
      expect([p.name, !!p.imageId]).toEqual([p.name, PRODUCE.includes(p.categoryId)]);
  });

  it('resolves every demo image id to a thumb and a full file', async () => {
    await preloadDemoPhotos();
    const all = [
      ...DEMO_STOREFRONT.products,
      ...DEMO_STOREFRONT.offers,
      ...DEMO_STOREFRONT.banners,
    ];
    for (const { imageId } of all) {
      if (!imageId) continue;
      expect(demoPhotoSrc(imageId, 'thumb')).toContain('thumbs');
      expect(demoPhotoSrc(imageId, 'full')).toBeDefined();
    }
  });
});
