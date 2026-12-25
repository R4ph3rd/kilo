import {
  allocateFefo,
  bps,
  computeRefund,
  computeTicket,
  extractVat,
  fromBigInt,
  micros,
  labelPriceGrams,
  orderLabelCharge,
  paidLineTotals,
  priceLine,
  refundUnits,
  type EventDraft,
  type DiscountSpec,
  type DraftLine,
  type Id,
  type KiloEvent,
  type LineInput,
  type LotStock,
  type OrderPriceRef,
  pickupContext,
  projectOrders,
  type PaymentMethod,
  type PriceSnapshot,
  type PricedLine,
  type Sale,
  type SaleDiscount,
  type SaleLine,
  type TicketDraft,
  type TicketTotals,
  type UserRole,
  type VatBreakdownLine,
  type Signer,
  type ZTotals,
  addToGrandTotals,
  canonicalClosure,
  canonicalRefund,
  canonicalTicket,
  type EventPayloads,
  lateZAllowed,
  signRecord,
  storeSetup,
} from '@kilo/core';
import { can, type Action } from '../users/roles.js';
import type { EventStore } from '../event-store.js';
import type { DraftStore } from '../drafts.js';
import { businessDayAt, computeDayZ, lastClosedDay, oldestUnclosedDay } from './day.js';
import { parisDay } from './dates.js';
import { KiloError } from './errors.js';
import { labelDraftsForPrice } from './label-queue.js';
import { createOrderQueries } from './order-queries.js';
import { assertAboveFloor } from './price-commands.js';
import { floorOverflows, referenceCost } from './pricing.js';
import { dayKey, type KiloState } from './state.js';

export interface PosDeps {
  command<T>(fn: (s: KiloState) => Promise<T>): Promise<T>;
  emit(drafts: EventDraft[]): Promise<KiloEvent[]>;
  store: EventStore;
  makeId: () => Id;
  actor: string;
  clock: () => string;
  deviceId: string;
  role: (s: KiloState) => UserRole | null;
  /** FISCAL: signs the Z when present. */
  signer?: Signer;
}

export interface RefundRequest {
  saleLineId: Id;
  /** Milli-units (unit lines), net grams (weighed lines), 1 (free and label price lines). */
  quantity: number;
  /** Put the goods back to the lots they were drawn from. Default false (no restock). */
  restock?: boolean;
}

export interface CompleteSaleResult {
  sale: Sale;
  events: KiloEvent[];
  /** Sale line id per draft line index, `null` for cancelled lines. */
  lineIds: (Id | null)[];
}

export interface RecoveredTicket {
  /** The new open ticket (new id, `recoveredFrom` set), lines pinned to their old snapshots. */
  draft: TicketDraft;
  recoveredFrom: Id;
  /** Products whose current price differs from the kept snapshot. */
  priceChangedProductIds: Id[];
  /** Online order the ticket was collecting; `draft.order` is set while it is still ready. */
  orderId?: Id;
  event: KiloEvent;
}

export interface CloseDayResult {
  event: KiloEvent;
  day: string;
  z: ZTotals;
  countedCashMicros: number;
  /** Counted minus expected cash. */
  cashGapMicros: number;
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'cheque'];

interface PricedDraft {
  lines: SaleLine[];
  priced: PricedLine[];
  cancelled: Set<number>;
  totals: TicketTotals;
  discounts: SaleDiscount[];
}

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}

function nonNegInt(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0)
    bad(`${name} must be a non-negative integer`);
  return v;
}

/** EAN-13 of a scanned label line: absent, or exactly 13 digits. */
function scannedEan(v: unknown, i: number): string | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || !/^\d{13}$/.test(v)) bad(`line ${i}: ean13 must be 13 digits`);
  return v;
}

/** Print record of a scanned label, only when it was printed for this product. */
function printedLabel(state: KiloState, ean: string, productId: string) {
  const rec = state.printedByEan.get(ean);
  return rec && state.printJobs.get(rec.jobId)?.productId === productId ? rec : null;
}

function badOrderPrice(i: number, why: string): never {
  throw new KiloError('order_price_invalid', `line ${i}: ${why}`);
}

/** The reference copy of `orderPrice` (known fields only), or a refusal. */
function orderPriceOf(v: unknown, i: number): OrderPriceRef {
  const o = v as Partial<OrderPriceRef> | null;
  if (
    !o ||
    typeof o.orderId !== 'string' ||
    typeof o.snapshotId !== 'string' ||
    !Number.isSafeInteger(o.unitPriceTtcMicros) ||
    (o.unitPriceTtcMicros as number) < 0
  )
    badOrderPrice(i, 'malformed orderPrice');
  return {
    orderId: o.orderId as string,
    unitPriceTtcMicros: o.unitPriceTtcMicros as number,
    snapshotId: o.snapshotId as string,
  };
}

/**
 * FISCAL (placeholder M9-9): an order price is accepted only for a line that comes from a READY
 * order: same product and kind, available, the order's own frozen price and snapshot, not more
 * pieces than ordered, one weighed line per order line, and never charged on an earlier sale.
 * `used` counts what the ticket already took per order and product.
 */
