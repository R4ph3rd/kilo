// Storefront (« Boutique en ligne », M8) read model: the editor lists and the public projection.
import {
  basketImageInput,
  buildStorefront,
  effectiveImage,
  effectiveOfferImage,
  emptyStorefrontSource,
  isGeneratedImageStale,
  personalImageId,
  productImageInput,
  type AiImageSettings,
  type EffectiveImage,
  type GeneratedImage,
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
      kind: p.kind,
      ...(p.defaultOrigin ? { origin: p.defaultOrigin } : {}),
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
  const { generatedImages, generatedOfferImages, aiSettings } = state.storefront;
  if (generatedImages) src.generatedImages = generatedImages;
  if (generatedOfferImages) src.generatedOfferImages = generatedOfferImages;
  if (aiSettings) src.aiSettings = aiSettings;
  return src;
}

export interface StorefrontProductRow {
  productId: string;
  name: string;
  category: string;
  saleUnit: 'kg' | 'piece';
  /**
   * Online settings; `published: false` and no other field when never configured. `imageId` is the
   * personal image only, so that saving these settings never turns a generated image personal.
   */
  settings: StorefrontProductSettings;
  /** Image the shop shows (personal, else generated). */
  image?: EffectiveImage;
  /** Latest generation, kept even when a personal image hides it. */
  generated?: GeneratedImage;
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
      const s = state.storefront;
      return [...state.products.values()]
        .map((p) => {
          const image = effectiveImage(s, p.id);
          const generated = s.generatedImages?.[p.id]?.value;
          return {
            productId: p.id,
            name: p.name,
            category: p.category,
            saleUnit: p.saleUnit,
            settings: withImage(
              s.online[p.id]?.value ?? { productId: p.id, published: false },
              personalImageId(s, p.id),
            ),
            ...(image ? { image } : {}),
            ...(generated ? { generated } : {}),
          };
        })
        .sort((a, b) =>
          a.name < b.name ? -1 : a.name > b.name ? 1 : a.productId < b.productId ? -1 : 1,
        );
    },
    /** Personal photo (image id) of a product: never a generated image. */
    productPhoto(productId: string): string | undefined {
      return personalImageId(state.storefront, productId);
    },
    /** Image the shop shows for a basket offer or an offer with its own image. */
    storefrontOfferImage(offerId: string): EffectiveImage | undefined {
      return effectiveOfferImage(state.storefront, offerId);
    },
    /** Image generation settings (null before the first save). The API key is not here. */
    storefrontAiSettings(): AiImageSettings | null {
      return state.storefront.aiSettings?.value ?? null;
    },
    /**
     * Products and baskets whose shown generated image no longer matches the sheet or the basket
     * contents (« À régénérer »). A target with a personal image is never listed. Ids sorted.
     */
    async staleGeneratedImages(): Promise<{ productIds: string[]; offerIds: string[] }> {
      const src = storefrontSourceOf(state);
      const productIds: string[] = [];
      for (const [id, g] of Object.entries(src.generatedImages ?? {})) {
        const input = productImageInput(src, id);
        if (!input || !effectiveImage(src, id)?.generated) continue;
        if (await isGeneratedImageStale(g.value.sourceHash, input)) productIds.push(id);
      }
      const offerIds: string[] = [];
      for (const [id, g] of Object.entries(src.generatedOfferImages ?? {})) {
        const input = basketImageInput(src, id);
        if (!input || !effectiveOfferImage(src, id)?.generated) continue;
        if (await isGeneratedImageStale(g.value.sourceHash, input)) offerIds.push(id);
      }
      return { productIds: productIds.sort(), offerIds: offerIds.sort() };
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
