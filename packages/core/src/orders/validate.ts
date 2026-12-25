// Validation of an untrusted order request against the storefront and the store settings.
import { availableSlots, PICKUP_TIME_ZONE } from './slots.js';
import type { OrderingStorefront, OrderRequest, OrderRequestLine, OrderSettings } from './types.js';

/** Provisional limits. */
export const ORDER_MAX_LINES = 50;
export const ORDER_MAX_PIECES_MILLI = 50_000;
export const ORDER_MIN_GRAMS = 100;
export const ORDER_MAX_GRAMS = 10_000;

export type OrderErrorCode =
  | 'orders_disabled'
  | 'invalid_request'
  | 'empty_order'
  | 'too_many_lines'
  | 'duplicate_product'
  | 'unknown_product'
  | 'out_of_stock'
  | 'wrong_kind'
  | 'invalid_quantity'
  | 'slot_unavailable';

export interface OrderError {
  code: OrderErrorCode;
  /** Index of the request line concerned. */
  lineIndex?: number;
}

export type OrderValidation =
  { ok: true; value: OrderRequest } | { ok: false; errors: OrderError[] };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks an order request at `now`. The returned value is a clean copy: unknown fields are
 * dropped, so nothing personal can travel with it.
 */
export function validateOrderRequest(
  request: unknown,
  storefront: OrderingStorefront,
  now: string,
  settings: OrderSettings,
): OrderValidation {
  const fail = (code: OrderErrorCode): OrderValidation => ({ ok: false, errors: [{ code }] });
  if (!settings.enabled) return fail('orders_disabled');
  if (!isObj(request) || !Array.isArray(request.lines) || !isObj(request.slot))
    return fail('invalid_request');
  const { start, end } = request.slot;
  if (typeof start !== 'string' || typeof end !== 'string') return fail('invalid_request');
  if (request.lines.length === 0) return fail('empty_order');
  if (request.lines.length > ORDER_MAX_LINES) return fail('too_many_lines');

  const errors: OrderError[] = [];
  const lines: OrderRequestLine[] = [];
  const products = new Map(storefront.products.map((p) => [p.id, p]));
  const seen = new Set<string>();
  request.lines.forEach((raw: unknown, lineIndex) => {
    const bad = (code: OrderErrorCode) => errors.push({ code, lineIndex });
    if (!isObj(raw) || typeof raw.productId !== 'string') return bad('invalid_request');
    const { productId, kind, quantity } = raw;
    if (kind !== 'unit' && kind !== 'weight') return bad('invalid_request');
    if (seen.has(productId)) return bad('duplicate_product');
    seen.add(productId);
    const p = products.get(productId);
    if (!p) return bad('unknown_product');
    if (p.availability === 'out') return bad('out_of_stock');
    if (kind !== (p.unit === 'kg' ? 'weight' : 'unit')) return bad('wrong_kind');
    if (!Number.isSafeInteger(quantity)) return bad('invalid_quantity');
    const q = quantity as number;
    const fine =
      kind === 'unit'
        ? q > 0 && q <= ORDER_MAX_PIECES_MILLI && q % 1000 === 0
        : q >= ORDER_MIN_GRAMS && q <= ORDER_MAX_GRAMS;
    if (!fine) return bad('invalid_quantity');
    lines.push({ productId, kind, quantity: q });
  });

  const slot = availableSlots(settings, settings.openingHours, now, PICKUP_TIME_ZONE).find(
    (s) => Date.parse(s.start) === Date.parse(start) && Date.parse(s.end) === Date.parse(end),
  );
  if (!slot) errors.push({ code: 'slot_unavailable' });

  return errors.length > 0 || !slot ? { ok: false, errors } : { ok: true, value: { lines, slot } };
}
