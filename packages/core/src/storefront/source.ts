import { decodeOrderSettings, ORDER_SETTINGS_KEY } from '../orders/settings.js';
// Folds events into the minimal `StorefrontSource`. Pure and order tolerant: last-write-wins
// records are ordered by (event time, device, chain position), prices by validity start, stock by sum.
import { LOW_STOCK_PREFIX } from '../pos/settings.js';
import { STORE_SETTING_KEYS } from '../pos/store-setup.js';
import { compareEventStamps, type EventStamp } from '../events/order.js';
import type { KiloEvent } from '../events/types.js';
import type { Stamped, StorefrontSource } from './types.js';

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
    banners: {},
    offers: {},
    pickup: null,
  };
}

function newer(cur: EventStamp | null | undefined, e: KiloEvent): boolean {
  return !cur || compareEventStamps(cur, e) < 0;
}
const stamp = <T>(value: T, e: KiloEvent): Stamped<T> => ({
  value,
  at: e.at,
  deviceId: e.deviceId,
  seq: e.seq,
  eventId: e.id,
});

function resolve(src: StorefrontSource, proposalId: string): void {
  const p = src.proposals[proposalId];
  const v = src.validations[proposalId];
  if (!p || !v) return;
  const list = (src.prices[p.productId] ??= []);
  const same = list.find((x) => x.at === v.validFrom && x.unitPriceMicros === p.unitPriceMicros);
  if (same) {
    // two snapshots, same price and start: keep the smallest id whatever the arrival order
    if (v.snapshotId && (!same.snapshotId || v.snapshotId < same.snapshotId))
      same.snapshotId = v.snapshotId;
    return;
  }
  list.push({ at: v.validFrom, unitPriceMicros: p.unitPriceMicros, snapshotId: v.snapshotId });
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
        vatBps: p.vatBps,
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
      if (c.vatBps !== undefined) next.vatBps = c.vatBps;
      if (c.category !== undefined) next.category = c.category;
      if (c.saleUnit !== undefined) next.saleUnit = c.saleUnit;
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
      s.validations[p.proposalId] = {
        productId: p.productId,
        validFrom: p.validFrom,
        snapshotId: p.snapshotId,
      };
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
      else if (key === ORDER_SETTINGS_KEY) {
        if (newer(s.ordering ?? null, event)) s.ordering = stamp(decodeOrderSettings(value), event);
      } else if (key.startsWith(LOW_STOCK_PREFIX) && typeof value === 'number')
        s.lowStockSettings[key.slice(LOW_STOCK_PREFIX.length)] = value;
      break;
    }
    case 'storefront.product_set': {
      const p = event.payload.settings;
      if (newer(s.online[p.productId], event)) s.online[p.productId] = stamp(p, event);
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
