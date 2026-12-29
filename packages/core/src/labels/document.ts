import type { Micros } from '../money.js';
import { priceLine } from '../pos/line.js';
import { err, ok, type Result } from '../pos/result.js';
import { DEFAULT_PRICE_LAYOUT, type WeighedLayout } from '../receiving/decode.js';
import type { DlcKind, Id, Lot, PriceSnapshot, Product } from '../types/entities.js';
import { encodeEmbeddedEan13 } from './ean13.js';
import type { LabelKind } from './template.js';

/**
 * Plain data for one label. Values come from the frozen price snapshot (invariant 3):
 * builders never read current prices. Money in micros TTC, weight in grams, unchanged (invariant 4).
 */
export interface LabelDocument {
  kind: LabelKind;
  /** The frozen price snapshot every price on this label comes from. */
  priceSnapshotId: Id;
  productId: Id;
  lotId: Id | null;
  name: string;
  origin: string | null;
  allergens: string[];
  ingredients: string | null;
  /** Price TTC per kg or per piece, from the snapshot. */
  unitPriceMicros: Micros;
  unit: 'kg' | 'piece';
  netGrams: number | null;
  /** Price to pay TTC (weighed, repack). */
  priceToPayMicros: Micros | null;
  expiry: { date: string; kind: Exclude<DlcKind, 'none'> } | null;
  lotNumber: string | null;
  ean13: string | null;
  /** Bin QR content, `kilo:bin:<code>` by default. */
  binQr: string | null;
}

export type LabelBuildError =
  | 'snapshot_product_mismatch'
  | 'lot_product_mismatch'
  | 'not_weighed_product'
  | 'invalid_weight'
  | 'invalid_price'
  | 'missing_lot'
  | 'missing_expiry'
  | 'missing_item_code'
  | 'missing_ingredients'
  | 'invalid_bin_code'
  | 'ean_encoding_failed';

const BIN_CODE = /^[A-Za-z0-9_-]{1,64}$/;

export function binQrContent(code: string): string {
  return `kilo:bin:${code}`;
}

function checkSnapshot(s: PriceSnapshot, p: Product): LabelBuildError | null {
  if (s.productId !== p.id) return 'snapshot_product_mismatch';
  if (!Number.isSafeInteger(s.unitPriceMicros) || s.unitPriceMicros < 0) return 'invalid_price';
  return null;
}

/** French, like the allergen names it replaces on the printed label. */
export const ALLERGENS_UNKNOWN_TEXT = 'non renseigné';

function base(
  kind: LabelKind,
  s: PriceSnapshot,
  p: Product,
  lot: Lot | null,
): Omit<LabelDocument, 'netGrams' | 'priceToPayMicros' | 'expiry' | 'ean13' | 'binQr'> {
  return {
    kind,
    priceSnapshotId: s.id,
    productId: p.id,
    lotId: lot?.id ?? null,
    name: p.name,
    origin: lot?.origin ?? p.defaultOrigin ?? s.origin ?? null,
    // Missing data is stated on the label, never left to read as « no allergen ».
    allergens: p.allergensUnknown ? [ALLERGENS_UNKNOWN_TEXT] : [...p.allergens],
    ingredients: null,
    unitPriceMicros: s.unitPriceMicros,
    unit: p.saleUnit,
    lotNumber: lot?.lotNumber ?? null,
  };
}

function expiryOf(lot: Lot): LabelDocument['expiry'] | null {
  if (!lot.expiry || lot.expiryKind === 'none') return null;
  return { date: lot.expiry, kind: lot.expiryKind };
}

export interface ShelfLabelInput {
  snapshot: PriceSnapshot;
  product: Product;
  lot?: Lot | null;
  /** Bin code; produces the QR content `kilo:bin:<code>`. */
  binCode?: string | null;
}