function assertOrderLine(
  state: KiloState,
  ref: OrderPriceRef,
  line: { kind: 'unit' | 'weight'; productId: string; quantityMilli?: number },
  used: Map<string, number>,
  i: number,
): void {
  const order = projectOrders(state.orders).find((o) => o.id === ref.orderId);
  if (!order) badOrderPrice(i, 'unknown order');
  if (order.status !== 'ready') badOrderPrice(i, `order is ${order.status}, not ready`);
  const at = order.lines.findIndex((l) => l.productId === line.productId && l.kind === line.kind);
  if (at < 0) badOrderPrice(i, 'product is not in the order');
  if (order.unavailableLineIndexes.includes(at)) badOrderPrice(i, 'line is unavailable');
  const frozen = order.lines[at]!.priceSnapshot;
  if (ref.unitPriceTtcMicros !== frozen.unitPriceTtcMicros || ref.snapshotId !== frozen.id)
    badOrderPrice(i, 'price differs from the order');
  const key = `${ref.orderId}|${line.productId}`;
  const taken = (used.get(key) ?? 0) + (line.kind === 'unit' ? (line.quantityMilli ?? 0) : 1);
  if (taken > (line.kind === 'unit' ? order.lines[at]!.quantity : 1))
    badOrderPrice(i, 'more than ordered');
  used.set(key, taken);
  for (const rec of state.salesById.values()) {
    if (
      rec.sale.lines.some(
        (l) => l.orderPrice?.orderId === ref.orderId && l.productId === line.productId,
      )
    )
      badOrderPrice(i, 'order price already charged on another ticket');
  }
}

/**
 * Prices every line of a draft from frozen snapshots and computes the ticket totals.
 * `checkOrders` false (recording an abandoned ticket) keeps the order price shown to the cashier
 * without re-checking the order: recording an abandonment must never fail.
 */
