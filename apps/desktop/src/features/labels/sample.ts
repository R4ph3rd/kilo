import { micros, type LabelDocument, type LabelKind } from '@kilo/core';
import { t } from '../../i18n';

/** Fixed example values for the template preview (never a real product or price). */
export function sampleDocument(kind: LabelKind): LabelDocument {
  const base = {
    priceSnapshotId: 'sample',
    productId: 'sample',
    lotId: null,
    name: t('labels.sample.name'),
    origin: t('labels.sample.origin'),
    allergens: [t('labels.sample.allergen')],
    ingredients: null,
    unitPriceMicros: micros(6_300_000),
    unit: 'kg' as const,
    netGrams: null,
    priceToPayMicros: null,
    expiry: null,
    lotNumber: null,
    ean13: null,
    binQr: null,
  };
  if (kind === 'shelf') return { ...base, kind, binQr: 'kilo:bin:BAC-1' };
  const weighed = {
    ...base,
    netGrams: 742,
    priceToPayMicros: micros(4_670_000),
    expiry: { date: '2027-08-18', kind: 'DLC' as const },
    lotNumber: 'L2027-08',
  };
  if (kind === 'weighed') return { ...weighed, kind, ean13: '2123450046709' };
  return { ...weighed, kind, ingredients: t('labels.sample.ingredients') };
}
