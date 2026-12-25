// Folds events into the minimal `StorefrontSource`. Pure and order tolerant: last-write-wins
// records are ordered by (event time, event id), prices by validity start, stock by sum.
import { LOW_STOCK_PREFIX } from '../pos/settings.js';
import { STORE_SETTING_KEYS } from '../pos/store-setup.js';
import type { KiloEvent } from '../events/types.js';
import type { EffectiveImage, GeneratedImage, Stamped, StorefrontSource } from './types.js';

export function emptyStorefrontSource(): StorefrontSource {
  return {
    products: {},
    prices: {},
    proposals: {},
    validations: {},
    stock: {},
    lowStockSettings: {},
    settings: { storeName: null, storeAddress: null },
    step: null,
    online: {},
    photos: {},
    settingsImages: {},
    banners: {},
    offers: {},
    pickup: null,
  };
}

function newer(cur: { at: string; eventId: string } | null | undefined, e: KiloEvent): boolean {
  return !cur || cur.at < e.at || (cur.at === e.at && cur.eventId < e.id);
}
const stamp = <T>(value: T, e: KiloEvent): Stamped<T> => ({ value, at: e.at, eventId: e.id });

/**
 * The personal image of a product: the manager's storefront image or the phone photo. The latest
 * write wins between the settings events and the photo events, ordered by (event time, event id).
 * A settings write counts only when it sets `imageId` or carries the explicit `imageRemoved`
 * marker; a settings write with neither leaves the image as it was (decision U6, K-PLT-134).
 * Generated images are never personal.
 */
export function personalImageId(s: StorefrontSource, productId: string): string | undefined {
  const online = s.online[productId];
  const write: Stamped<string | null> | undefined =
    s.settingsImages?.[productId] ??
    (online?.value.imageId ? stamp0(online.value.imageId, online) : undefined);
  const photo = s.photos?.[productId];
  if (!photo) return write?.value ?? undefined;
  if (!write) return photo.value;
  return write.at > photo.at || (write.at === photo.at && write.eventId > photo.eventId)
    ? (write.value ?? undefined)
    : photo.value;
}
const stamp0 = <T>(value: T, o: { at: string; eventId: string }): Stamped<T> => ({
  value,
  at: o.at,
  eventId: o.eventId,
});

const pick = (
  personal: string | undefined,
  generated: Stamped<GeneratedImage> | undefined,
): EffectiveImage | undefined => {
  if (personal) return { imageId: personal, generated: false };
  return generated ? { imageId: generated.value.imageId, generated: true } : undefined;
};

/**
 * Image shown for a product (decision 4 of storefront-ai): a personal image always beats a
 * generated one, whatever the dates. The generated image shows only without a personal image,
 * including after an explicit removal.
 */
export function effectiveImage(s: StorefrontSource, productId: string): EffectiveImage | undefined {
  return pick(personalImageId(s, productId), s.generatedImages?.[productId]);
}

/** Id of `effectiveImage`, for callers that do not care where the image comes from. */
export function effectiveImageId(s: StorefrontSource, productId: string): string | undefined {
  return effectiveImage(s, productId)?.imageId;
}

/**
 * Image shown for an offer: the manager's `offer.imageId`, else the generated basket image.
 * Generated images apply to baskets only.
 */
export function effectiveOfferImage(
  s: StorefrontSource,
  offerId: string,
): EffectiveImage | undefined {
  const offer = s.offers[offerId]?.value;
  if (!offer) return undefined;
  return pick(
    offer.imageId,
    offer.kind === 'basket' ? s.generatedOfferImages?.[offerId] : undefined,
  );
}

/** Copies the named fields only: nothing else from a payload reaches the projection. */
const generatedImageOf = (p: GeneratedImage): GeneratedImage => ({
  targetId: p.targetId,
  imageId: p.imageId,
  provider: p.provider,
  model: p.model,
  promptHash: p.promptHash,
  sourceHash: p.sourceHash,
});

