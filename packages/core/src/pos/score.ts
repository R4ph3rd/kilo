/**
 * Dynamic POS tile scoring and zone selection (K-POS-021). Pure, exact (bigint rationals,
 * no floats). Reference oracle: analytics/src/kilo_analytics/scoring.py, rules 2 to 12 of
 * analytics/README.md "Rule interpretations".
 *
 * Quantities and durations are decimal strings (e.g. "1.5") so they stay exact.
 * Inputs are aggregated daily quantities, never raw sale lines.
 */

// ---------- exact rationals ----------

interface Q {
  n: bigint;
  d: bigint; // > 0
}

const bgcd = (a: bigint, b: bigint): bigint => {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
};
const q = (n: bigint, d: bigint = 1n): Q => {
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = bgcd(n, d) || 1n;
  return { n: n / g, d: d / g };
};
const ZERO = q(0n);
const ONE = q(1n);
const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q): Q => q(a.n * b.d, a.d * b.n);
const cmp = (a: Q, b: Q): number => {
  const l = a.n * b.d;
  const r = b.n * a.d;
  return l < r ? -1 : l > r ? 1 : 0;
};
const clamp = (x: Q, lo: Q, hi: Q): Q => (cmp(x, lo) < 0 ? lo : cmp(x, hi) > 0 ? hi : x);

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

/** Parse a decimal string exactly. Throws on anything else. */
function parseDecimal(s: string): Q {
  const m = DECIMAL.exec(s);
  if (!m) throw new Error(`invalid decimal: ${JSON.stringify(s)}`);
  const frac = m[3] ?? '';
  const n = BigInt(m[2]! + frac);
  return q(m[1] ? -n : n, 10n ** BigInt(frac.length));
}

/** Quantise to 1e-6, half to even, as a fixed 6-decimal string. */
function fmt6(x: Q): string {
  const scaled = x.n * 1_000_000n;
  let r = scaled / x.d; // truncates toward zero
  const rem = scaled - r * x.d;
  const neg = x.n < 0n;
  const twice = (rem < 0n ? -rem : rem) * 2n;
  if (twice > x.d || (twice === x.d && (r < 0n ? -r : r) % 2n === 1n)) r += neg ? -1n : 1n;
  const abs = r < 0n ? -r : r;
  const s = abs.toString().padStart(7, '0');
  return `${r < 0n ? '-' : ''}${s.slice(0, -6)}.${s.slice(-6)}`;
}

// ---------- parameters ----------

export type DlcClass = 'fresh' | 'dry';
export type TileReason = 'top' | 'new' | 'expiring';

export interface Weights {
  pop: string;
  arr: string;
  clr: string;
}

export interface DynamicParams {
  weights: Weights;
  /** Dynamic zone size, 12 to 18. */
  zoneSize: number;
  /** Clearance threshold in days per DLC class. */
  clearanceDays: Record<DlcClass, string>;
  /** Arrival decay window in hours. */
  arrivalWindowHours: string;
  /** Cold start below this many days of store history. */
  coldStartDays: number;
  /** Weekday factor only when history exceeds this many days. */
  weekdayMinHistoryDays: number;
  /** Low stock: below the product threshold or below `coverDays` days of average sales. */
  lowStock: { coverDays: string };
}

export const ZONE_SIZE_MIN = 12;
export const ZONE_SIZE_MAX = 18;
const WINDOW_DAYS = 14;
const RECENT_DAYS = 3;
const RECENT_WEIGHT = 2n;
const WEEKDAY_LO = q(1n, 2n);
const WEEKDAY_HI = q(2n);

export const DEFAULT_DYNAMIC_PARAMS: DynamicParams = {
  weights: { pop: '0.5', arr: '0.3', clr: '0.2' },
  zoneSize: 18,
  clearanceDays: { fresh: '3', dry: '10' },
  arrivalWindowHours: '72',
  coldStartDays: 14,
  weekdayMinHistoryDays: 56,
  lowStock: { coverDays: '1' },
};

export interface ParamError {
  field: string;
  message: string;
}

const isDec = (s: unknown): s is string => typeof s === 'string' && DECIMAL.test(s);