export function priceDraft(
  state: KiloState,
  draft: TicketDraft,
  nowIso: string,
  checkPayments = true,
  checkOrders = true,
): PricedDraft {
  if (!draft || !Array.isArray(draft.lines)) bad('draft.lines is required');
  const checkLabel = (d: { label?: unknown } | null | undefined): void => {
    if (d && d.label !== undefined && (typeof d.label !== 'string' || d.label.length > 40))
      bad('discount label must be a string of at most 40 characters');
  };
  checkLabel(draft.discount);
  const cancelled = new Set(draft.cancelledLineIndexes ?? []);
  const snapshotFor = (productId: string, pinned: string | undefined): PriceSnapshot => {
    const snap = pinned ? state.snapshots.get(pinned) : state.currentSnapshot(productId, nowIso);
    if (!snap || snap.productId !== productId)
      throw new KiloError('no_price', `no price snapshot for product ${productId}`);
    return snap;
  };
  const product = (id: string) => {
    const p = state.products.get(id);
    if (!p) throw new KiloError('not_found', `product ${id}`);
    return p;
  };
  const lines: SaleLine[] = [];
  const priced: PricedLine[] = [];
  const usedOrderLines = new Map<string, number>();
  /**
   * Price of a unit or weighed line. With `orderPrice`, the order's frozen price applies when it
   * is strictly lower than the current one (D3); otherwise the current price is charged and no
   * order price is recorded.
   */
  /** The checked reference of a line's `orderPrice`. A label counts as the order's weighing. */
  const orderRef = (
    l: Exclude<TicketDraft['lines'][number], { kind: 'free' }>,
    productId: string,
    i: number,
  ): OrderPriceRef => {
    const ref = orderPriceOf(l.orderPrice, i);
    if (checkOrders && !cancelled.has(i)) {
      assertOrderLine(
        state,
        ref,
        {
          kind: l.kind === 'unit' ? 'unit' : 'weight',
          productId,
          ...(l.kind === 'unit' ? { quantityMilli: l.quantityMilli } : {}),
        },
        usedOrderLines,
        i,
      );
    }
    return ref;
  };
  const linePrice = (
    l: Extract<TicketDraft['lines'][number], { kind: 'unit' | 'weight' | 'label_weight' }>,
    productId: string,
    i: number,
  ): { unitPriceMicros: number; snapshotId: string; orderPrice?: OrderPriceRef } => {
    if (l.orderPrice === undefined) {
      const snap = snapshotFor(productId, l.snapshotId);
      return { unitPriceMicros: snap.unitPriceMicros, snapshotId: snap.id };
    }
    const ref = orderRef(l, productId, i);
    const current = state.currentSnapshot(productId, nowIso);
    if (current && current.unitPriceMicros <= ref.unitPriceTtcMicros)
      return { unitPriceMicros: current.unitPriceMicros, snapshotId: current.id };
    return {
      unitPriceMicros: ref.unitPriceTtcMicros,
      snapshotId: ref.snapshotId,
      orderPrice: ref,
    };
  };
  draft.lines.forEach((l, i) => {
    if (!l || typeof l !== 'object') bad(`line ${i} is invalid`);
    checkLabel(l.discount);
    const disc = l.discount ? { discount: l.discount } : {};
    let input: LineInput;
    let snapshotId: string;
    let productId: string;
    let labelKg: { grams: number | null } | null = null;
    let labelEan: string | undefined;
    let manualWeight = false;
    // Printed price in the print records of the scanned label, when it is found there.
    let printedPrice: number | null = null;
    let amountOnLabel: number | null = null;
    let orderPrice: OrderPriceRef | undefined;
    // Price label charged per kg at the order price: grams derived from this amount.
    let derivedFrom: number | null = null;
    // Current price per kg of a label line, to tell an outdated label from an order price.
    let currentKg: number | null = null;
    switch (l.kind) {
      case 'unit': {
        const p = product(l.productId);
        const price = linePrice(l, p.id, i);
        orderPrice = price.orderPrice;
        input = {
          kind: 'unit',
          productId: p.id,
          quantityMilli: l.quantityMilli,
          unitPriceMicros: price.unitPriceMicros,
          vatBps: p.vatBps,
          ...disc,
        };
        snapshotId = price.snapshotId;
        productId = p.id;
        break;
      }
      case 'weight': {
        const p = product(l.productId);
        const price = linePrice(l, p.id, i);
        orderPrice = price.orderPrice;
        let tare = l.tareGrams;
        if (tare === undefined && l.containerId) {
          const c = state.containers.get(l.containerId);
          if (!c) throw new KiloError('not_found', `container ${l.containerId}`);
          tare = c.container.tareGrams ?? 0;
        }
        if (
          l.weightSource !== undefined &&
          l.weightSource !== 'scale' &&
          l.weightSource !== 'manual'
        )
          bad(`line ${i}: invalid weightSource`);
        if (l.weightSource === 'manual' && !state.trialStore)
          throw new KiloError(
            'manual_weight_refused',
            `line ${i}: a weight typed by hand is only allowed in a trial store`,
          );
        manualWeight = l.weightSource === 'manual';
        input = {
          kind: 'weight',
          productId: p.id,
          grossGrams: l.grossGrams,
          tareGrams: tare ?? 0,
          pricePerKgMicros: price.unitPriceMicros,
          vatBps: p.vatBps,
          ...disc,
        };
        snapshotId = price.snapshotId;
        productId = p.id;
        break;
      }
      case 'label_weight': {
        const p = product(l.productId);
        const price = linePrice(l, p.id, i);
        orderPrice = price.orderPrice;
        currentKg = state.currentSnapshot(p.id, nowIso)?.unitPriceMicros ?? null;
        labelEan = scannedEan(l.ean13, i);
        if (labelEan) printedPrice = printedLabel(state, labelEan, p.id)?.priceToPayMicros ?? null;
        input = {
          kind: 'label_weight',
          productId: p.id,
          grams: l.grams,
          pricePerKgMicros: price.unitPriceMicros,
          vatBps: p.vatBps,
          ...disc,
        };
        snapshotId = price.snapshotId;
        productId = p.id;
        break;
      }
      case 'label_price': {
        const p = product(l.productId);
        const snap = state.currentSnapshot(p.id, nowIso);
        labelEan = scannedEan(l.ean13, i);
        const printed = labelEan ? printedLabel(state, labelEan, p.id) : null;
        const ref = l.orderPrice === undefined ? null : orderRef(l, p.id, i);
        currentKg = snap?.unitPriceMicros ?? null;
        const charge =
          ref && p.saleUnit === 'kg'
            ? orderLabelCharge(
                printed && snap ? { grams: printed.netGrams } : { amountMicros: l.amountMicros },
                ref.unitPriceTtcMicros,
                currentKg,
              )
            : null;
        if (ref && charge) {
          orderPrice = ref;
          if (charge.derived) derivedFrom = l.amountMicros;
          else amountOnLabel = l.amountMicros;
          input = {
            kind: 'label_weight',
            productId: p.id,
            grams: charge.grams,
            pricePerKgMicros: ref.unitPriceTtcMicros,
            vatBps: p.vatBps,
            ...disc,
          };
          snapshotId = ref.snapshotId;
          productId = p.id;
          break;
        }
        if (printed && snap && p.saleUnit === 'kg') {
          // Found in the print records: charged at the current price for the printed net weight.
          amountOnLabel = l.amountMicros;
          input = {
            kind: 'label_weight',
            productId: p.id,
            grams: printed.netGrams,
            pricePerKgMicros: snap.unitPriceMicros,
            vatBps: p.vatBps,
            ...disc,
          };
          snapshotId = snap.id;
          productId = p.id;
          break;
        }
        input = {
          kind: 'label_price',
          productId: p.id,
          amountMicros: l.amountMicros,
          vatBps: p.vatBps,
          ...disc,
        };
        snapshotId = snap?.id ?? 'label';
        productId = p.id;
        if (p.saleUnit === 'kg') {
          // Stock estimate from the label amount, not a scale reading (invariant 4).
          labelKg = { grams: labelPriceGrams(l.amountMicros, snap?.unitPriceMicros ?? null) };
        }
        break;
      }
      case 'free': {
        if (typeof l.categoryId !== 'string' || l.categoryId === '') bad('categoryId is required');
        input = {
          kind: 'free',
          categoryId: l.categoryId,
          amountMicros: l.amountMicros,
          vatBps: l.vatBps,
          ...disc,
        };
        snapshotId = 'free';
        productId = `category:${l.categoryId}`;
        break;
      }
      default:
        return bad(`line ${i}: unknown kind`);
    }
    const r = priceLine(input);
    if (!r.ok) throw new KiloError('ticket_error', `line ${i}: ${r.error}`, r.error);
    const pl = r.value;
    priced.push(pl);
    const weighed = pl.kind === 'weight' || pl.kind === 'label_weight';
    const amountOnly = pl.kind === 'free' || pl.kind === 'label_price';
    const line: SaleLine = {
      id: '',
      productId,
      unit: weighed || labelKg ? 'kg' : 'piece',
      quantity: (labelKg
        ? (labelKg.grams ?? 0)
        : amountOnly
          ? 1000
          : (pl.quantity as number)) as SaleLine['quantity'],
      unitPriceMicros: amountOnly ? pl.grossTotalMicros : (pl.unitPriceMicros as never),
      priceSnapshotId: snapshotId,
      vatBps: pl.vatBps,
      totalMicros: pl.totalMicros,
      allocations: [],
      kind: pl.kind,
    };
    if (derivedFrom !== null) {
      line.quantityDerived = true;
      line.labelAmountMicros = derivedFrom;
    } else if (weighed) {
      line.grossGrams = pl.grossGrams as never;
      line.tareGrams = pl.tareGrams as never;
      if (pl.kind === 'weight') line.weightSource = manualWeight ? 'manual' : 'scale';
    }
    if (pl.discountMicros > 0) line.discountMicros = pl.discountMicros;
    if (labelEan) {
      line.ean13 = labelEan;
      const shown = amountOnLabel ?? printedPrice;
      // An order price is not a label price change: compare with the current price.
      let expected: number = pl.grossTotalMicros;
      if (orderPrice && currentKg !== null) {
        const r2 = priceLine({ ...input, pricePerKgMicros: currentKg } as LineInput);
        if (r2.ok) expected = r2.value.grossTotalMicros;
      }
      if (shown !== null && shown !== expected) line.labelPriceOutdated = true;
    }
    if (labelKg) {
      if (labelKg.grams === null) line.stockFlag = 'no_price_snapshot';
      else line.quantityDerived = true;
    }
    if (pl.kind === 'free') line.categoryId = pl.categoryId as string;
    if (orderPrice) line.orderPrice = orderPrice;
    lines.push(line);
  });
  const t = computeTicket({
    lines: priced,
    cancelledLineIndexes: [...cancelled],
    ...(draft.discount ? { discount: draft.discount } : {}),
    ...(checkPayments ? { payments: draft.payments ?? [] } : {}),
  });
  if (!t.ok) throw new KiloError('ticket_error', t.error, t.error);
  const discounts: SaleDiscount[] = [];
  draft.lines.forEach((l, i) => {
    const d = l.discount;
    const pl = priced[i] as PricedLine;
    if (cancelled.has(i) || !d || pl.discountMicros <= 0) return;
    discounts.push({
      scope: 'line',
      lineId: String(i),
      type: d.type,
      ...(d.label ? { label: d.label } : {}),
      ...(d.type === 'percent' ? { bps: bps(d.bps) } : {}),
      amountMicros: pl.discountMicros,
    });
  });
  if (draft.discount && t.value.discountMicros > 0) {
    discounts.push({
      scope: 'ticket',
      type: draft.discount.type,
      ...(draft.discount.label ? { label: draft.discount.label } : {}),
      ...(draft.discount.type === 'percent' ? { bps: bps(draft.discount.bps) } : {}),
      amountMicros: t.value.discountMicros,
    });
  }
  return { lines, priced, cancelled, totals: t.value, discounts };
}

