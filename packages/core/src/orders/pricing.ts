// Freezing prices and estimating totals. Same line rounding as the till (`priceLine`).
import { priceLine } from '../pos/line.js';
import { err, ok, type Result } from '../pos/result.js';
import type { OrderingStorefront, OrderLine, OrderRequestLine } from './types.js';

export interface PricedOrder {
  lines: OrderLine[];
  estimatedTotalMicros: number;
}

export type PriceOrderError = 'unknown_product' | 'invalid_quantity';

/** Estimated TTC of one line, rounded half up to the cent as the till does. */
export function estimateLine(line: OrderLine): Result<number, 'invalid_quantity'> {
  const { priceSnapshot: s } = line;
  const priced = priceLine(
    line.kind === 'unit'
      ? {
          kind: 'unit',
          productId: line.productId,
          quantityMilli: line.quantity,
          unitPriceMicros: s.unitPriceTtcMicros,
          vatBps: s.vatBps,
        }
      : {
          kind: 'label_weight',
          productId: line.productId,
          grams: line.quantity,
          pricePerKgMicros: s.unitPriceTtcMicros,
          vatBps: s.vatBps,
        },
  );
  return priced.ok ? ok(priced.value.totalMicros) : err('invalid_quantity');
}

/** Freezes the storefront prices on the lines and sums the estimate. */
export function priceOrder(
  lines: readonly OrderRequestLine[],
  storefront: OrderingStorefront,
): Result<PricedOrder, PriceOrderError> {
  const products = new Map(storefront.products.map((p) => [p.id, p]));
  const out: OrderLine[] = [];
  let total = 0n;
  for (const l of lines) {
    const p = products.get(l.productId);
    if (!p) return err('unknown_product');
    const line: OrderLine = {
      productId: l.productId,
      kind: l.kind,
      quantity: l.quantity,
      priceSnapshot: {
        id: p.priceSnapshotId,
        unitPriceTtcMicros: p.promo ? p.promo.priceTtcMicros : p.priceTtcMicros,
        listPriceTtcMicros: p.priceTtcMicros,
        vatBps: p.vatBps,
        label: p.name,
      },
    };
    const amount = estimateLine(line);
    if (!amount.ok) return err(amount.error);
    total += BigInt(amount.value);
    out.push(line);
  }
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) return err('invalid_quantity');
  return ok({ lines: out, estimatedTotalMicros: Number(total) });
}
