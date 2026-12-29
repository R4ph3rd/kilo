// Dynamic POS grid data layer (K-POS-022): builds the scoring inputs from the projection, applies
// the store parameters and records each recompute as a `grid.computed` event. Pure over a
// `KiloState`: no I/O, deterministic for a given state and instant.
import {
  DEFAULT_DYNAMIC_PARAMS,
  POS_DYNAMIC_PARAMS_KEY,
  lowStock,
  scoreProducts,
  validateDynamicParams,
  type DlcClass,
  type DynamicParams,
  type EventDraft,
  type EventPayloads,
  type Id,
  type Product,
  type ScoreInputs,
  type ScoreProductInput,
} from '@kilo/core';
import { addDays, daysBetween, parisDay } from './dates.js';
import { effectiveSalesDays, importedQuantities } from './sales-history.js';
import type { KiloState } from './state.js';

export type StockFlag = 'ok' | 'low' | 'out';
export type GridTrigger = EventPayloads['grid.computed']['trigger'];
export const GRID_TRIGGERS: readonly GridTrigger[] = ['opening', 'delivery', 'nightly', 'stock'];

export type GridResult = EventPayloads['grid.computed'];

const WINDOW = 14;
const MS_HOUR = 3_600_000n;

/** Stock unit (grams or milli-units) to an exact decimal string of kg or units. */
export function milliDecimal(n: number): string {
  const abs = Math.abs(n);
  return `${n < 0 ? '-' : ''}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`;
}

