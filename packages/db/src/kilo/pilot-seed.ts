// K-PLT-057: replays a pilot dataset (analytics/fixtures/pilot_*.json, K-ANA-008) through the real
// Kilo commands, so a trial store gets a realistic, fully signed history. Pure over the parsed
// object: no file system access, the caller imports the JSON. FISCAL: the sales, refunds and Z are
// signed by the signer of the `kilo` instance given, exactly as in production; nothing is forged.
import {
  estimateLine,
  minutesOfDay,
  STORE_SETTING_KEYS,
  type DlcKind,
  type DraftLine,
  type Id,
  type OpeningHours,
  type OrderCancelReason,
  type OrderLine,
  type OrderSettings,
  type OrderStatus,
} from '@kilo/core';
import type { EventStore } from '../event-store.js';
import { createUser, listUsers } from '../users/users.js';
import { addDays, parisDay } from './dates.js';
import type { Kilo } from './commands.js';
import { KiloError } from './errors.js';
import { TRIAL_STORE_KEY } from './state.js';

/** Bins derived for a dataset that has none, and the grams put in each. */
const DERIVED_BINS = 8;
const DERIVED_BIN_FILL_GRAMS = 5000;
const DERIVED_BIN_TARE_GRAMS = 400;

/* ------------------------------ dataset types ------------------------------ */

export interface PilotDataset {
  schema_version: 1;
  kind: 'bulk' | 'greengrocer';
  seed: number;
  store: {
    name: string;
    address: string;
    siret: string;
    vat_number: string;
    receipt_footer: string;
    vat_mention: string;
    returns_notice: string;
    software_mention: string;
    step_micros: number;
    opening_float_micros: number;
  };
  users: { ref: string; name: string; role: 'manager' | 'cashier'; pin: string }[];
  price_rules: {
    store: { target_margin_bps: number; floor_margin_bps: number; step_micros: number };
    categories: Record<
      string,
      { target_margin_bps: number; floor_margin_bps: number; step_micros: number }
    >;
  };
  suppliers: { ref: string; name: string; siret: string; lead_time_days: number }[];
  products: {
    ref: string;
    name: string;
    category: string;
    kind: 'packaged' | 'produce' | 'bulk';
    sale_unit: 'kg' | 'piece';
    vat_bps: number;
    allergens: string[];
    default_origin: string | null;
    dlc_kind: DlcKind;
    loss_bps: number;
    item_code: string | null;
    gtin: string | null;
    low_stock_threshold?: number | null;
  }[];
  supplier_products: {
    ref: string;
    supplier: string;
    product: string;
    supplier_code: string | null;
    gtin: string | null;
    pack_size_grams: number | null;
    pack_size_units: number | null;
    purchase_price_ht_micros: string;
  }[];
  containers: { ref: string; code: string; product: string; label: string; tare_grams: number }[];
  deliveries: {
    ref: string;
    supplier: string;
    number: string;
    day: number;
    time: string;
    lines: {
      ref: string;
      supplier_product: string;
      product: string;
      pack_count: number;
      net_weight_grams: number | null;
      net_units: number | null;
      price_micros: string;
      lot_number: string | null;
      expiry_day: number | null;
      expiry_kind: DlcKind | null;
      origin: string | null;
    }[];
  }[];
  bin_fills: {
    day: number;
    time: string;
    container: string;
    lot_line: string;
    quantity_grams: number;
  }[];
  prices: {
    day: number;
    time: string;
    product: string;
    price_ttc_micros: number;
    reason: string;
  }[];
  losses: {
    day: number;
    time: string;
    lot_line: string;
    product: string;
    quantity: number;
    reason: string;
  }[];
  sales: {
    ref: string;
    day: number;
    time: string;
    cashier: string;
    lines: (
      | { product: string; kind: 'weight'; gross_grams: number; tare_grams: number }
      | { product: string; kind: 'unit'; quantity_milli: number }
    )[];
    payments: { method: 'cash' | 'card' | 'cheque'; amount_micros: number }[];
    expected_total_micros: number;
    expected_change_micros: number;
  }[];
  refunds: {
    ref: string;
    ticket: string;
    day: number;
    time: string;
    cashier: string;
    method: 'cash' | 'card' | 'cheque';
    lines: { line_index: number; quantity: number }[];
    expected_amount_micros: number;
  }[];
  closes: {
    day: number;
    time: string;
    opening_float_micros: number;
    counted_cash_micros: number;
  }[];
  storefront?: PilotStorefront;
  orders?: PilotOrders;
}