/** The known fields of a discount only, for the event payload. */
function discountRecord(d: NonNullable<DiscountSpec>): NonNullable<DiscountSpec> {
  const label = d.label ? { label: d.label } : {};
  return d.type === 'percent'
    ? { type: 'percent', bps: d.bps, ...label }
    : { type: 'amount', amountMicros: d.amountMicros, ...label };
}

/** FISCAL: cancelled lines and discounts of an abandoned ticket (additive payload fields). */
function abandonedMarks(
  draft: TicketDraft,
  cancelled: Set<number>,
): Pick<
  EventPayloads['sale.abandoned'],
  'cancelledLineIndexes' | 'lineDiscounts' | 'ticketDiscount'
> {
  const indexes = [...cancelled]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < draft.lines.length)
    .sort((a, b) => a - b);
  const lineDiscounts = draft.lines.flatMap((l, lineIndex) =>
    l.discount ? [{ lineIndex, discount: discountRecord(l.discount) }] : [],
  );
  return {
    ...(indexes.length ? { cancelledLineIndexes: indexes } : {}),
    ...(lineDiscounts.length ? { lineDiscounts } : {}),
    ...(draft.discount ? { ticketDiscount: discountRecord(draft.discount) } : {}),
  };
}

/**
 * The online order a ticket was collecting: its pickup context, else the order price of a line.
 * Undefined when there is none or the id is unusable (recording an abandonment never fails).
 */
function draftOrderId(draft: TicketDraft): Id | undefined {
  let id: unknown = draft.order?.orderId;
  if (id === undefined)
    for (const l of draft.lines)
      if (l.kind !== 'free' && l.orderPrice) {
        id = l.orderPrice.orderId;
        break;
      }
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : undefined;
}

/** Lots of a product with their theoretical stock, minus what the ticket already drew. */
function lotStocks(state: KiloState, productId: Id, consumed: Map<Id, number>): LotStock[] {
  const out: LotStock[] = [];
  for (const lotId of state.lotsByProduct.get(productId) ?? []) {
    const lot = state.lots.get(lotId);
    if (!lot) continue;
    out.push({
      lotId,
      expiry: lot.expiry,
      receivedAt: lot.receivedAt,
      available: (state.stockByLot.get(lotId) ?? 0) - (consumed.get(lotId) ?? 0),
      lastFilledAt: state.lastFillByLot.get(lotId) ?? null,
    });
  }
  return out;
}

