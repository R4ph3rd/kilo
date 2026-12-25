// Pure storefront projection (D5, D7). No I/O; deterministic for a given (source, now).
import { divRound } from '../money.js';
import { effectiveImage, effectiveOfferImage } from './source.js';
import {
  STOREFRONT_DEFAULT_STEP_MICROS,
  type Availability,
  type EffectiveImage,
  type Storefront,
  type StorefrontBasketView,
  type StorefrontCategory,
  type StorefrontOfferView,
  type StorefrontProduct,
  type StorefrontSource,
} from './types.js';

const BPS = 10_000n;

/** Lower-case ASCII slug of a category name: the design-system illustration key. */
export function categoryIllustration(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'other' : slug;
}

/**
 * Display promo price: the price minus `percentBps`, rounded UP to the store step (the same
 * direction as the shelf price, invariant 5). It is a display price only: the till does not
 * apply offers yet (D7).
 */
export function promoPriceMicros(
  priceMicros: number,
  percentBps: number,
  stepMicros: number,
): number {
  const step = BigInt(stepMicros);
  const exact = BigInt(priceMicros) * (BPS - BigInt(percentBps));
  return Number(divRound(exact, BPS * step, 'up') * step);
}

/** Availability level from the net stock; the quantity itself is never exposed (D5). */
export function availabilityOf(stock: number, lowThreshold: number): Availability {
  if (stock <= 0) return 'out';
  if (lowThreshold > 0 && stock <= lowThreshold) return 'low';
  return 'in_stock';
}

const inWindow = (nowMs: number, from: string, to: string): boolean =>
  Date.parse(from) <= nowMs && nowMs < Date.parse(to);

function priceAt(src: StorefrontSource, productId: string, at: string): number | null {
  const list = src.prices[productId];
  if (!list) return null;
  let best: number | null = null;
  for (const p of list) if (p.at <= at) best = p.unitPriceMicros;
  return best;
}

