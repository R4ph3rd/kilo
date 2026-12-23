import type { StorefrontBasketView, StorefrontOfferView, StorefrontProduct } from '@kilo/core';
import { t } from '../i18n';
import { frDate } from '../lib/format';
import { percentOff, weightLabel } from '../lib/money';

export function validity(offer: StorefrontOfferView): string {
  return t('offer.validUntil', { date: frDate(offer.validTo) });
}

/** « 1 kg de Carottes », « 2 × Courge ». Quantities are grams (kg) or milli-units (pieces). */
export function basketItemLabels(basket: StorefrontBasketView): string[] {
  return basket.items.map((i) =>
    i.unit === 'kg'
      ? t('offer.item.kg', { weight: weightLabel(i.quantity), name: i.name })
      : t('offer.item.piece', { count: String(i.quantity / 1000).replace('.', ','), name: i.name }),
  );
}

export function percentBadge(bps: number): string {
  return t('offer.percentBadge', { percent: percentOff(bps) });
}

export function productNames(ids: string[], products: StorefrontProduct[]): string[] {
  const byId = new Map(products.map((p) => [p.id, p.name]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