function isCalendarDay(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

export function createPosCommands(deps: PosDeps) {
  const { command, emit, store, makeId, actor, clock, deviceId } = deps;

  function need(s: KiloState, action: Action): void {
    const role = deps.role(s);
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  function requireStoreName(s: KiloState): void {
    if (!storeSetup(Object.fromEntries(s.settings)).complete)
      throw new KiloError('store_not_configured', 'the store name must be set before selling');
  }

  async function abandon(
    s: KiloState,
    draft: TicketDraft,
    reason: string | null,
    openedAt?: string,
  ): Promise<KiloEvent | null> {
    need(s, 'sell');
    if (!draft || !Array.isArray(draft.lines) || draft.lines.length === 0) return null;
    // One outcome per ticket id: a second abandon writes nothing and returns the first event.
    if (draft.id !== undefined) {
      const prior = s.abandonedByTicket.get(draft.id);
      if (prior) return prior;
      // R3-F1: an id that was already sold has its outcome; writing nothing, returns null.
      if (s.salesById.has(draft.id)) return null;
    }
    const now = clock();
    // FISCAL: a recovered ticket is priced and dated at the time it was opened, while that day
    // is still open; otherwise it goes on the current business day at the recovery time.
    // The event's own write time stays the append time (hash chain order is untouched).
    let pricedAt = now;
    let businessDay = businessDayAt(s, deviceId, now);
    // R3-F6: instants are compared as parsed values, never as strings. An empty or
    // unparsable openedAt is not recorded and the ticket falls back to the recovery time.
    const openedMs = openedAt === undefined ? Number.NaN : Date.parse(openedAt);
    const usableOpenedAt = Number.isFinite(openedMs) && openedAt !== undefined && openedAt !== '';
    if (usableOpenedAt && openedMs <= Date.parse(now)) {
      const iso = new Date(openedMs).toISOString();
      const day = parisDay(iso);
      // R3-F2: never before the last closed day of the device (closures stay in order).
      const last = lastClosedDay(s, deviceId);
      if (!s.closures.has(dayKey(deviceId, day)) && (last === null || day > last)) {
        pricedAt = iso;
        businessDay = day;
      }
    }
    let pd: PricedDraft;
    try {
      pd = priceDraft(s, draft, pricedAt, false, false);
    } catch (err) {
      // No snapshot in force at the opening time: fall back to the recovery time and day.
      if (pricedAt === now) throw err;
      businessDay = businessDayAt(s, deviceId, now);
      pd = priceDraft(s, draft, now, false, false);
    }
    pd.lines.forEach((l) => (l.id = makeId()));
    const orderId = draftOrderId(draft);
    const [e] = await emit([
      {
        type: 'sale.abandoned',
        actor,
        payload: {
          ticketId: draft.id ?? makeId(),
          deviceId,
          businessDay,
          cashierId: draft.cashierId ?? actor,
          lines: pd.lines,
          totalMicros: pd.totals.totalMicros,
          reason,
          ...(usableOpenedAt ? { openedAt } : {}),
          ...abandonedMarks(draft, pd.cancelled),
          ...(orderId ? { orderId } : {}),
        },
      },
    ]);
    return e as KiloEvent;
  }

  return {
    /**
     * Prices the draft from frozen snapshots, allocates stock (FEFO, bin: latest fill first)
     * and appends `sale.completed` plus one `stock.moved` per allocation, in one appendMany.
     */
    completeSale(draft: TicketDraft): Promise<CompleteSaleResult> {
      return command(async (s) => {
        need(s, 'sell');
        requireStoreName(s);
        const now = clock();
        const pd = priceDraft(s, draft, now);
        if (pd.priced.length === pd.cancelled.size) throw new KiloError('empty_ticket', 'no line');
        // A draft id is the ticket id: it lets recovery tell a sold ticket from a lost one.
        const saleId = draft.id ?? makeId();
        if (s.salesById.has(saleId))
          throw new KiloError('duplicate_ticket', `ticket ${saleId} is already sold`);
        if (s.abandonedByTicket.has(saleId))
          throw new KiloError('duplicate_ticket', `ticket ${saleId} is already abandoned`);
        const consumed = new Map<Id, number>();
        const moves: EventDraft[] = [];
        const active: SaleLine[] = [];
        const cancelledLines: SaleLine[] = [];
        const lineIds: (Id | null)[] = [];
        pd.lines.forEach((line, i) => {
          line.id = makeId();
          if (pd.cancelled.has(i)) {
            cancelledLines.push(line);
            lineIds.push(null);
            return;
          }
          lineIds.push(line.id);
          active.push(line);
          if (line.kind === 'free') return;
          const product = s.products.get(line.productId);
          if (!product || line.quantity <= 0) return;
          const lots = lotStocks(s, product.id, consumed);
          const a = allocateFefo({
            quantity: line.quantity,
            lots,
            fromBulkBin: product.kind === 'bulk',
          });
          if (!a.ok) return; // product without any lot: sold unallocated
          line.allocations = a.value.allocations;
          for (const al of a.value.allocations) {
            consumed.set(al.lotId, (consumed.get(al.lotId) ?? 0) + al.quantity);
            moves.push({
              type: 'stock.moved',
              actor,
              payload: {
                lotId: al.lotId,
                productId: product.id,
                quantity: -al.quantity as never,
                reason: 'sale',
                refId: saleId,
              },
            });
          }
        });
        // line discounts refer to the sale line id rather than the draft index
        const discounts = pd.discounts.map((d) =>
          d.scope === 'line' ? { ...d, lineId: pd.lines[Number(d.lineId)]!.id } : d,
        );
        const businessDay = businessDayAt(s, deviceId, now);
        const sale: Sale = {
          id: saleId,
          at: now,
          lines: active,
          totalMicros: pd.totals.totalMicros,
          payments: (draft.payments ?? []).map((p) => ({
            method: p.method,
            amountMicros: micros(p.amountMicros),
          })),
          ticketNumber: (s.ticketCounter.get(deviceId) ?? 0) + 1,
          deviceId,
          businessDay,
          cancelledLines,
          discounts,
          vat: pd.totals.vat,
          changeMicros: pd.totals.changeMicros,
          cashierId: draft.cashierId ?? actor,
        };
        for (const p of sale.payments)
          if (!PAYMENT_METHODS.includes(p.method)) bad(`payment method ${p.method} not offered`);
        // FISCAL: with a signer, the ticket carries the perpetual net grand total after it and a
        // signature chained to the previous ticket or refund of the device.
        let signed: Sale = sale;
        if (deps.signer) {
          const prevSignature = s.lastTicketSignature.get(deviceId) ?? '';
          const grandTotalMicros = micros((s.netByDevice.get(deviceId) ?? 0) + sale.totalMicros);
          const body: Sale = { ...sale, grandTotalMicros };
          signed = {
            ...body,
            prevSignature,
            signature: await signRecord(deps.signer, canonicalTicket(body), prevSignature),
          };
        }
        const events = await emit([
          { type: 'sale.completed', actor, payload: { sale: signed } },
          ...moves,
        ]);
        return { sale: signed, events, lineIds };
      });
    },

    /** FISCAL: a ticket abandoned with lines is recorded. Returns null when it has no line. */
    abandonTicket(draft: TicketDraft, reason: string | null = null): Promise<KiloEvent | null> {
      return command((s) => abandon(s, draft, reason));
    },

    /**
     * FISCAL: records the open ticket left by a previous session (crash, reload) as
     * `sale.abandoned` with reason `interrupted`, then empties the slot. Idempotent: the
     * ticket id is the key, so a ticket already abandoned or sold writes nothing, and a
     * crash between the write and the clear cannot produce a second event.
     * Returns the event, or null when nothing was written.
     */
    recoverOpenTicket(
      drafts: Pick<DraftStore, 'loadOpen' | 'clearOpen'>,
    ): Promise<KiloEvent | null> {
      return command(async (s) => {
        const open = await drafts.loadOpen();
        if (!open) return null;
        const id = open.id;
        const done = s.salesById.has(id) || s.abandonedByTicket.has(id);
        const e = done
          ? null
          : await abandon(s, { ...open.draft, id }, 'interrupted', open.openedAt);
        await drafts.clearOpen();
        return e;
      });
    },

    /**
     * FISCAL (placeholder, NF525 treatment to confirm): takes the abandoned ticket back into a NEW
     * open ticket. Appends `sale.recovered` (the abandonment stays in history; neither is a sale).
     * Only the latest abandoned ticket of this register on the current business day can be
     * recovered, once (`not_recoverable`, `already_recovered`). Lines keep the price snapshots
     * they had (invariant 3, `snapshotId` pinned); products whose price changed since are listed
     * in `priceChangedProductIds` so the UI can flag them. Cancelled lines stay cancelled and line
     * and ticket discounts are reapplied (abandonments written before K-POS-036 carry neither, so
     * their lines all come back active and undiscounted). When `drafts` is given the new
     * ticket is saved as the open ticket first (a non-empty slot refuses with
     * `open_ticket_conflict`, and then nothing is written). A ticket that was collecting an
     * online order gets its pickup context back (`draft.order`) while that order is still ready;
     * weighed products left out before are to be skipped again.
     */
    recoverAbandonedTicket(
      abandonedTicketId: Id,
      drafts?: Pick<DraftStore, 'saveOpen'>,
    ): Promise<RecoveredTicket> {
      return command(async (s) => {
        need(s, 'sell');
        requireStoreName(s);
        const first = s.abandonedByTicket.get(abandonedTicketId);
        if (!first) throw new KiloError('not_found', `abandoned ticket ${abandonedTicketId}`);
        if (s.recoveredByTicket.has(abandonedTicketId))
          throw new KiloError('already_recovered', `ticket ${abandonedTicketId} was recovered`);
        const p = first.payload as EventPayloads['sale.abandoned'];
        const now = clock();
        const day = businessDayAt(s, deviceId, now);
        const list = s.abandonedByDay.get(dayKey(deviceId, day)) ?? [];
        if (
          p.deviceId !== deviceId ||
          p.businessDay !== day ||
          list[list.length - 1]?.ticketId !== abandonedTicketId
        )
          throw new KiloError(
            'not_recoverable',
            'only the latest abandoned ticket of this register on the current business day can be recovered',
          );
        const lines: DraftLine[] = p.lines.map((l): DraftLine => {
          const snapshotId = l.priceSnapshotId;
          // A price label charged at an order price was recorded per kg: rebuild what was scanned.
          if (l.labelAmountMicros !== undefined)
            return {
              kind: 'label_price',
              productId: l.productId,
              amountMicros: l.labelAmountMicros,
              ...(l.ean13 ? { ean13: l.ean13 } : {}),
              ...(l.orderPrice ? { orderPrice: l.orderPrice } : {}),
            };
          switch (l.kind) {
            case 'weight':
              return {
                kind: 'weight',
                productId: l.productId,
                grossGrams: l.grossGrams ?? l.quantity,
                ...(l.tareGrams !== undefined ? { tareGrams: l.tareGrams } : {}),
                ...(l.weightSource ? { weightSource: l.weightSource } : {}),
                snapshotId,
                ...(l.orderPrice ? { orderPrice: l.orderPrice } : {}),
              };
            case 'label_weight':
              return {
                kind: 'label_weight',
                productId: l.productId,
                grams: l.grossGrams ?? l.quantity,
                snapshotId,
                ...(l.ean13 ? { ean13: l.ean13 } : {}),
                ...(l.orderPrice ? { orderPrice: l.orderPrice } : {}),
              };
            case 'label_price':
              return {
                kind: 'label_price',
                productId: l.productId,
                amountMicros: l.unitPriceMicros,
                ...(l.ean13 ? { ean13: l.ean13 } : {}),
              };
            case 'free':
              return {
                kind: 'free',
                categoryId: l.categoryId ?? l.productId.replace(/^category:/, ''),
                amountMicros: l.unitPriceMicros,
                vatBps: l.vatBps,
              };
            default:
              return {
                kind: 'unit',
                productId: l.productId,
                quantityMilli: l.quantity,
                snapshotId,
                ...(l.orderPrice ? { orderPrice: l.orderPrice } : {}),
              };
          }
        });
        for (const { lineIndex, discount } of p.lineDiscounts ?? []) {
          const line = lines[lineIndex];
          if (line) line.discount = discount;
        }
        const cancelled = new Set(p.cancelledLineIndexes ?? []);
        const changed = new Set<Id>();
        for (const [i, l] of p.lines.entries()) {
          if (cancelled.has(i)) continue;
          if (l.kind === 'free' || l.priceSnapshotId === 'label' || l.priceSnapshotId === 'free')
            continue;
          const cur = s.currentSnapshot(l.productId, now);
          const kept = s.snapshots.get(l.priceSnapshotId);
          if (cur && cur.unitPriceMicros !== kept?.unitPriceMicros) changed.add(l.productId);
        }
        const orders = createOrderQueries(s, { now: () => now });
        const till =
          p.orderId && orders.order(p.orderId)?.status === 'ready'
            ? orders.orderTillDraft(p.orderId)
            : null;
        const ticketId = makeId();
        const draft: TicketDraft = {
          id: ticketId,
          lines,
          recoveredFrom: abandonedTicketId,
          ...(cancelled.size ? { cancelledLineIndexes: [...cancelled] } : {}),
          ...(p.ticketDiscount ? { discount: p.ticketDiscount } : {}),
          ...(p.cashierId ? { cashierId: p.cashierId } : {}),
          ...(till ? { order: pickupContext(till) } : {}),
        };
        if (drafts) await drafts.saveOpen(draft);
        const [event] = await emit([
          {
            type: 'sale.recovered',
            actor,
            payload: {
              abandonedTicketId,
              ticketId,
              deviceId,
              businessDay: day,
              priceChangedProductIds: [...changed].sort(),
            },
          },
        ]);
        return {
          draft,
          recoveredFrom: abandonedTicketId,
          priceChangedProductIds: [...changed].sort(),
          ...(p.orderId ? { orderId: p.orderId } : {}),
          event: event as KiloEvent,
        };
      });
    },

    /**
     * Refund of earlier sale lines. Validated by core against sold quantities and earlier
     * refunds. No restock unless a line asks for it (`restock: true`): then `stock.moved`
     * (reason `return`) goes back to the lots the goods were drawn from.
     */
    refund(
      saleId: Id,
      lines: RefundRequest[],
      method: PaymentMethod,
    ): Promise<{ event: KiloEvent; events: KiloEvent[] }> {
      return command(async (s) => {
        need(s, 'refund');
        if (!PAYMENT_METHODS.includes(method)) bad('refund method must be cash, card or cheque');
        const rec = s.salesById.get(saleId);
        if (!rec) throw new KiloError('not_found', `sale ${saleId}`);
        const sale = rec.sale;
        const paid = paidLineTotals(sale.lines, sale.vat ?? []);
        const sold = sale.lines.map((l, i) => ({
          saleLineId: l.id,
          quantity: refundUnits(l),
          paidTotalMicros: paid[i] as number,
        }));
        const earlierRecs = s.refundsBySale.get(saleId) ?? [];
        const earlier = earlierRecs.flatMap((r) => r.lines);
        const r = computeRefund(sold, earlier, lines);
        if (!r.ok) throw new KiloError('refund_error', r.error, r.error);
        const refundId = makeId();
        // VAT: group line amounts per rate, then extract.
        const perRate = new Map<number, bigint>();
        for (const rl of r.value.lines) {
          const sl = sale.lines.find((l) => l.id === rl.saleLineId) as SaleLine;
          perRate.set(sl.vatBps, (perRate.get(sl.vatBps) ?? 0n) + BigInt(rl.amountMicros));
        }
        const vat: VatBreakdownLine[] = [...perRate.keys()]
          .sort((a, b) => a - b)
          .map((rate) => {
            const ttc = perRate.get(rate) as bigint;
            const x = extractVat(ttc, rate);
            return {
              vatBps: bps(rate),
              baseHtMicros: fromBigInt(x.ht),
              vatMicros: fromBigInt(x.vat),
              ttcMicros: fromBigInt(ttc),
            };
          });
        const moves: EventDraft[] = [];
        const restocked: Id[] = [];
        for (const req of lines) {
          if (!req.restock) continue;
          const sl = sale.lines.find((l) => l.id === req.saleLineId) as SaleLine;
          if (sl.allocations.length === 0) continue;
          restocked.push(sl.id);
          const total = sl.allocations.reduce((a, x) => a + x.quantity, 0);
          const units = refundUnits(sl);
          const toAlloc = (u: number) => Math.floor((u * total) / units);
          const earlierUnits = earlierRecs
            .filter((e) => e.restocked?.includes(sl.id))
            .flatMap((e) => e.lines)
            .filter((x) => x.saleLineId === sl.id)
            .reduce((a, x) => a + x.quantity, 0);
          // The goods returned are the last ones drawn: a window at the end of the allocations.
          const end = total - toAlloc(earlierUnits);
          const start = total - toAlloc(earlierUnits + req.quantity);
          let cursor = 0;
          for (const al of sl.allocations) {
            const lo = Math.max(start, cursor);
            const hi = Math.min(end, cursor + al.quantity);
            cursor += al.quantity;
            if (hi > lo)
              moves.push({
                type: 'stock.moved',
                actor,
                payload: {
                  lotId: al.lotId,
                  productId: sl.productId,
                  quantity: (hi - lo) as never,
                  reason: 'return',
                  refId: refundId,
                },
              });
          }
        }
        const refundBody: EventPayloads['sale.refunded'] = {
          refundId,
          saleId,
          lines: r.value.lines as never,
          totalMicros: r.value.totalMicros,
          method,
          vat,
          businessDay: businessDayAt(s, deviceId, clock()),
          deviceId,
          ...(restocked.length ? { restocked } : {}),
        };
        // FISCAL: same ticket chain as completeSale; the grand total is the net after the refund.
        let refundPayload = refundBody;
        if (deps.signer) {
          const prevSignature = s.lastTicketSignature.get(deviceId) ?? '';
          const withTotal = {
            ...refundBody,
            grandTotalMicros: micros((s.netByDevice.get(deviceId) ?? 0) - r.value.totalMicros),
          };
          refundPayload = {
            ...withTotal,
            prevSignature,
            signature: await signRecord(deps.signer, canonicalRefund(withTotal), prevSignature),
          };
        }
        const events = await emit([
          { type: 'sale.refunded', actor, payload: refundPayload },
          ...moves,
        ]);
        return { event: events[0] as KiloEvent, events };
      });
    },

    openDrawer(reason: 'sale' | 'manual'): Promise<KiloEvent> {
      return command(async (s) => {
        need(s, 'drawer');
        if (reason !== 'sale' && reason !== 'manual') bad('invalid reason');
        const [e] = await emit([{ type: 'cash.drawer_opened', actor, payload: { reason } }]);
        return e as KiloEvent;
      });
    },

    /** Manager only: a manual price, as `price.proposed` then `price.validated` (origin manual). */
    setManualPrice(
      productId: Id,
      priceTtcMicros: number,
      opts?: { costMicros?: number },
    ): Promise<PriceSnapshot> {
      return command(async (s) => {
        need(s, 'price.validate');
        if (!s.products.has(productId)) throw new KiloError('not_found', `product ${productId}`);
        if (!Number.isSafeInteger(priceTtcMicros) || priceTtcMicros <= 0)
          bad('priceTtcMicros must be a positive integer');
        if (priceTtcMicros % 10_000 !== 0) bad('priceTtcMicros must be in whole cents');
        // Same floor as every other save. The cost is the parcel cost when the caller passes one
        // (per sale unit, loss and approach included), else the last known cost of the product.
        if (opts?.costMicros !== undefined) {
          const c = opts.costMicros;
          if (typeof c !== 'number' || !Number.isSafeInteger(c) || c <= 0)
            bad('costMicros must be a positive integer');
          if (floorOverflows(s, productId, c)) bad('costMicros is too large');
        }
        const knownCost = opts?.costMicros ?? referenceCost(s, productId) ?? 0;
        assertAboveFloor(s, productId, knownCost, priceTtcMicros);
        const proposalId = makeId();
        const snapshotId = makeId();
        const at = clock();
        await emit([
          {
            type: 'price.proposed',
            actor,
            payload: {
              proposalId,
              productId,
              costMicros: micros(knownCost),
              priceTtcMicros: micros(priceTtcMicros),
              unitPriceMicros: micros(priceTtcMicros),
              origin: 'manual',
            },
          },
          {
            type: 'price.validated',
            actor,
            payload: { proposalId, snapshotId, productId, validFrom: at },
          },
          ...labelDraftsForPrice(s, productId, snapshotId, actor, makeId),
        ]);
        return s.snapshots.get(snapshotId) as PriceSnapshot;
      });
    },

    /**
     * FISCAL: Z closing. One `day.closed` per device and business day, with the core Z totals,
     * the counted cash, the gap and the chain head hash. `day` defaults to the current business
     * day; a second Z for the same day is rejected.
     */
    closeDay(
      countedCashMicros: number,
      openingFloatMicros: number,
      day?: string,
    ): Promise<CloseDayResult> {
      return command(async (s) => {
        need(s, 'day.close');
        nonNegInt(countedCashMicros, 'countedCashMicros');
        nonNegInt(openingFloatMicros, 'openingFloatMicros');
        const now = clock();
        const current = businessDayAt(s, deviceId, now);
        const oldest = oldestUnclosedDay(s, deviceId, now);
        const target = day ?? oldest;
        if (!isCalendarDay(target)) bad('day must be a real date, YYYY-MM-DD');
        // FISCAL: refuse a day after today's Paris calendar date (not after the business day,
        // which may already be ahead of the calendar once a Z has closed today).
        const today = parisDay(now);
        if (target > today)
          bad(`day ${target} is after today ${today}; the next Z is due on ${target}`);
        if (s.closures.has(dayKey(deviceId, target)))
          throw new KiloError('day_already_closed', `day ${target} already closed`);
        if (target > oldest)
          throw new KiloError(
            'earlier_day_unclosed',
            `day ${oldest} has unclosed activity and must be closed first`,
          );
        // FISCAL: a Z belongs to its business month; refused once that month (or year) is closed.
        const closedPeriods: string[] = [];
        for (const rec of s.periodClosures.values())
          if (rec.deviceId === deviceId) closedPeriods.push(rec.period);
        if ('error' in lateZAllowed(closedPeriods, target))
          throw new KiloError(
            'month_already_closed',
            `day ${target} belongs to ${target.slice(0, 7)}, which is already closed`,
          );
        const key = dayKey(deviceId, target);
        const last = s.lastClosedDay.get(deviceId);
        const active =
          (s.salesByDay.get(key)?.length ?? 0) +
          (s.refundsByDay.get(key)?.length ?? 0) +
          (s.abandonedByDay.get(key)?.length ?? 0);
        // An earlier day with no activity is not a business day to close. The current business
        // day with no activity stays allowed (empty Z at the end of a day with no sale).
        if (active === 0 && target < current)
          throw new KiloError('day_empty', `day ${target} has no activity`);
        // Nothing happened since the Z of today: this would be a second Z for the same day.
        if (day === undefined && active === 0 && last !== undefined && last >= parisDay(now))
          throw new KiloError('day_already_closed', `day ${last} already closed`);
        const z = computeDayZ(s, deviceId, target, openingFloatMicros);
        const gap = countedCashMicros - z.cashExpectedMicros;
        const head = await store.head();
        // FISCAL: perpetual grand totals after this Z, then the signature chained to the
        // previous closure signature of the device (day, month or year).
        const grand = addToGrandTotals(s.grandByDevice.get(deviceId), {
          salesCount: z.salesCount,
          refundsCount: z.refundsCount,
          salesTotalMicros: z.salesTotalMicros,
          refundsTotalMicros: z.refundsTotalMicros,
        });
        const body = {
          day: target,
          salesCount: z.salesCount,
          totalMicros: z.salesTotalMicros,
          headHash: head.hash,
          z,
          countedCashMicros: micros(countedCashMicros),
          cashGapMicros: micros(gap),
          deviceId,
          grand,
        };
        let signing: { signature: string; prevSignature: string } | undefined;
        if (deps.signer) {
          const prevSignature = s.lastClosureSignature.get(deviceId) ?? '';
          signing = {
            signature: await signRecord(deps.signer, canonicalClosure('day', body), prevSignature),
            prevSignature,
          };
        }
        const [event] = await emit([
          {
            type: 'day.closed',
            actor,
            payload: { ...body, ...signing },
          },
        ]);
        return {
          event: event as KiloEvent,
          day: target,
          z,
          countedCashMicros,
          cashGapMicros: gap,
        };
      });
    },
  };
}
