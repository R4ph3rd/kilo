import type { Storefront, StorefrontBasketView, StorefrontProduct } from '@kilo/core';
import { DEFAULT_WEIGHT_G, currentPrice, weightPrice } from './money';

export const CART_STORAGE_KEY = 'kilo.store.cart.v1';
export const MAX_QUANTITY = 99;

/**
 * A stored cart line. It keeps what the customer chose (an id, a quantity or a weight) and the name
 * for the « plus disponible » message. It never keeps a price: prices are read from the storefront.
 */
export interface CartLineState {
  key: string;
  kind: 'product' | 'offer';
  id: string;
  name: string;
  quantity: number;
  /** Grams, kg products only. */
  weight?: number;
}

export type CartAction =
  | { type: 'add'; line: Omit<CartLineState, 'key' | 'quantity'> & { quantity?: number } }
  | { type: 'setQuantity'; key: string; quantity: number }
  | { type: 'setWeight'; key: string; weight: number }
  | { type: 'remove'; keys: string[] }
  | { type: 'replace'; lines: CartLineState[] };

export const lineKey = (kind: 'product' | 'offer', id: string): string =>
  `${kind === 'product' ? 'p' : 'o'}:${id}`;

const clamp = (n: number): number => Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(n)));

export function cartReducer(state: CartLineState[], action: CartAction): CartLineState[] {
  switch (action.type) {
    case 'add': {
      const { kind, id, name, weight } = action.line;
      const key = lineKey(kind, id);
      const quantity = clamp(action.line.quantity ?? 1);
      const found = state.find((l) => l.key === key);
      if (!found) {
        const line: CartLineState = { key, kind, id, name, quantity: weight ? 1 : quantity };
        if (weight) line.weight = weight;
        return [...state, line];
      }
      return state.map((l) =>
        l.key !== key
          ? l
          : weight
            ? { ...l, name, weight }
            : { ...l, name, quantity: clamp(l.quantity + quantity) },
      );
    }
    case 'setQuantity':
      return state.map((l) =>
        l.key === action.key ? { ...l, quantity: clamp(action.quantity) } : l,
      );
    case 'setWeight':
      return state.map((l) => (l.key === action.key ? { ...l, weight: action.weight } : l));
    case 'remove':
      return state.filter((l) => !action.keys.includes(l.key));
    case 'replace':
      return action.lines;
  }
}

function isLine(v: unknown): v is CartLineState {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  return (
    typeof l.key === 'string' &&
    (l.kind === 'product' || l.kind === 'offer') &&
    typeof l.id === 'string' &&
    typeof l.name === 'string' &&
    Number.isInteger(l.quantity) &&
    (l.weight === undefined || Number.isInteger(l.weight))
  );
}

export function loadCart(storage: Pick<Storage, 'getItem'> = window.localStorage): CartLineState[] {
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return [];
    const { v, lines } = parsed as { v?: unknown; lines?: unknown };
    if (v !== 1 || !Array.isArray(lines)) return [];
    return lines.filter(isLine);
  } catch {
    return [];
  }
}

export function saveCart(
  lines: CartLineState[],
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  try {
    storage.setItem(CART_STORAGE_KEY, JSON.stringify({ v: 1, lines }));
  } catch {
    // Storage full or blocked: the cart still works for this visit.
  }
}

export type LineStatus = 'ok' | 'out' | 'missing';

export interface ResolvedLine {
  state: CartLineState;
  status: LineStatus;
  product?: StorefrontProduct;
  basket?: StorefrontBasketView;
  /** Unit price today (per kg for weighed lines), integer micro-euros. */
  unitPrice: number;
  lineTotal: number;
  estimated: boolean;
  weighed: boolean;
}

/** Re-reads every line against the latest storefront. The price always comes from the storefront. */
export function resolveCart(lines: CartLineState[], storefront: Storefront): ResolvedLine[] {
  const products = new Map(storefront.products.map((p) => [p.id, p]));
  return lines.map((state): ResolvedLine => {
    const gone = {
      state,
      status: 'missing' as const,
      unitPrice: 0,
      lineTotal: 0,
      estimated: false,
      weighed: false,
    };
    if (state.kind === 'product') {
      const product = products.get(state.id);
      if (!product) return gone;
      const weighed = product.unit === 'kg';
      const unitPrice = currentPrice(product);
      const weight = state.weight ?? DEFAULT_WEIGHT_G;
      return {
        state,
        status: product.availability === 'out' ? 'out' : 'ok',
        product,
        unitPrice,
        lineTotal: weighed ? weightPrice(unitPrice, weight) : unitPrice * state.quantity,
        estimated: weighed,
        weighed,
      };
    }
    const basket = storefront.offers.find(
      (o): o is StorefrontBasketView => o.kind === 'basket' && o.id === state.id,
    );
    if (!basket) return gone;
    const soldOut = basket.items.some((i) => {
      const item = products.get(i.productId);
      return !item || item.availability === 'out';
    });
    return {
      state,
      status: soldOut ? 'out' : 'ok',
      basket,
      unitPrice: basket.priceTtcMicros,
      lineTotal: basket.priceTtcMicros * state.quantity,
      estimated: false,
      weighed: false,
    };
  });
}

export interface CartTotals {
  count: number;
  subtotal: number;
  estimated: boolean;
}

/** Only available lines count: a line flagged out or missing is not part of the total. */
export function cartTotals(resolved: ResolvedLine[]): CartTotals {
  let count = 0;
  let subtotal = 0;
  let estimated = false;
  for (const r of resolved) {
    if (r.status !== 'ok') continue;
    count += r.weighed ? 1 : r.state.quantity;
    subtotal += r.lineTotal;
    estimated ||= r.estimated;
  }
  return { count, subtotal, estimated };
}
