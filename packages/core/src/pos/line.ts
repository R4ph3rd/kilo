import { fromBigInt, type Micros } from '../money.js';
import type { Bps } from '../quantity.js';
import { divHalfUp, err, ok, type Result } from './result.js';

/** `label` is the name of the preset the discount came from (frozen on the sale, invariant 3). */
export type DiscountSpec =
  | { type: 'percent'; bps: number; label?: string }
  | { type: 'amount'; amountMicros: number; label?: string }
  | null;

interface LineBase {
  vatBps: number;
  /** Line-level discount. */
  discount?: DiscountSpec;
}

export type LineInput =
  | (LineBase & {
      kind: 'unit';
      productId: string;
      quantityMilli: number;
      unitPriceMicros: number;
    })
  | (LineBase & {
      kind: 'weight';
      productId: string;
      /** Gross scale weight. Passed through unchanged (invariant 4). */
      grossGrams: number;
      tareGrams: number;
      pricePerKgMicros: number;
    })
  | (LineBase & { kind: 'free'; categoryId: string; amountMicros: number })
  | (LineBase & { kind: 'label_price'; productId: string; amountMicros: number })
  | (LineBase & {
      kind: 'label_weight';
      productId: string;
      grams: number;
      pricePerKgMicros: number;
    });

export type LineError =
  | 'negative_amount'
  | 'invalid_quantity'
  | 'invalid_vat'
  | 'invalid_amount'
  | 'tare_exceeds_gross'
  | 'discount_exceeds_total'
  | 'invalid_discount';

export interface PricedLine {
  kind: LineInput['kind'];
  productId: string | null;
  categoryId: string | null;
  vatBps: Bps;
  /** Milli-units for unit lines, net grams for weighed lines, null otherwise. */
  quantity: number | null;
  unit: 'piece' | 'kg' | null;
  /** Scale weight as read. Equal to the input, never modified. */
  grossGrams: number | null;
  tareGrams: number | null;
  netGrams: number | null;
  /** Frozen unit price: per piece for unit lines, per kg for weighed lines. */
  unitPriceMicros: Micros | null;
  /** Total before the line discount, rounded half up to the cent. */
  grossTotalMicros: Micros;
  discountMicros: Micros;
  /** Total TTC after the line discount. */
  totalMicros: Micros;
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

/** Discount in micros for a base amount (cents-aligned). Shared with ticket discounts. */
export function discountAmount(
  base: bigint,
  d: DiscountSpec | undefined,
): Result<bigint, 'negative_amount' | 'discount_exceeds_total' | 'invalid_discount'> {
  if (!d) return ok(0n);
  if (d.type === 'percent') {
    if (!isInt(d.bps) || d.bps < 0) return err('invalid_discount');
    if (d.bps > 10_000) return err('discount_exceeds_total');
    return ok(percentOf(base, d.bps));
  }
  if (!isInt(d.amountMicros)) return err('invalid_discount');
  if (d.amountMicros < 0) return err('negative_amount');
  const a = BigInt(d.amountMicros);
  if (a > base) return err('discount_exceeds_total');
  // Amount discounts are whole cents, otherwise the recorded discount and the totals diverge.
  if (d.amountMicros % 10_000 !== 0) return err('invalid_discount');
  return ok(a);
}

function percentOf(base: bigint, bps: number): bigint {
  // base * bps / 10000, half up to the cent, in one division.
  return divHalfUp(base * BigInt(bps), 10_000n * 10_000n) * 10_000n;
}

/** Build a priced line. Weight is never rounded; only the money total is (half up to the cent). */
export function priceLine(input: LineInput): Result<PricedLine, LineError> {
  if (!isInt(input.vatBps) || input.vatBps < 0 || input.vatBps > 10_000) return err('invalid_vat');
  const vatBps = input.vatBps as Bps;
  let total: bigint;
  const out: Omit<PricedLine, 'grossTotalMicros' | 'discountMicros' | 'totalMicros'> = {
    kind: input.kind,
    productId: null,
    categoryId: null,
    vatBps,
    quantity: null,
    unit: null,
    grossGrams: null,
    tareGrams: null,
    netGrams: null,
    unitPriceMicros: null,
  };
  switch (input.kind) {
    case 'unit': {
      if (!isInt(input.quantityMilli) || input.quantityMilli <= 0) return err('invalid_quantity');
      if (!isInt(input.unitPriceMicros) || input.unitPriceMicros < 0) return err('negative_amount');
      total =
        divHalfUp(BigInt(input.quantityMilli) * BigInt(input.unitPriceMicros), 10_000_000n) *
        10_000n;
      out.productId = input.productId;
      out.quantity = input.quantityMilli;
      out.unit = 'piece';
      out.unitPriceMicros = input.unitPriceMicros as Micros;
      break;
    }
    case 'weight': {
      if (!isInt(input.grossGrams) || input.grossGrams <= 0) return err('invalid_quantity');
      if (!isInt(input.tareGrams) || input.tareGrams < 0) return err('invalid_quantity');
      if (!isInt(input.pricePerKgMicros) || input.pricePerKgMicros < 0)
        return err('negative_amount');
      if (input.tareGrams > input.grossGrams) return err('tare_exceeds_gross');
      const net = input.grossGrams - input.tareGrams;
      total = perKg(net, input.pricePerKgMicros);
      out.productId = input.productId;
      out.unit = 'kg';
      out.grossGrams = input.grossGrams;
      out.tareGrams = input.tareGrams;
      out.netGrams = net;
      out.quantity = net;
      out.unitPriceMicros = input.pricePerKgMicros as Micros;
      break;
    }
    case 'label_weight': {
      if (!isInt(input.grams) || input.grams <= 0) return err('invalid_quantity');
      if (!isInt(input.pricePerKgMicros) || input.pricePerKgMicros < 0)
        return err('negative_amount');
      total = perKg(input.grams, input.pricePerKgMicros);
      out.productId = input.productId;
      out.unit = 'kg';
      out.grossGrams = input.grams;
      out.tareGrams = 0;
      out.netGrams = input.grams;
      out.quantity = input.grams;
      out.unitPriceMicros = input.pricePerKgMicros as Micros;
      break;
    }
    case 'free':
    case 'label_price': {
      if (!isInt(input.amountMicros)) return err('negative_amount');
      if (input.amountMicros < 0) return err('negative_amount');
      // Whole cents only.
      if (input.amountMicros % 10_000 !== 0) return err('invalid_amount');
      total = BigInt(input.amountMicros);
      if (input.kind === 'free') out.categoryId = input.categoryId;
      else out.productId = input.productId;
      break;
    }
  }
  const d = discountAmount(total, input.discount);
  if (!d.ok) return err(d.error);
  return ok({
    ...out,
    grossTotalMicros: fromBigInt(total),
    discountMicros: fromBigInt(d.value),
    totalMicros: fromBigInt(total - d.value),
  });
}

/** grams * (micros per kg) / 1000, rounded half up to the cent. */
function perKg(grams: number, pricePerKgMicros: number): bigint {
  return divHalfUp(BigInt(grams) * BigInt(pricePerKgMicros), 1000n * 10_000n) * 10_000n;
}