function resolve(src: StorefrontSource, proposalId: string): void {
  const p = src.proposals[proposalId];
  const v = src.validations[proposalId];
  if (!p || !v) return;
  const list = (src.prices[p.productId] ??= []);
  if (list.some((x) => x.at === v.validFrom && x.unitPriceMicros === p.unitPriceMicros)) return;
  list.push({ at: v.validFrom, unitPriceMicros: p.unitPriceMicros });
  list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/**
 * Applies one event to the source (mutates and returns it). Events that do not concern the
 * storefront are ignored. The caller de-duplicates events by id (stock movements are summed).
 */
export function reduceStorefrontSource(
  source: StorefrontSource,
  event: KiloEvent,
): StorefrontSource {
  const s = source;
  switch (event.type) {
    case 'product.created': {
      const p = event.payload.product;
      s.products[p.id] = {
        id: p.id,
        name: p.name,
        category: p.category,
        saleUnit: p.saleUnit,
        kind: p.kind,
        ...(p.defaultOrigin ? { origin: p.defaultOrigin } : {}),
        ...(p.lowStockThreshold !== undefined ? { lowStockThreshold: p.lowStockThreshold } : {}),
      };
      break;
    }
    case 'product.updated': {
      const cur = s.products[event.payload.productId];
      if (!cur) break;
      const c = event.payload.changes;
      const next = { ...cur };
      if (c.name !== undefined) next.name = c.name;
      if (c.category !== undefined) next.category = c.category;
      if (c.saleUnit !== undefined) next.saleUnit = c.saleUnit;
      if (c.kind !== undefined) next.kind = c.kind;
      if (c.defaultOrigin !== undefined) {
        if (c.defaultOrigin) next.origin = c.defaultOrigin;
        else delete next.origin;
      }
      if (c.lowStockThreshold === null) delete next.lowStockThreshold;
      else if (c.lowStockThreshold !== undefined) next.lowStockThreshold = c.lowStockThreshold;
      s.products[cur.id] = next;
      break;
    }
    case 'stock.moved': {
      const { productId, quantity } = event.payload;
      s.stock[productId] = (s.stock[productId] ?? 0) + quantity;
      break;
    }
    case 'price.proposed': {
      const p = event.payload;
      s.proposals[p.proposalId] = { productId: p.productId, unitPriceMicros: p.unitPriceMicros };
      resolve(s, p.proposalId);
      break;
    }
    case 'price.validated': {
      const p = event.payload;
      s.validations[p.proposalId] = { productId: p.productId, validFrom: p.validFrom };
      resolve(s, p.proposalId);
      break;
    }
    case 'price_rule.set': {
      const p = event.payload;
      if (p.level === 'store' && p.stepMicros != null && newer(s.step, event))
        s.step = stamp(p.stepMicros as number, event);
      break;
    }
    case 'settings.changed': {
      const { key, value } = event.payload;
      if (key === STORE_SETTING_KEYS.name)
        s.settings.storeName = typeof value === 'string' ? value : null;
      else if (key === STORE_SETTING_KEYS.address)
        s.settings.storeAddress = typeof value === 'string' ? value : null;
      else if (key.startsWith(LOW_STOCK_PREFIX) && typeof value === 'number')
        s.lowStockSettings[key.slice(LOW_STOCK_PREFIX.length)] = value;
      break;
    }
    case 'storefront.product_set': {
      const p = event.payload.settings;
      if (newer(s.online[p.productId], event)) s.online[p.productId] = stamp(p, event);
      const touched = p.imageId ? p.imageId : p.imageRemoved === true ? null : undefined;
      if (touched !== undefined) {
        if (!s.settingsImages) s.settingsImages = {};
        if (newer(s.settingsImages[p.productId], event))
          s.settingsImages[p.productId] = stamp(touched, event);
      }
      break;
    }
    case 'product.photo_set': {
      const p = event.payload;
      if (!s.photos) s.photos = {};
      if (newer(s.photos[p.productId], event)) s.photos[p.productId] = stamp(p.imageId, event);
      break;
    }
    case 'storefront.banner_set': {
      const b = event.payload.banner;
      if (newer(s.banners[b.id], event)) s.banners[b.id] = stamp(b, event);
      break;
    }
    case 'storefront.offer_set': {
      const o = event.payload.offer;
      if (newer(s.offers[o.id], event)) s.offers[o.id] = stamp(o, event);
      break;
    }
    case 'storefront.pickup_set': {
      if (newer(s.pickup, event)) s.pickup = stamp(event.payload.pickup, event);
      break;
    }
    case 'product.image_generated': {
      const g = generatedImageOf(event.payload);
      const map = (s.generatedImages ??= {});
      if (newer(map[g.targetId], event)) map[g.targetId] = stamp(g, event);
      break;
    }
    case 'offer.image_generated': {
      const g = generatedImageOf(event.payload);
      const map = (s.generatedOfferImages ??= {});
      if (newer(map[g.targetId], event)) map[g.targetId] = stamp(g, event);
      break;
    }
    case 'storefront.ai_settings_set': {
      const p = event.payload;
      const value = {
        enabled: p.enabled,
        provider: p.provider,
        model: p.model,
        dailyCap: p.dailyCap,
      };
      if (newer(s.aiSettings, event)) s.aiSettings = stamp(value, event);
      break;
    }
    default:
      break;
  }
  return s;
}

/** Folds many events (any order) into a fresh source. */
export function storefrontSourceFrom(events: Iterable<KiloEvent>): StorefrontSource {
  const s = emptyStorefrontSource();
  for (const e of events) reduceStorefrontSource(s, e);
  return s;
}