/** K-ANA-014: sample online orders (optional: older datasets have none). */
export interface PilotOrders {
  synthetic: true;
  settings: { key: 'orders.settings'; value: OrderSettings };
  samples: {
    ref: string;
    number: string;
    /** Placeholders only. The loader never reads them (D1): they belong on no device. */
    customer: { display_name: string; phone: string };
    status: OrderStatus;
    cancelled_by: 'store' | 'customer' | null;
    cancel_reason: OrderCancelReason | null;
    /** Offsets from the load day; times are Europe/Paris « HH:MM ». */
    placed_day: number;
    placed_time: string;
    slot_day: number;
    slot_start: string;
    slot_end: string;
    lines: {
      product: string;
      kind: 'unit' | 'weight';
      quantity: number;
      label: string;
      vat_bps: number;
      unit_price_ttc_micros: number;
      list_price_ttc_micros: number;
      estimated_micros: number;
    }[];
    estimated_total_micros: number;
  }[];
}

/** K-ANA-010: storefront section of the dataset (optional: older datasets have none). */
export interface PilotStorefront {
  products: { product: string; online: boolean; description: string | null; featured: boolean }[];
  banners: {
    ref: string;
    title: string;
    subtitle: string;
    target:
      | { type: 'category'; category: string }
      | { type: 'offer'; ref: string }
      | { type: 'product'; product: string }
      | { type: 'none' };
    start_offset_days: number;
    end_offset_days: number;
  }[];
  offers: (
    | {
        ref: string;
        type: 'basket';
        title: string;
        description: string;
        items: { product: string; quantity: number }[];
        price_ttc_micros: number;
        start_offset_days: number;
        end_offset_days: number;
      }
    | {
        ref: string;
        type: 'percent';
        title: string;
        description: string;
        discount_bps: number;
        scope:
          { type: 'category'; categories: string[] } | { type: 'products'; products: string[] };
        start_offset_days: number;
        end_offset_days: number;
      }
  )[];
  pickup: {
    store_name: string;
    address: string;
    phone: string;
    /** Key 0 is Monday ... 6 is Sunday; null is closed. */
    opening_hours: Record<string, [string, string] | null>;
    instructions: string;
  };
}

export interface PilotProgress {
  phase: 'setup' | 'replay' | 'done';
  /** Replay steps done and total (deliveries, fills, prices, losses, sales, refunds, closes). */
  done: number;
  total: number;
}

export interface PilotLoadOptions {
  /**
   * K-PLT-095: the load instant, UTC ISO. Default: the real clock. Offset 0 of the dataset is its
   * Europe/Paris date (any weekday) and no event is dated after it.
   */
  now?: string;
  /**
   * YYYY-MM-DD (Europe/Paris), any weekday. Offset 0 of the dataset. Default: the Paris date of
   * `now`. Tests may pin it; event times are still clamped to `now`.
   */
  baseDay?: string;
  /**
   * Sets the injectable clock of `kilo` (the `clock` given to `createKilo`) to a UTC instant.
   * The loader moves it to every event time of the dataset; the caller restores it afterwards.
   */
  setClock: (iso: string) => void;
  /** The event store of `kilo`: users are created there (they are not Kilo commands). */
  store: EventStore;
  onProgress?: (p: PilotProgress) => void;
}

export interface PilotLoadResult {
  tickets: number;
  refunds: number;
  closures: number;
  deliveries: number;
  products: number;
  /** Tiles of the dynamic grid computed after the replay (trigger `opening`). */
  gridTiles: number;
  /** Storefront events written from the dataset (K-PLT-117): products, banners, offers, pickup. */
  storefront: { products: number; banners: number; offers: number; pickup: boolean };
  /** Sample online orders written (K-PLT-140). */
  orders: number;
  /** Price proposals left pending (« Prix à valider »): nobody accepts them. */
  pendingPriceReviews: number;
}

/** The app computed something different from the dataset: the first mismatch stops the load. */
export class PilotMismatchError extends Error {
  constructor(
    readonly ref: string,
    readonly field: string,
    readonly expected: number,
    readonly actual: number,
  ) {
    super(
      `pilot dataset mismatch at ${ref}: ${field} expected ${expected}, app computed ${actual}`,
    );
    this.name = 'PilotMismatchError';
  }
}

/* ------------------------------ time helpers ------------------------------ */

