// The ordering view of the storefront projection: adds what a frozen order line needs.
import { buildStorefront } from '../storefront/build.js';
import type { StorefrontSource } from '../storefront/types.js';
import { DEFAULT_ORDER_SETTINGS } from './settings.js';
import type { OrderingProduct, OrderingStorefront } from './types.js';

/** Products without a known VAT rate or price snapshot cannot be ordered and are left out. */
export function buildOrderingStorefront(source: StorefrontSource, now: string): OrderingStorefront {
  const view = buildStorefront(source, now);
  const products: OrderingProduct[] = [];
  for (const p of view.products) {
    const vatBps = source.products[p.id]?.vatBps;
    // same rule as the public price: the latest snapshot valid at `now`
    const snapshot = source.prices[p.id]?.filter((x) => x.at <= now).at(-1);
    if (vatBps === undefined || !snapshot?.snapshotId) continue;
    products.push({ ...p, vatBps, priceSnapshotId: snapshot.snapshotId });
  }
  return { ...view, products, ordering: source.ordering?.value ?? DEFAULT_ORDER_SETTINGS };
}