export function buildShelfLabel(i: ShelfLabelInput): Result<LabelDocument, LabelBuildError> {
  const e = checkSnapshot(i.snapshot, i.product);
  if (e) return err(e);
  if (i.lot && i.lot.productId !== i.product.id) return err('lot_product_mismatch');
  if (i.binCode != null && !BIN_CODE.test(i.binCode)) return err('invalid_bin_code');
  const lot = i.lot ?? null;
  return ok({
    ...base('shelf', i.snapshot, i.product, lot),
    netGrams: null,
    priceToPayMicros: null,
    expiry: null,
    ean13: null,
    binQr: i.binCode != null ? binQrContent(i.binCode) : null,
  });
}

export interface WeighedLabelInput {
  snapshot: PriceSnapshot;
  product: Product;
  lot: Lot;
  /** Net weight in grams, as read from the scale. Never rounded or altered. */
  netGrams: number;
  /** In-store label layout (setting pos.weighedLayout). Defaults to the price layout. */
  layout?: WeighedLayout;
}

/**
 * Price to pay = price per kg x grams / 1000, rounded half up to the cent. This is the till's
 * weighed-line rule (priceLine 'label_weight'); it is called here so the two cannot diverge.
 */
export function weighedPriceToPay(
  grams: number,
  pricePerKgMicros: number,
  vatBps: number,
): Result<Micros, 'invalid_weight' | 'invalid_price'> {
  const r = priceLine({
    kind: 'label_weight',
    productId: '',
    grams,
    pricePerKgMicros,
    vatBps,
  });
  if (!r.ok) return err(r.error === 'invalid_quantity' ? 'invalid_weight' : 'invalid_price');
  return ok(r.value.totalMicros);
}

function weightedBase(
  kind: 'weighed' | 'repack',
  i: { snapshot: PriceSnapshot; product: Product; lot: Lot; netGrams: number },
): Result<
  { b: ReturnType<typeof base>; price: Micros; expiry: NonNullable<LabelDocument['expiry']> },
  LabelBuildError
> {
  const e = checkSnapshot(i.snapshot, i.product);
  if (e) return err(e);
  if (!i.lot) return err('missing_lot');
  if (i.lot.productId !== i.product.id) return err('lot_product_mismatch');
  if (i.product.saleUnit !== 'kg') return err('not_weighed_product');
  const price = weighedPriceToPay(i.netGrams, i.snapshot.unitPriceMicros, i.product.vatBps);
  if (!price.ok) return err(price.error);
  const expiry = expiryOf(i.lot);
  if (!expiry) return err('missing_expiry');
  return ok({ b: base(kind, i.snapshot, i.product, i.lot), price: price.value, expiry });
}

export function buildWeighedLabel(i: WeighedLabelInput): Result<LabelDocument, LabelBuildError> {
  const w = weightedBase('weighed', i);
  if (!w.ok) return err(w.error);
  if (!i.product.itemCode) return err('missing_item_code');
  const layout = i.layout ?? DEFAULT_PRICE_LAYOUT;
  const embedsWeight = layout.pattern.includes('W');
  const ean = encodeEmbeddedEan13({
    itemCode: i.product.itemCode,
    value: embedsWeight ? i.netGrams : w.value.price,
    layout,
  });
  if (!ean.ok) return err('ean_encoding_failed');
  return ok({
    ...w.value.b,
    netGrams: i.netGrams,
    priceToPayMicros: w.value.price,
    expiry: w.value.expiry,
    ean13: ean.value,
    binQr: null,
  });
}

export interface RepackLabelInput {
  snapshot: PriceSnapshot;
  product: Product;
  lot: Lot;
  netGrams: number;
  ingredients: string;
}

export function buildRepackLabel(i: RepackLabelInput): Result<LabelDocument, LabelBuildError> {
  if (typeof i.ingredients !== 'string' || i.ingredients.trim() === '')
    return err('missing_ingredients');
  const w = weightedBase('repack', i);
  if (!w.ok) return err(w.error);
  return ok({
    ...w.value.b,
    ingredients: i.ingredients.trim(),
    netGrams: i.netGrams,
    priceToPayMicros: w.value.price,
    expiry: w.value.expiry,
    ean13: null,
    binQr: null,
  });
}
