// Demo photos. Single switch point: when the K-ANA-011 photos (analytics/fixtures/product-photos/manifest.json)
// land, replace the imports and the PHOTO_OF table below with the manifest; nothing else changes.
import amandes from '../../../../packages/design-system/src/storefront/photos/amandes.jpg';
import citrons from '../../../../packages/design-system/src/storefront/photos/citrons.jpg';
import lentilles from '../../../../packages/design-system/src/storefront/photos/lentilles.jpg';
import noix from '../../../../packages/design-system/src/storefront/photos/noix.jpg';
import poires from '../../../../packages/design-system/src/storefront/photos/poires.jpg';
import pommes from '../../../../packages/design-system/src/storefront/photos/pommes.jpg';
import tomates from '../../../../packages/design-system/src/storefront/photos/tomates.jpg';

const PREFIX = 'demo:';

/** Photo key by demo product id. Products without an entry show the category illustration. */
const PHOTO_OF: Record<string, string> = {
  'p-pommes': 'pommes',
  'p-poires': 'poires',
  'p-clementines': 'citrons',
  'p-citrons': 'citrons',
  'p-carottes': 'tomates',
  'p-poireaux': 'tomates',
  'p-fraises': 'tomates',
  'p-caramels': 'noix',
  'p-lentilles': 'lentilles',
  'p-riz': 'lentilles',
  'p-flocons': 'lentilles',
  'p-amandes': 'amandes',
  'p-noix': 'noix',
};

const SRC: Record<string, string> = { amandes, citrons, lentilles, noix, poires, pommes, tomates };

/** The image id a demo product carries, or undefined when it has no photo. */
export function demoImageId(productId: string): string | undefined {
  const key = PHOTO_OF[productId];
  return key ? `${PREFIX}${key}` : undefined;
}

/** Resolves a demo image id to its bundled file; any other id is not a demo photo. */
export function demoPhotoSrc(imageId: string | undefined): string | undefined {
  return imageId?.startsWith(PREFIX) ? SRC[imageId.slice(PREFIX.length)] : undefined;
}