const PARIS_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Offset of Europe/Paris from UTC at an instant, in ms. */
function parisOffsetMs(utcMs: number): number {
  const m: Record<string, number> = {};
  for (const p of PARIS_PARTS.formatToParts(new Date(utcMs)))
    if (p.type !== 'literal') m[p.type] = Number(p.value);
  const wall = Date.UTC(m.year!, m.month! - 1, m.day!, m.hour!, m.minute!, m.second!);
  return wall - Math.floor(utcMs / 1000) * 1000;
}

/** UTC ISO instant of a store-local day (YYYY-MM-DD) and time (HH:MM:SS). */
function localToUtc(day: string, time: string): string {
  const [h, mi, s] = time.split(':').map(Number) as [number, number, number];
  const guess = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), h, mi, s);
  const t1 = guess - parisOffsetMs(guess);
  return new Date(guess - parisOffsetMs(t1)).toISOString();
}

/* ------------------------------ validation ------------------------------ */

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}

function microsOf(v: string | number, name: string): number {
  const n = typeof v === 'number' ? v : /^\d+$/.test(v) ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < 0) bad(`${name} must be a non-negative integer of micros`);
  return n;
}

function checkShape(d: PilotDataset): void {
  if (typeof d !== 'object' || d === null) bad('dataset must be an object');
  if (d.schema_version !== 1) bad('unsupported pilot dataset schema_version');
  if (d.kind !== 'bulk' && d.kind !== 'greengrocer') bad('unknown pilot dataset kind');
  for (const k of [
    'users',
    'suppliers',
    'products',
    'supplier_products',
    'containers',
    'deliveries',
    'bin_fills',
    'prices',
    'losses',
    'sales',
    'refunds',
    'closes',
  ] as const)
    if (!Array.isArray(d[k])) bad(`dataset.${k} must be a list`);
  if (typeof d.store !== 'object' || d.store === null) bad('dataset.store is required');
  if (typeof d.price_rules !== 'object' || d.price_rules === null) bad('dataset.price_rules');
}

/* ------------------------------ storefront ------------------------------ */

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;
const hourText = (hhmm: string): string => {
  const [h, m] = hhmm.split(':') as [string, string];
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
};

/** « Lun 14h-19h, Mar-Sam 9h30-19h30, Dim fermé »: consecutive days with equal hours are grouped. */
export function openingHoursText(hours: Record<string, [string, string] | null>): string {
  const groups: { from: number; to: number; text: string }[] = [];
  for (let d = 0; d < 7; d++) {
    const h = hours[String(d)];
    const text = h ? `${hourText(h[0])}-${hourText(h[1])}` : 'fermé';
    const last = groups.at(-1);
    if (last && last.text === text) last.to = d;
    else groups.push({ from: d, to: d, text });
  }
  return groups
    .map((g) =>
      g.from === g.to
        ? `${DAY_NAMES[g.from]} ${g.text}`
        : `${DAY_NAMES[g.from]}-${DAY_NAMES[g.to]} ${g.text}`,
    )
    .join(', ');
}

/**
 * Writes the storefront events of the dataset through the manager commands (published flag,
 * description, featured; offers, then banners that may link to them; pickup info). Banner and
 * offer periods come from day offsets relative to the base day: `end_offset_days` is inclusive,
 * so a period ends at the start of the following Paris day. Category illustrations come from the
 * projection, not from the dataset.
 */