/** num/den as a decimal string truncated to `decimals` places (num >= 0, den > 0). */
function ratio(num: bigint, den: bigint, decimals: number): string {
  const scaled = (num * 10n ** BigInt(decimals)) / den;
  const s = scaled.toString().padStart(decimals + 1, '0');
  return decimals === 0 ? s : `${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
}

const dayNumCache = new Map<string, number>();
function dayNum(day: string): number {
  let n = dayNumCache.get(day);
  if (n === undefined) {
    n = Math.round(
      Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000,
    );
    if (dayNumCache.size > 20_000) dayNumCache.clear();
    dayNumCache.set(day, n);
  }
  return n;
}

/**
 * Stored parameters (`pos.dynamic.params`, JSON of `DynamicParams`). Untrusted synced data: a
 * missing, malformed or invalid value gives the defaults.
 */
export function dynamicParamsOf(state: KiloState): DynamicParams {
  const raw = state.settings.get(POS_DYNAMIC_PARAMS_KEY);
  if (typeof raw !== 'string') return DEFAULT_DYNAMIC_PARAMS;
  try {
    const parsed = JSON.parse(raw) as DynamicParams;
    return validateDynamicParams(parsed).length === 0 ? parsed : DEFAULT_DYNAMIC_PARAMS;
  } catch {
    return DEFAULT_DYNAMIC_PARAMS;
  }
}

/**
 * Clearance class of a product: fresh for produce and for products with a DLC (use-by date),
 * dry otherwise (DDM or no date).
 */
export function dlcClassOf(p: Product): DlcClass {
  return p.kind === 'produce' || p.dlcKind === 'DLC' ? 'fresh' : 'dry';
}

interface SalesAgg {
  last14: number[];
  total: number;
  weekday: number;
}

function aggregateSales(state: KiloState, today: string): Map<Id, SalesAgg> {
  const t = dayNum(today);
  const out = new Map<Id, SalesAgg>();
  const see = (id: Id, day: string, q: number) => {
    const age = t - dayNum(day); // 1 = yesterday
    if (age < 1) return; // today and later are not complete days
    let a = out.get(id);
    if (!a) out.set(id, (a = { last14: new Array<number>(WINDOW).fill(0), total: 0, weekday: 0 }));
    a.total += q;
    if (age % 7 === 0) a.weekday += q;
    if (age <= WINDOW) a.last14[age - 1] = (a.last14[age - 1] ?? 0) + q;
  };
  for (const [key, list] of state.salesByProductDay) {
    const cut = key.lastIndexOf('|');
    let q = 0;
    for (const e of list) q += e.quantity;
    see(key.slice(0, cut), key.slice(cut + 1), q);
  }
  // Imported history of the former till: a day is either Kilo's or imported, unless the user
  // included it, so nothing counts twice.
  for (const { productId, day, quantity } of importedQuantities(state))
    see(productId, day, quantity);
  return out;
}

/** First day with activity (sale or reception), or null on an empty store. */
function firstDay(state: KiloState): string | null {
  let first: string | null = null;
  const see = (d: string) => {
    if (first === null || d < first) first = d;
  };
  for (const key of state.salesByProductDay.keys()) see(key.slice(key.lastIndexOf('|') + 1));
  for (const lot of state.lots.values()) see(parisDay(lot.receivedAt));
  for (const d of effectiveSalesDays(state)) see(d.day);
  return first;
}

/** Days with no DLC give null. Bulk: lot of the latest bin fill; otherwise FEFO among lots in stock. */
function currentLotExpiry(state: KiloState, p: Product, binLot: Map<Id, string>): string | null {
  if (p.kind === 'bulk') {
    const lotId = binLot.get(p.id);
    if (lotId !== undefined) return state.lots.get(lotId)?.expiry ?? null;
  }
  let best: string | null = null;
  for (const lotId of state.lotsByProduct.get(p.id) ?? []) {
    if ((state.stockByLot.get(lotId) ?? 0) <= 0) continue;
    const e = state.lots.get(lotId)?.expiry;
    if (e && (best === null || e < best)) best = e;
  }
  return best;
}

/** Product id -> lot of its latest bin fill (by fill time, then fill order). */
function latestBinLots(state: KiloState): Map<Id, string> {
  const best = new Map<Id, { at: string; lotId: string }>();
  for (const c of state.containers.values()) {
    const fill = c.currentFill;
    if (!fill) continue;
    const productId = state.lots.get(fill.lotId)?.productId;
    if (productId === undefined) continue;
    const cur = best.get(productId);
    if (!cur || cur.at < fill.filledAt)
      best.set(productId, { at: fill.filledAt, lotId: fill.lotId });
  }
  return new Map([...best].map(([k, v]) => [k, v.lotId]));
}

/** Product id -> latest validated delivery time, through its lots. */
function latestDeliveries(state: KiloState): Map<Id, string> {
  const out = new Map<Id, string>();
  for (const lot of state.lots.values()) {
    const at = lot.deliveryId ? state.deliveries.get(lot.deliveryId)?.validatedAt : null;
    if (!at) continue;
    const cur = out.get(lot.productId);
    if (cur === undefined || cur < at) out.set(lot.productId, at);
  }
  return out;
}

/** Scoring inputs from the projection, as of `at`. Quantities are kg or units, exact decimals. */
export function buildScoreInputs(state: KiloState, at: string): ScoreInputs {
  const today = parisDay(at);
  const first = firstDay(state);
  const history = first === null ? 0 : Math.max(0, daysBetween(first, today));
  const sales = aggregateSales(state, today);
  const binLot = latestBinLots(state);
  const delivered = latestDeliveries(state);
  const atMs = Date.parse(at);
  const weekdayCount = Math.floor(history / 7);

  const products: ScoreProductInput[] = [];
  for (const p of state.products.values()) {
    const agg = sales.get(p.id);
    const row: ScoreProductInput = {
      id: p.id,
      category: p.category,
      dlc_class: dlcClassOf(p),
      stock_qty: milliDecimal(state.stockByProduct.get(p.id) ?? 0),
      qty_last_14: (agg?.last14 ?? new Array<number>(WINDOW).fill(0)).map(milliDecimal),
    };
    const dAt = delivered.get(p.id);
    if (dAt !== undefined) {
      const ms = Math.max(0, atMs - Date.parse(dAt));
      row.hours_since_delivery = ratio(BigInt(ms), MS_HOUR, 6);
    }
    const expiry = currentLotExpiry(state, p, binLot);
    if (expiry) row.days_to_dlc = String(daysBetween(today, expiry.slice(0, 10)));
    if (history > 0) row.daily_avg = ratio(BigInt(agg?.total ?? 0), BigInt(history) * 1000n, 9);
    if (weekdayCount > 0)
      row.weekday_avg = ratio(BigInt(agg?.weekday ?? 0), BigInt(weekdayCount) * 1000n, 9);
    products.push(row);
  }
  return { store_history_days: history, products };
}

/** Run the scoring on the projection as of `at`, with the stored parameters. */
export function computeGrid(state: KiloState, at: string, trigger: GridTrigger): GridResult {
  const params = dynamicParamsOf(state);
  const result = scoreProducts(buildScoreInputs(state, at), params);
  return {
    trigger,
    at,
    params,
    tiles: result.tiles.map((t) => ({ productId: t.id, reason: t.reason, score: t.score })),
  };
}

export function gridDraft(
  state: KiloState,
  at: string,
  trigger: GridTrigger,
  actor: string,
): EventDraft {
  return { type: 'grid.computed', actor, payload: computeGrid(state, at, trigger) };
}

/** Product low-stock threshold: the product field, else the legacy `lowStock:<id>` setting. */
export function lowStockThresholdOf(state: KiloState, p: Product): number {
  const own = p.lowStockThreshold;
  if (own !== undefined && own > 0) return own;
  return state.lowStockThreshold.get(p.id) ?? 0;
}

/** `out` at zero or below, `low` by the core rule, else `ok`. */
export function stockFlagOf(
  state: KiloState,
  p: Product,
  at: string,
  params: DynamicParams = dynamicParamsOf(state),
): StockFlag {
  const qty = state.stockByProduct.get(p.id) ?? 0;
  if (qty <= 0) return 'out';
  const today = parisDay(at);
  let sold = 0;
  for (let d = 1; d <= WINDOW; d++)
    for (const e of state.salesByProductDay.get(`${p.id}|${addDays(today, -d)}`) ?? [])
      sold += e.quantity;
  const thr = lowStockThresholdOf(state, p);
  return lowStock(
    milliDecimal(qty),
    {
      thresholdQty: thr > 0 ? milliDecimal(thr) : null,
      dailyAvg: sold > 0 ? ratio(BigInt(sold), BigInt(WINDOW) * 1000n, 9) : null,
    },
    params,
  )
    ? 'low'
    : 'ok';
}