/** Returns the list of errors (empty when valid). */
export function validateDynamicParams(p: DynamicParams): ParamError[] {
  const errs: ParamError[] = [];
  const w = p.weights;
  const ws = [w?.pop, w?.arr, w?.clr];
  if (!ws.every(isDec)) {
    errs.push({ field: 'weights', message: 'weights must be decimal strings' });
  } else {
    const qs = ws.map((x) => parseDecimal(x as string));
    if (qs.some((x) => x.n < 0n))
      errs.push({ field: 'weights', message: 'weights must not be negative' });
  }
  if (!Number.isInteger(p.zoneSize) || p.zoneSize < ZONE_SIZE_MIN || p.zoneSize > ZONE_SIZE_MAX)
    errs.push({
      field: 'zoneSize',
      message: `zone size must be an integer in ${ZONE_SIZE_MIN}..${ZONE_SIZE_MAX}`,
    });
  for (const c of ['fresh', 'dry'] as const) {
    const v = p.clearanceDays?.[c];
    if (!isDec(v) || parseDecimal(v).n <= 0n)
      errs.push({ field: `clearanceDays.${c}`, message: 'threshold must be a positive decimal' });
  }
  if (!isDec(p.arrivalWindowHours) || parseDecimal(p.arrivalWindowHours).n <= 0n)
    errs.push({ field: 'arrivalWindowHours', message: 'window must be a positive decimal' });
  if (!Number.isInteger(p.coldStartDays) || p.coldStartDays < 0)
    errs.push({ field: 'coldStartDays', message: 'must be a non-negative integer' });
  if (!Number.isInteger(p.weekdayMinHistoryDays) || p.weekdayMinHistoryDays < 0)
    errs.push({ field: 'weekdayMinHistoryDays', message: 'must be a non-negative integer' });
  if (!isDec(p.lowStock?.coverDays) || parseDecimal(p.lowStock.coverDays).n < 0n)
    errs.push({ field: 'lowStock.coverDays', message: 'must be a non-negative decimal' });
  return errs;
}

// ---------- inputs and outputs ----------

export interface ScoreProductInput {
  id: string;
  category: string;
  dlc_class: DlcClass;
  /** Theoretical stock, decimal string. Eligible when > 0. */
  stock_qty: string;
  /** 14 complete days of quantity sold, index 0 = most recent complete day. */
  qty_last_14: string[];
  hours_since_delivery?: string | null;
  days_to_dlc?: string | null;
  /** Average of the same weekday as today over the history. */
  weekday_avg?: string | null;
  /** Overall daily average over the history. */
  daily_avg?: string | null;
}

export interface ScoreInputs {
  store_history_days: number;
  products: ScoreProductInput[];
  /** Overrides params.zoneSize when present (vector compatibility). */
  n?: number;
  /** Overrides params.weights when present (vector compatibility). */
  weights?: Partial<Weights>;
  /** Partial clearance thresholds in days, merged over params.clearanceDays. */
  thresholds?: Partial<Record<DlcClass, string>>;
}

export interface ProductScore {
  id: string;
  eligible: boolean;
  popularity: string | null;
  arrival: string | null;
  clearance: string | null;
  score: string | null;
}

export interface DynamicTile {
  id: string;
  reason: TileReason;
  score: string;
}

export interface ScoreResult {
  products: ProductScore[];
  dynamic: string[];
  tiles: DynamicTile[];
}

// ---------- components ----------

const opt = (s: string | null | undefined): Q | null =>
  s === null || s === undefined ? null : parseDecimal(s);

export function arrivalScore(hours: string | null | undefined, windowHours = '72'): Q {
  const h = opt(hours);
  if (h === null) return ZERO;
  return clamp(sub(ONE, div(h, parseDecimal(windowHours))), ZERO, ONE);
}

export function clearanceScore(days: string | null | undefined, thresholdDays: string): Q {
  const d = opt(days);
  if (d === null) return ZERO;
  const thr = parseDecimal(thresholdDays);
  if (cmp(d, thr) >= 0) return ZERO;
  if (d.n <= 0n) return ONE;
  return sub(ONE, div(d, thr));
}

function weightedQuantity(p: ScoreProductInput, history: number, params: DynamicParams): Q {
  if (p.qty_last_14.length !== WINDOW_DAYS) throw new Error('qty_last_14 must hold 14 values');
  let total = ZERO;
  p.qty_last_14.forEach((v, i) => {
    const x = parseDecimal(v);
    total = add(total, i < RECENT_DAYS ? mul(x, q(RECENT_WEIGHT)) : x);
  });
  if (history > params.weekdayMinHistoryDays) {
    const wa = opt(p.weekday_avg);
    const da = opt(p.daily_avg);
    if (wa && da && da.n > 0n) total = mul(total, clamp(div(wa, da), WEEKDAY_LO, WEEKDAY_HI));
  }
  return total;
}

const cmpId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function reasonOf(wp: Q, wa: Q, wc: Q): TileReason {
  // Dominant weighted component; ties resolve top, then new, then expiring.
  if (cmp(wp, wa) >= 0 && cmp(wp, wc) >= 0) return 'top';
  if (cmp(wa, wc) >= 0) return 'new';
  return 'expiring';
}