async function loadStorefront(
  kilo: Kilo,
  sf: PilotStorefront,
  ctx: {
    productId: Map<string, Id>;
    dayStart: (offset: number) => string;
    categoryOf: Map<string, string>;
  },
): Promise<PilotLoadResult['storefront']> {
  const pid = (ref: string): Id =>
    ctx.productId.get(ref) ?? bad(`storefront: unknown product ${ref}`);
  const res = { products: 0, banners: 0, offers: 0, pickup: false };
  let rank = 0;
  for (const p of sf.products) {
    await kilo.saveProductOnline({
      productId: pid(p.product),
      published: p.online,
      ...(p.description ? { description: p.description } : {}),
      ...(p.featured ? { featured: true } : {}),
      sortRank: rank++,
    });
    res.products++;
  }
  const productsOf = (categories: string[]): Id[] => {
    const wanted = new Set(categories);
    return [...ctx.productId].flatMap(([ref, id]) => {
      const cat = ctx.categoryOf.get(ref);
      return cat !== undefined && wanted.has(cat) ? [id] : [];
    });
  };
  const offerId = new Map<string, Id>();
  for (const o of sf.offers) {
    const period = {
      validFrom: ctx.dayStart(o.start_offset_days),
      validTo: ctx.dayStart(o.end_offset_days + 1),
    };
    const saved =
      o.type === 'basket'
        ? await kilo.saveOffer({
            kind: 'basket',
            title: o.title,
            description: o.description,
            items: o.items.map((i) => ({ productId: pid(i.product), quantity: i.quantity })),
            priceTtcMicros: o.price_ttc_micros,
            ...period,
          })
        : await kilo.saveOffer({
            kind: 'percent',
            title: o.title,
            description: o.description,
            productIds:
              o.scope.type === 'category'
                ? productsOf(o.scope.categories)
                : o.scope.products.map(pid),
            percentBps: o.discount_bps,
            ...period,
          });
    offerId.set(o.ref, saved.id);
    res.offers++;
  }
  let order = 0;
  for (const b of sf.banners) {
    const t = b.target;
    const link =
      t.type === 'category'
        ? { kind: 'category' as const, targetId: t.category }
        : t.type === 'offer'
          ? {
              kind: 'offer' as const,
              targetId: offerId.get(t.ref) ?? bad(`storefront: unknown offer ${t.ref}`),
            }
          : t.type === 'product'
            ? { kind: 'product' as const, targetId: pid(t.product) }
            : { kind: 'none' as const };
    await kilo.saveBanner({
      title: b.title,
      text: b.subtitle,
      link,
      startsAt: ctx.dayStart(b.start_offset_days),
      endsAt: ctx.dayStart(b.end_offset_days + 1),
      order: order++,
    });
    res.banners++;
  }
  await kilo.savePickupInfo({
    storeName: sf.pickup.store_name,
    address: sf.pickup.address,
    phone: sf.pickup.phone,
    hours: openingHoursText(sf.pickup.opening_hours),
    pickupInstructions: sf.pickup.instructions,
  });
  res.pickup = true;
  return res;
}

/* ------------------------------ sample orders ------------------------------ */

/**
 * First day from `day` on whose opening hours contain the slot (a closed day, or a day that opens
 * later or closes earlier, is passed over).
 */
function openDayFor(day: string, start: string, end: string, hours: OpeningHours): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(day, i);
    const weekday = (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
    const h = hours[String(weekday)];
    if (
      h &&
      minutesOfDay(h[0])! <= minutesOfDay(start)! &&
      minutesOfDay(end)! <= minutesOfDay(h[1])!
    )
      return d;
  }
  return bad(`no open day for the pickup slot ${start}-${end}`);
}

/**
 * Writes `orders.settings` and the sample orders with their statuses. The events are dated at the
 * load instant (the log never goes backwards), so `placed_day` and `placed_time` only order them.
 * Customer placeholders are not read: the till shows these orders without a contact (D1).
 */
async function loadOrders(
  kilo: Kilo,
  orders: PilotOrders,
  ctx: { productId: Map<string, Id>; baseDay: string; nowIso: string },
): Promise<number> {
  const settings = orders.settings.value;
  await kilo.saveOrderSettings(settings);
  const state = await kilo.state();
  const placedKey = (o: PilotOrders['samples'][number]): number =>
    o.placed_day * 100_000 + (minutesOfDay(o.placed_time.slice(0, 5)) ?? 0);
  let written = 0;
  for (const o of [...orders.samples].sort((a, b) => placedKey(a) - placedKey(b))) {
    // As on the storefront, a product without a validated price cannot be ordered: the order is
    // left out (only a cut-down dataset has one).
    const unpriced = o.lines.some((l) => {
      const id = ctx.productId.get(l.product);
      return id !== undefined && !state.currentSnapshot(id, ctx.nowIso);
    });
    if (unpriced) continue;
    written++;
    const lines: OrderLine[] = o.lines.map((l) => {
      const productId = ctx.productId.get(l.product) ?? bad(`${o.ref}: unknown ${l.product}`);
      const snap = state.currentSnapshot(productId, ctx.nowIso);
      if (snap?.unitPriceMicros !== l.list_price_ttc_micros)
        throw new PilotMismatchError(
          o.ref,
          `price of ${l.product}`,
          l.list_price_ttc_micros,
          snap!.unitPriceMicros,
        );
      return {
        productId,
        kind: l.kind,
        quantity: l.quantity,
        priceSnapshot: {
          id: snap!.id,
          unitPriceTtcMicros: l.unit_price_ttc_micros,
          listPriceTtcMicros: l.list_price_ttc_micros,
          vatBps: l.vat_bps,
          label: l.label,
        },
      };
    });
    const total = lines.reduce((sum, line) => {
      const amount = estimateLine(line);
      return amount.ok ? sum + amount.value : bad(`${o.ref}: invalid quantity`);
    }, 0);
    if (total !== o.estimated_total_micros)
      throw new PilotMismatchError(o.ref, 'order total', o.estimated_total_micros, total);
    const day = openDayFor(
      addDays(ctx.baseDay, o.slot_day),
      o.slot_start,
      o.slot_end,
      settings.openingHours,
    );
    const { id } = await kilo.placeTrialOrder({
      number: o.number,
      slot: {
        start: localToUtc(day, `${o.slot_start}:00`),
        end: localToUtc(day, `${o.slot_end}:00`),
      },
      lines,
      estimatedTotalMicros: total,
    });
    if (o.status === 'accepted' || o.status === 'ready') await kilo.acceptOrder(id);
    if (o.status === 'ready') await kilo.markOrderReady(id);
    if (o.status === 'cancelled') {
      if (o.cancelled_by === 'customer') await kilo.cancelTrialOrderByCustomer(id);
      else await kilo.cancelOrder(id, o.cancel_reason ?? 'other');
    }
    // A collected order needs a ticket: the datasets have none.
    if (o.status === 'collected') bad(`${o.ref}: collected sample orders are not supported`);
  }
  return written;
}