const imageFields = (image: EffectiveImage | undefined) =>
  image ? { imageId: image.imageId, ...(image.generated ? { imageGenerated: true } : {}) } : {};

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Builds the public storefront at `now` (UTC ISO 8601). Only published products appear. */
export function buildStorefront(source: StorefrontSource, now: string): Storefront {
  const nowMs = Date.parse(now);
  const step = source.step?.value ?? STOREFRONT_DEFAULT_STEP_MICROS;

  // current percent offers, then the best promo per product
  const currentOffers = Object.values(source.offers)
    .map((o) => o.value)
    .filter((o) => !o.removed && inWindow(nowMs, o.validFrom, o.validTo));
  const promoByProduct = new Map<
    string,
    { priceTtcMicros: number; percentBps: number; offerId: string }
  >();

  const products: StorefrontProduct[] = [];
  const unitOf = new Map<string, 'kg' | 'piece'>();
  const priceOf = new Map<string, number>();
  const nameOf = new Map<string, string>();
  for (const online of Object.values(source.online)) {
    const cfg = online.value;
    if (!cfg.published) continue;
    const p = source.products[cfg.productId];
    if (!p) continue;
    const price = priceAt(source, p.id, now);
    if (price === null) continue;
    unitOf.set(p.id, p.saleUnit);
    priceOf.set(p.id, price);
    nameOf.set(p.id, p.name);
    const threshold =
      p.lowStockThreshold !== undefined && p.lowStockThreshold > 0
        ? p.lowStockThreshold
        : (source.lowStockSettings[p.id] ?? 0);
    products.push({
      id: p.id,
      name: p.name,
      description: cfg.description ?? '',
      categoryId: p.category,
      unit: p.saleUnit,
      priceTtcMicros: price,
      availability: availabilityOf(source.stock[p.id] ?? 0, threshold),
      ...imageFields(effectiveImage(source, p.id)),
      featured: cfg.featured === true,
      sortRank: cfg.sortRank ?? null,
    });
  }

  for (const o of currentOffers) {
    if (o.kind !== 'percent') continue;
    for (const pid of o.productIds) {
      const price = priceOf.get(pid);
      if (price === undefined) continue;
      const promo = promoPriceMicros(price, o.percentBps, step);
      if (promo >= price) continue;
      const cur = promoByProduct.get(pid);
      if (
        !cur ||
        promo < cur.priceTtcMicros ||
        (promo === cur.priceTtcMicros && o.id < cur.offerId)
      )
        promoByProduct.set(pid, { priceTtcMicros: promo, percentBps: o.percentBps, offerId: o.id });
    }
  }
  for (const p of products) {
    const promo = promoByProduct.get(p.id);
    if (promo) p.promo = promo;
  }

  products.sort(
    (a, b) =>
      (a.sortRank ?? Number.MAX_SAFE_INTEGER) - (b.sortRank ?? Number.MAX_SAFE_INTEGER) ||
      byText(a.name, b.name) ||
      byText(a.id, b.id),
  );

  const categoryIds = [...new Set(products.map((p) => p.categoryId))].sort(byText);
  const categories: StorefrontCategory[] = categoryIds.map((id) => ({
    id,
    name: id === '' ? 'Autres' : id,
    illustration: categoryIllustration(id),
  }));

  const banners = Object.values(source.banners)
    .map((b) => b.value)
    .filter((b) => !b.removed && b.active && inWindow(nowMs, b.startsAt, b.endsAt))
    .sort((a, b) => a.order - b.order || byText(a.id, b.id))
    .map((b) => ({
      id: b.id,
      title: b.title,
      text: b.text,
      ...(b.imageId ? { imageId: b.imageId } : {}),
      link: b.link,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      order: b.order,
    }));

  const offers: StorefrontOfferView[] = [];
  for (const o of currentOffers.slice().sort((a, b) => byText(a.id, b.id))) {
    const base = {
      id: o.id,
      title: o.title,
      description: o.description,
      ...imageFields(effectiveOfferImage(source, o.id)),
      validFrom: o.validFrom,
      validTo: o.validTo,
    };
    if (o.kind === 'percent') {
      const ids = o.productIds.filter((id) => priceOf.has(id));
      if (ids.length > 0)
        offers.push({ ...base, kind: 'percent', productIds: ids, percentBps: o.percentBps });
    }
  }
  // basket offers: every item must be a published, priced product
  for (const o of Object.values(source.offers)
    .map((x) => x.value)
    .filter((x) => !x.removed && inWindow(nowMs, x.validFrom, x.validTo))
    .sort((a, b) => byText(a.id, b.id))) {
    if (o.kind !== 'basket') continue;
    if (!o.items.every((i) => priceOf.has(i.productId))) continue;
    let regular = 0n;
    for (const i of o.items)
      regular += divRound(
        BigInt(priceOf.get(i.productId)!) * BigInt(i.quantity),
        1000n,
        'halfEven',
      );
    const view: StorefrontBasketView = {
      id: o.id,
      title: o.title,
      description: o.description,
      ...imageFields(effectiveOfferImage(source, o.id)),
      validFrom: o.validFrom,
      validTo: o.validTo,
      kind: 'basket',
      items: o.items.map((i) => ({
        productId: i.productId,
        name: nameOf.get(i.productId)!,
        quantity: i.quantity,
        unit: unitOf.get(i.productId)!,
      })),
      priceTtcMicros: o.priceTtcMicros,
      regularPriceTtcMicros: Number(regular),
    };
    offers.push(view);
  }
  offers.sort((a, b) => byText(a.validTo, b.validTo) || byText(a.id, b.id));

  const pk = source.pickup?.value;
  return {
    store: {
      name: pk?.storeName || source.settings.storeName || '',
      address: pk?.address || source.settings.storeAddress || '',
      phone: pk?.phone ?? '',
      hours: pk?.hours ?? '',
      pickupInfo: pk?.pickupInstructions ?? '',
    },
    categories,
    products,
    banners,
    offers,
    generatedAt: now,
  };
}
