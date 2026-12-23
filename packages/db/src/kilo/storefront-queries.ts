// Storefront (« Boutique en ligne », M8) read model: the editor lists and the public projection.
import {
  buildStorefront,
  effectiveImageId,
  emptyStorefrontSource,
  type Storefront,
  type StorefrontBanner,
  type StorefrontOffer,
  type StorefrontPickup,
  type StorefrontProductSettings,
  type StorefrontSource,
} from '@kilo/core';
import { priceRuleKey, type KiloState } from './state.js';

/**
 * The `StorefrontSource` of a projection: what `reduceStorefrontSource` would have folded from
 * the same events (the server folds without @kilo/db and must give the same storefront).
 */
export function storefrontSourceOf(state: KiloState): StorefrontSource {
  const src = emptyStorefrontSource();
  for (const p of state.products.values())
    src.products[p.id] = {
      id: p.id,
      name: p.name,
      category: p.category,
      saleUnit: p.saleUnit,
      ...(p.lowStockThreshold !== undefined ? { lowStockThreshold: p.lowStockThreshold } : {}),
    };
  for (const [pid, list] of state.snapshotsByProduct)
    src.prices[pid] = list.map((s) => ({ at: s.at, unitPriceMicros: s.unitPriceMicros }));
  for (const [pid, q] of state.stockByProduct) src.stock[pid] = q;
  for (const [pid, t] of state.lowStockThreshold) src.lowStockSettings[pid] = t;
  const name = state.settings.get('store.name');
  const address = state.settings.get('store.address');
  src.settings.storeName = typeof name === 'string' ? name : null;
  src.settings.storeAddress = typeof address === 'string' ? address : null;
  const rule = state.priceRules.get(priceRuleKey('store', null));
  if (rule?.stepMicros != null)
    src.step = { value: rule.stepMicros, at: rule.at, eventId: rule.eventId };
  src.online = state.storefront.online;
  src.photos = state.storefront.photos;
  src.settingsImages = state.storefront.settingsImages;
  src.banners = state.storefront.banners;
  src.offers = state.storefront.offers;
  src.pickup = state.storefront.pickup;
  return src;
}

export interface StorefrontProductRow {
  productId: string;
  name: string;
  category: string;
  saleUnit: 'kg' | 'piece';
  /** Online settings; `published: false` and no other field when never configured. */
  settings: StorefrontProductSettings;
}

function withImage(
  settings: StorefrontProductSettings,
  imageId: string | undefined,
): StorefrontProductSettings {
  const rest = { ...settings };
  delete rest.imageId;
  delete rest.imageRemoved;
  return imageId ? { ...rest, imageId } : rest;
}

export function createStorefrontQueries(state: KiloState, ctx: { now: () => string }) {
  return {
    /** Every product with its online settings (never configured: unpublished). Sorted by name. */
    storefrontProducts(): StorefrontProductRow[] {
      return [...state.products.values()]
        .map((p) => ({
          productId: p.id,
          name: p.name,
          category: p.category,
          saleUnit: p.saleUnit,
          settings: withImage(
            state.storefront.online[p.id]?.value ?? { productId: p.id, published: false },
            effectiveImageId(state.storefront, p.id),
          ),
        }))
        .sort((a, b) =>
          a.name < b.name ? -1 : a.name > b.name ? 1 : a.productId < b.productId ? -1 : 1,
        );
    },
    /** Photo (image id) of a product: the latest of its photo events and its online settings. */
    productPhoto(productId: string): string | undefined {
      return effectiveImageId(state.storefront, productId);
    },
    /** Banners ordered by `order` then id; retired ones only with `includeRemoved`. */
    storefrontBanners(opts: { includeRemoved?: boolean } = {}): StorefrontBanner[] {
      return Object.values(state.storefront.banners)
        .map((b) => b.value)
        .filter((b) => opts.includeRemoved || !b.removed)
        .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
    },
    /** Offers ordered by validity end then id; retired ones only with `includeRemoved`. */
    storefrontOffers(opts: { includeRemoved?: boolean } = {}): StorefrontOffer[] {
      return Object.values(state.storefront.offers)
        .map((o) => o.value)
        .filter((o) => opts.includeRemoved || !o.removed)
        .sort((a, b) =>
          a.validTo < b.validTo ? -1 : a.validTo > b.validTo ? 1 : a.id < b.id ? -1 : 1,
        );
    },
    /** Pickup info as saved (null before the first save). */
    storefrontPickup(): StorefrontPickup | null {
      return state.storefront.pickup?.value ?? null;
    },
    /** The public storefront at `at` (default: now). */
    storefront(at: string = ctx.now()): Storefront {
      return buildStorefront(storefrontSourceOf(state), at);
    },
  };
}