/* ------------------------------ loader ------------------------------ */

type Step = { day: number; time: string; order: number; run: () => Promise<void> };

/**
 * Replays `dataset` through the real commands of `kilo`, anchored on `opts.baseDay`.
 * Allowed only on a store with no business events (`store_not_empty` otherwise). The first
 * mismatch between the dataset and what the app computes (ticket total, change, refund amount,
 * Z cash) throws `PilotMismatchError`. A failed load leaves the flag set: the store stays refused
 * for a second load and must be reset by the caller (nothing is ever deleted here).
 */
export async function loadPilotDataset(
  kilo: Kilo,
  dataset: PilotDataset,
  opts: PilotLoadOptions,
): Promise<PilotLoadResult> {
  checkShape(dataset);
  const now = new Date(opts.now ?? Date.now());
  if (Number.isNaN(now.getTime())) bad('now must be an ISO instant');
  const nowIso = now.toISOString();
  const baseDay = opts.baseDay ?? parisDay(nowIso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDay)) bad('baseDay must be YYYY-MM-DD');
  // Nothing is dated in the future: every event time is clamped to `now` (file order is kept).
  const clamp = (iso: string): string => (iso > nowIso ? nowIso : iso);

  const s0 = await kilo.state();
  if (
    s0.trialStore ||
    s0.products.size > 0 ||
    s0.suppliers.size > 0 ||
    s0.supplierProducts.size > 0 ||
    s0.deliveries.size > 0 ||
    s0.lots.size > 0 ||
    s0.containers.size > 0 ||
    s0.snapshots.size > 0 ||
    s0.salesById.size > 0 ||
    s0.closures.size > 0
  )
    throw new KiloError(
      'store_not_empty',
      'a pilot dataset loads only on a store without business events',
    );

  const dayOf = (offset: number): string => addDays(baseDay, offset);
  const at = (offset: number, time: string): void =>
    opts.setClock(clamp(localToUtc(dayOf(offset), time)));
  const first = (
    ds: { day: number; time: string }[],
    fallback: { day: number; time: string },
  ): { day: number; time: string } => ds[0] ?? fallback;
  // Setup happens just before the first event of the dataset.
  const start = first(dataset.deliveries, { day: -28, time: '06:00:00' });
  at(start.day, '05:00:00');
  const progress = (p: PilotProgress): void => opts.onProgress?.(p);
  progress({ phase: 'setup', done: 0, total: 0 });

  // -- flag first: the trial store is flagged (and journaled in the JET) before any data --
  await kilo.setSetting(TRIAL_STORE_KEY, `pilot:${dataset.kind}:${dataset.seed}`);

  // -- store setup --
  const st = dataset.store;
  await kilo.setSetting(STORE_SETTING_KEYS.name, st.name);
  await kilo.setSetting(STORE_SETTING_KEYS.address, st.address);
  await kilo.setSetting(STORE_SETTING_KEYS.siret, st.siret);
  await kilo.setSetting(STORE_SETTING_KEYS.vatNumber, st.vat_number);
  await kilo.setSetting(STORE_SETTING_KEYS.footer, st.receipt_footer);
  await kilo.setSetting(STORE_SETTING_KEYS.vatMention, st.vat_mention);
  await kilo.setSetting(STORE_SETTING_KEYS.returnsNotice, st.returns_notice);
  await kilo.setSetting(STORE_SETTING_KEYS.softwareMention, st.software_mention);

  // -- users (not Kilo commands: written on the event store) --
  const userId = new Map<string, Id>();
  const existing = await listUsers(opts.store);
  for (const u of dataset.users) {
    const have = existing.find((e) => e.name.trim().toLowerCase() === u.name.trim().toLowerCase());
    if (have) {
      userId.set(u.ref, have.id);
      continue;
    }
    const made = await createUser(opts.store, {
      name: u.name,
      role: u.role,
      pin: u.pin,
      actor: 'system',
    });
    userId.set(u.ref, made.id);
  }

  // -- price rules: the store rule now, category rules once their products exist --
  const pr = dataset.price_rules;
  await kilo.savePriceRule({
    level: 'store',
    targetMarginBps: pr.store.target_margin_bps,
    floorMarginBps: pr.store.floor_margin_bps,
    stepMicros: pr.store.step_micros,
  });

  // -- catalogue --
  const supplierId = new Map<string, Id>();
  for (const s of dataset.suppliers) {
    const made = await kilo.createSupplier({
      name: s.name,
      siret: s.siret,
      leadTimeDays: s.lead_time_days,
    });
    supplierId.set(s.ref, made.id);
  }
  const productId = new Map<string, Id>();
  for (const p of dataset.products) {
    const made = await kilo.createProduct({
      name: p.name,
      category: p.category,
      kind: p.kind,
      saleUnit: p.sale_unit,
      vatBps: p.vat_bps,
      allergens: p.allergens,
      defaultOrigin: p.default_origin,
      dlcKind: p.dlc_kind,
      lossBps: p.loss_bps,
      ...(p.item_code ? { itemCode: p.item_code } : {}),
    });
    productId.set(p.ref, made.id);
    if (p.low_stock_threshold != null)
      await kilo.saveLowStockThreshold(made.id, p.low_stock_threshold);
  }
  for (const [category, r] of Object.entries(pr.categories)) {
    await kilo.savePriceRule({
      level: 'category',
      targetId: category,
      targetMarginBps: r.target_margin_bps,
      floorMarginBps: r.floor_margin_bps,
      stepMicros: r.step_micros,
    });
  }
  const spId = new Map<string, Id>();
  for (const sp of dataset.supplier_products) {
    const sup = supplierId.get(sp.supplier);
    const prod = productId.get(sp.product);
    if (!sup || !prod) bad(`supplier product ${sp.ref} refers to an unknown supplier or product`);
    const made = await kilo.createSupplierProduct({
      supplierId: sup,
      productId: prod,
      supplierCode: sp.supplier_code,
      gtin: sp.gtin,
      packSizeGrams: sp.pack_size_grams,
      packSizeUnits: sp.pack_size_units,
      purchasePriceHtMicros: microsOf(sp.purchase_price_ht_micros, `${sp.ref}.purchase_price`),
    });
    spId.set(sp.ref, made.id);
  }
  const containerId = new Map<string, Id>();
  for (const c of dataset.containers) {
    const made = await kilo.createContainer({
      code: c.code,
      label: c.label,
      tareGrams: c.tare_grams,
    });
    containerId.set(c.ref, made.id);
  }

  // Derived bins (K-POS-034): a dataset without containers (the greengrocer) still gets a few
  // bins, on its first weighed products, so the « Bacs de vrac » sections are not empty.
  const derivedBinProducts = new Map<string, Id>(); // product ref -> container id, filled once
  const derivedBinFilled = new Set<string>();
  if (dataset.containers.length === 0) {
    const sold = dataset.products.filter((p) => p.sale_unit === 'kg').slice(0, DERIVED_BINS);
    for (const [i, p] of sold.entries()) {
      const made = await kilo.createContainer({
        code: `BAC-${String(i + 1).padStart(3, '0')}`,
        label: `Bac ${p.name}`,
        tareGrams: DERIVED_BIN_TARE_GRAMS,
      });
      derivedBinProducts.set(p.ref, made.id);
    }
  }

  // -- chronological replay --
  const lotOfLine = new Map<string, Id>();
  const proposalOf = new Map<string, { id: Id; priceTtcMicros: number }>(); // open, per product ref
  const productRefById = new Map<Id, string>();
  for (const [ref, id] of productId) productRefById.set(id, ref);
  const saleIds = new Map<string, { id: Id; lineIds: (Id | null)[] }>();
  const out: PilotLoadResult = {
    tickets: 0,
    refunds: 0,
    closures: 0,
    deliveries: 0,
    products: dataset.products.length,
    gridTiles: 0,
    storefront: { products: 0, banners: 0, offers: 0, pickup: false },
    orders: 0,
    pendingPriceReviews: proposalOf.size,
  };

  const steps: Step[] = [];
  for (const dl of dataset.deliveries)
    steps.push({
      day: dl.day,
      time: dl.time,
      order: 0,
      run: async () => {
        const sup = supplierId.get(dl.supplier);
        if (!sup) bad(`delivery ${dl.ref}: unknown supplier ${dl.supplier}`);
        const delivery = await kilo.openDelivery({
          supplierId: sup,
          number: dl.number,
          date: clamp(localToUtc(dayOf(dl.day), dl.time)),
        });
        for (const l of dl.lines) {
          const sp = spId.get(l.supplier_product);
          if (!sp) bad(`delivery line ${l.ref}: unknown supplier product`);
          await kilo.addLine(delivery.id, {
            supplierProductId: sp,
            packCount: l.pack_count,
            netWeightGrams: l.net_weight_grams,
            netUnits: l.net_units,
            priceMicros: microsOf(l.price_micros, `${l.ref}.price`),
            lotNumber: l.lot_number,
            expiry: l.expiry_day === null ? null : dayOf(l.expiry_day),
            expiryKind: l.expiry_kind,
            origin: l.origin,
          });
        }
        const res = await kilo.validateDelivery(delivery.id);
        if (!res.ok)
          bad(
            `delivery ${dl.ref} refused: ${res.errors.map((e) => `${e.code}@${e.field ?? '-'}`).join(', ')}`,
          );
        const lots = res.events.filter((e) => e.type === 'lot.created');
        if (lots.length !== dl.lines.length)
          bad(`delivery ${dl.ref}: ${lots.length} lots for ${dl.lines.length} lines`);
        dl.lines.forEach((l, i) => {
          const ev = lots[i];
          if (ev && ev.type === 'lot.created') lotOfLine.set(l.ref, ev.payload.lot.id);
        });
        for (const l of dl.lines) {
          const bin = derivedBinProducts.get(l.product);
          const lot = lotOfLine.get(l.ref);
          if (!bin || !lot || derivedBinFilled.has(l.product)) continue;
          derivedBinFilled.add(l.product);
          await kilo.fillContainer({ containerId: bin, lotId: lot, qty: DERIVED_BIN_FILL_GRAMS });
        }
        for (const e of res.events)
          if (e.type === 'price.proposed') {
            const ref = productRefById.get(e.payload.productId);
            if (ref)
              proposalOf.set(ref, {
                id: e.payload.proposalId,
                priceTtcMicros: e.payload.priceTtcMicros as number,
              });
          }
        out.deliveries++;
      },
    });
  for (const f of dataset.bin_fills)
    steps.push({
      day: f.day,
      time: f.time,
      order: 1,
      run: async () => {
        const c = containerId.get(f.container);
        const lot = lotOfLine.get(f.lot_line);
        if (!c || !lot) bad(`bin fill: unknown container ${f.container} or line ${f.lot_line}`);
        await kilo.fillContainer({ containerId: c, lotId: lot, qty: f.quantity_grams });
      },
    });
  for (const p of dataset.prices)
    steps.push({
      day: p.day,
      time: p.time,
      order: 2,
      run: async () => {
        const open = proposalOf.get(p.product);
        if (!open)
          // Not expressible by the commands: there is no manual price command without a proposal.
          bad(`price of ${p.product} at day ${p.day} ${p.time}: no open proposal (${p.reason})`);
        proposalOf.delete(p.product);
        if (open.priceTtcMicros === p.price_ttc_micros) await kilo.acceptProposal(open.id);
        else await kilo.adjustProposal(open.id, p.price_ttc_micros);
      },
    });
  for (const l of dataset.losses)
    steps.push({
      day: l.day,
      time: l.time,
      order: 3,
      run: async () => {
        const lot = lotOfLine.get(l.lot_line);
        if (!lot) bad(`loss: unknown line ${l.lot_line}`);
        await kilo.recordLoss({ lotId: lot, qty: l.quantity, reason: l.reason });
      },
    });
  for (const t of dataset.sales)
    steps.push({
      day: t.day,
      time: t.time,
      order: 4,
      run: async () => {
        const cashierId = userId.get(t.cashier);
        const lines: DraftLine[] = t.lines.map((l) => {
          const pid = productId.get(l.product);
          if (!pid) bad(`ticket ${t.ref}: unknown product ${l.product}`);
          return l.kind === 'weight'
            ? { kind: 'weight', productId: pid, grossGrams: l.gross_grams, tareGrams: l.tare_grams }
            : { kind: 'unit', productId: pid, quantityMilli: l.quantity_milli };
        });
        const res = await kilo.completeSale({
          lines,
          payments: t.payments.map((p) => ({ method: p.method, amountMicros: p.amount_micros })),
          ...(cashierId ? { cashierId } : {}),
        });
        if (res.sale.totalMicros !== t.expected_total_micros)
          throw new PilotMismatchError(
            t.ref,
            'total',
            t.expected_total_micros,
            res.sale.totalMicros,
          );
        const change = res.sale.changeMicros ?? 0;
        if (change !== t.expected_change_micros)
          throw new PilotMismatchError(t.ref, 'change', t.expected_change_micros, change);
        saleIds.set(t.ref, { id: res.sale.id, lineIds: res.lineIds });
        out.tickets++;
      },
    });
  for (const r of dataset.refunds)
    steps.push({
      day: r.day,
      time: r.time,
      order: 5,
      run: async () => {
        const sale = saleIds.get(r.ticket);
        if (!sale) bad(`refund ${r.ref}: unknown ticket ${r.ticket}`);
        const lines = r.lines.map((l) => {
          const saleLineId = sale.lineIds[l.line_index];
          if (!saleLineId) bad(`refund ${r.ref}: no line ${l.line_index}`);
          return { saleLineId, quantity: l.quantity };
        });
        const res = await kilo.refund(sale.id, lines, r.method);
        const total =
          res.event.type === 'sale.refunded' ? (res.event.payload.totalMicros as number) : -1;
        if (total !== r.expected_amount_micros)
          throw new PilotMismatchError(r.ref, 'refund amount', r.expected_amount_micros, total);
        out.refunds++;
      },
    });
  for (const c of dataset.closes)
    steps.push({
      day: c.day,
      time: c.time,
      order: 6,
      run: async () => {
        const res = await kilo.closeDay(
          c.counted_cash_micros,
          c.opening_float_micros,
          dayOf(c.day),
        );
        if (res.z.cashExpectedMicros !== c.counted_cash_micros)
          throw new PilotMismatchError(
            `Z ${dayOf(c.day)}`,
            'cash',
            c.counted_cash_micros,
            res.z.cashExpectedMicros,
          );
        out.closures++;
      },
    });

  // Stable sort: ties keep the dataset order within a list; across lists the order above applies.
  const indexed = steps.map((s, i) => ({ s, i }));
  indexed.sort(
    (a, b) =>
      a.s.day - b.s.day ||
      (a.s.time < b.s.time ? -1 : a.s.time > b.s.time ? 1 : 0) ||
      a.s.order - b.s.order ||
      a.i - b.i,
  );
  const total = indexed.length;
  let done = 0;
  let lastClock = '';
  progress({ phase: 'replay', done, total });
  for (const { s } of indexed) {
    at(s.day, s.time);
    lastClock = clamp(localToUtc(dayOf(s.day), s.time));
    await s.run();
    done++;
    if (done % 100 === 0 || done === total) progress({ phase: 'replay', done, total });
  }
  // The dynamic zone is computed once at the opening, so the register shows it at first sight.
  opts.setClock(nowIso > lastClock ? nowIso : lastClock);
  if (dataset.storefront)
    out.storefront = await loadStorefront(kilo, dataset.storefront, {
      productId,
      // Periods are payload data, not event times: they are not clamped to `now`.
      dayStart: (offset) => localToUtc(dayOf(offset), '00:00:00'),
      categoryOf: new Map(dataset.products.map((p) => [p.ref, p.category])),
    });
  if (dataset.orders)
    out.orders = await loadOrders(kilo, dataset.orders, { productId, baseDay, nowIso });
  const grid = await kilo.recomputeGrid('opening');
  out.gridTiles = grid.payload.tiles.length;
  // Proposals left open are the pending reviews (day 0 has no price entry on purpose).
  out.pendingPriceReviews = proposalOf.size;
  progress({ phase: 'done', done, total });
  return out;
}