/** Score every product and select the dynamic zone. Throws on malformed input or invalid params. */
export function scoreProducts(
  inputs: ScoreInputs,
  params: DynamicParams = DEFAULT_DYNAMIC_PARAMS,
): ScoreResult {
  const effective: DynamicParams = {
    ...params,
    weights: { ...params.weights, ...inputs.weights },
    zoneSize: inputs.n ?? params.zoneSize,
    clearanceDays: { ...params.clearanceDays, ...inputs.thresholds },
  };
  const errs = validateDynamicParams(effective);
  if (errs.length)
    throw new Error(`invalid params: ${errs.map((e) => `${e.field}: ${e.message}`).join('; ')}`);

  const wPop = parseDecimal(effective.weights.pop);
  const wArr = parseDecimal(effective.weights.arr);
  const wClr = parseDecimal(effective.weights.clr);
  const hist = inputs.store_history_days;
  const cold = hist < effective.coldStartDays;

  const eligible = new Map<string, boolean>();
  const cats = new Map<string, ScoreProductInput[]>();
  for (const p of inputs.products) {
    const ok = parseDecimal(p.stock_qty).n > 0n;
    eligible.set(p.id, ok);
    if (ok) {
      const list = cats.get(p.category) ?? [];
      list.push(p);
      cats.set(p.category, list);
    }
  }

  const pop = new Map<string, Q>();
  for (const members of cats.values()) {
    if (cold) {
      const order = members
        .map((p) => ({ p, h: opt(p.hours_since_delivery) }))
        .sort((a, b) => {
          if ((a.h === null) !== (b.h === null)) return a.h === null ? 1 : -1;
          if (a.h && b.h) {
            const c = cmp(a.h, b.h);
            if (c) return c;
          }
          return cmpId(a.p.id, b.p.id);
        });
      const n = order.length;
      order.forEach((o, r) =>
        pop.set(o.p.id, n === 1 ? ONE : sub(ONE, q(BigInt(r), BigInt(n - 1)))),
      );
    } else {
      const raw = members.map((p) => [p.id, weightedQuantity(p, hist, effective)] as const);
      const mx = raw.reduce((m, [, v]) => (cmp(v, m) > 0 ? v : m), ZERO);
      for (const [id, v] of raw) pop.set(id, mx.n === 0n ? ZERO : div(v, mx));
    }
  }

  const rows: ProductScore[] = [];
  const ranked: { id: string; score: Q; reason: TileReason }[] = [];
  for (const p of inputs.products) {
    if (!eligible.get(p.id)) {
      rows.push({
        id: p.id,
        eligible: false,
        popularity: null,
        arrival: null,
        clearance: null,
        score: null,
      });
      continue;
    }
    const po = pop.get(p.id) ?? ZERO;
    const a = arrivalScore(p.hours_since_delivery, effective.arrivalWindowHours);
    const c = clearanceScore(p.days_to_dlc, effective.clearanceDays[p.dlc_class]);
    const wp = mul(wPop, po);
    const wa = mul(wArr, a);
    const wc = mul(wClr, c);
    const s = add(add(wp, wa), wc);
    rows.push({
      id: p.id,
      eligible: true,
      popularity: fmt6(po),
      arrival: fmt6(a),
      clearance: fmt6(c),
      score: fmt6(s),
    });
    ranked.push({ id: p.id, score: s, reason: reasonOf(wp, wa, wc) });
  }
  ranked.sort((x, y) => cmp(y.score, x.score) || cmpId(x.id, y.id));
  const top = ranked.slice(0, effective.zoneSize);
  return {
    products: rows,
    dynamic: top.map((t) => t.id),
    tiles: top.map((t) => ({ id: t.id, reason: t.reason, score: fmt6(t.score) })),
  };
}

/** Ordered dynamic tiles with their reason chip. Out-of-stock products are never selected (invariant 8). */
export function selectDynamic(
  inputs: ScoreInputs,
  params: DynamicParams = DEFAULT_DYNAMIC_PARAMS,
): DynamicTile[] {
  return scoreProducts(inputs, params).tiles;
}

export interface LowStockStats {
  /** Product low-stock threshold, same unit as stock. */
  thresholdQty?: string | null;
  /** Average daily sales, same unit as stock. */
  dailyAvg?: string | null;
  /** Overrides params.lowStock.coverDays for this product. */
  coverDays?: string | null;
}

/** Warning badge: in stock but under the product threshold or under `coverDays` of average sales. */
export function lowStock(
  stockQty: string,
  stats: LowStockStats,
  params: DynamicParams = DEFAULT_DYNAMIC_PARAMS,
): boolean {
  const stock = parseDecimal(stockQty);
  if (stock.n <= 0n) return false; // out of stock is a separate state
  const thr = opt(stats.thresholdQty);
  if (thr && cmp(stock, thr) < 0) return true;
  const da = opt(stats.dailyAvg);
  if (
    da &&
    da.n > 0n &&
    cmp(stock, mul(da, parseDecimal(stats.coverDays ?? params.lowStock.coverDays))) < 0
  )
    return true;
  return false;
}
