import {
  POS_DISCOUNT_PRESETS_KEY,
  decodeBagTares,
  type BagTares,
  decodeDiscountPresets,
  type DiscountPreset,
  priceLine,
  divRound,
  paidLineTotals,
  realMarginPpm,
  refundUnits,
  type EffectiveRule,
  type ContainerFill,
  type LabelKind,
  type LabelTemplateConfig,
  type DlcKind,
  type Id,
  type Lot,
  type PriceSnapshot,
  type Product,
  type Sale,
  type SaleUnit,
  type SettingValue,
  type StoreSetup,
  storeSetup as coreStoreSetup,
  defaultLegalMentions,
  type ZTotals,
} from '@kilo/core';
import { daysBetween, isoWeek, parisDay } from './dates.js';
import {
  approachBps,
  effectiveRule as effectiveRuleOf,
  floorMinimum,
  latestProposalId,
  proposalStatus,
  proposalView,
  referenceCost,
  type ProposalStatus,
  type ProposalView,
} from './pricing.js';
import { KiloError } from './errors.js';
import { createStorefrontQueries } from './storefront-queries.js';
import { createOrderQueries } from './order-queries.js';
import {
  computeGrid,
  dynamicParamsOf,
  stockFlagOf,
  type GridResult,
  type StockFlag,
} from './grid.js';
import { businessDayAt, computeDayZ, oldestUnclosedDay } from './day.js';
import {
  activeTemplate,
  effectiveSnapshotId,
  jobKind,
  jobStatus,
  orderedJobs,
  PENDING_PRICE_REASON,
  type LabelJobStatus,
} from './label-queue.js';
import {
  dayKey,
  type KiloState,
  type PrintRecord,
  type RefundRecord,
  type SaleRecord,
  type OpeningPending,
} from './state.js';
import { importedSalesHistoryOf, type ImportedSalesHistory } from './sales-history.js';
import { duplicateCodes } from './codes.js';
import { deliveryIssues, openingConflicts } from './issues.js';

/** One row of the print queue. */
/** An abandoned ticket that can be taken back (see `recoverAbandonedTicket`). */
export interface RecoverableTicket {
  ticketId: Id;
  businessDay: string;
  /** `interrupted` (crash or reload), or the reason given when the cashier abandoned it. */
  reason: string | null;
  /** Active lines only: cancelled ones are not counted. */
  lineCount: number;
  totalMicros: number;
  openedAt?: string;
  abandonedAt: string;
  /** Online order the ticket was collecting, and its number when the order is known. */
  orderId?: Id;
  orderNumber?: string;
}

export interface PrintQueueItem {
  id: Id;
  kind: LabelKind;
  productId: Id;
  productName: string;
  lotId: Id | null;
  templateId: Id;
  /** Snapshot the label prints with (binding, else the job's own). `pending` while unpriced. */
  priceSnapshotId: Id;
  copies: number;
  netGrams: number | null;
  status: LabelJobStatus;
  /** "prix à valider" for a blocked job, else null. */
  reason: string | null;
  queuedAt: string | null;
  /** Number of prints and reprints so far. */
  printCount: number;
  /** Source job of a reprint queued after a price change, else null. */
  reprintOf: Id | null;
}

/** The print record of a scanned price-embedded label (K-PRC-017). */
export interface PrintedLabelInfo {
  ean13: string;
  jobId: Id;
  /** Snapshot the label was printed with, null when unknown. */
  snapshotId: Id | null;
  /** Price per kg TTC printed on the label, null when unknown. */
  unitPriceMicros: number | null;
  netGrams: number;
  /** Price to pay TTC printed on the label. */
  priceToPayMicros: number;
  /** When the label was first printed (ISO UTC). */
  printedAt: string;
  /** Price to pay today for the same net weight, null when the product has no current price. */
  currentPriceToPayMicros: number | null;
  /** True when the printed price differs from the current one (what `labelPriceOutdated` flags). */
  outdated: boolean;
}

export interface RegisterFilter {
  productId?: Id;
  supplierId?: Id;
  /** Case-insensitive substring of the lot number. */
  lotNumber?: string;
  /** YYYY-MM-DD, inclusive (reception day). */
  from?: string;
  to?: string;
}

export interface RegisterRow {
  lotId: Id;
  receivedAt: string;
  deliveryId: Id | null;
  deliveryNoteNumber: string | null;
  supplierId: Id | null;
  supplierName: string;
  productId: Id;
  productName: string;
  saleUnit: SaleUnit;
  lotNumber: string;
  internalLot: boolean;
  expiry: string | null;
  expiryKind: DlcKind;
  origin: string | null;
  /** Received quantity: grams for kg products, milli-units for piece products. */
  quantity: number;
}

export interface LotTrace {
  lot: Lot;
  productName: string;
  supplierName: string;
  closedAt: string | null;
  fills: { fill: ContainerFill; containerCode: string }[];
  sales: { saleId: Id; lineId: Id; at: string; quantity: number }[];
  losses: { at: string; quantity: number; reason: string | null }[];
  /** Inventory corrections and returns, signed. */
  adjustments: { at: string; reason: string; quantity: number }[];
  totals: { received: number; sold: number; lost: number };
  remaining: number;
  /** Bins that currently hold this lot, with the quantity estimated left in the bin. */
  inBins: { containerId: Id; code: string; quantity: number }[];
}

export interface SaleTrace {
  productId: Id;
  day: string;
  unallocatedQuantity: number;
  lots: {
    lotId: Id;
    lotNumber: string;
    supplierId: Id | null;
    supplierName: string;
    quantity: number;
    lines: number;
  }[];
}

export interface DlcAlert {
  lotId: Id;
  productId: Id;
  productName: string;
  lotNumber: string;
  expiry: string;
  expiryKind: DlcKind;
  /** Negative when already past. */
  daysLeft: number;
  remaining: number;
}

export interface ProductStock {
  productId: Id;
  productName: string;
  saleUnit: SaleUnit;
  quantity: number;
  lots: { lotId: Id; lotNumber: string; quantity: number }[];
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function lotContext(state: KiloState, lot: Lot) {
  const sp = state.supplierProducts.get(lot.supplierProductId);
  const delivery = lot.deliveryId ? state.deliveries.get(lot.deliveryId) : undefined;
  const supplierId = delivery?.delivery.supplierId ?? sp?.supplierId ?? null;
  const supplier = supplierId ? state.suppliers.get(supplierId) : undefined;
  return { delivery, supplierId, supplierName: supplier?.name ?? '' };
}

export interface QueryContext {
  /** Chain id of this device (default device of the POS queries). */
  deviceId: string;
  /** Current time, UTC ISO 8601. */
  now: () => string;
}

export type ProductStockState = 'ok' | 'low' | 'out';

export interface TicketView {
  sale: Sale;
  deviceId: string;
  businessDay: string;
  refunds: RefundRecord[];
}

export interface RefundableLine {
  saleLineId: Id;
  productId: Id;
  kind: string | null;
  /** Sold quantity in refund units (milli-units, net grams, or 1). */
  soldQuantity: number;
  refundedQuantity: number;
  remainingQuantity: number;
  /** Paid for the line after line and ticket discounts. */
  paidTotalMicros: number;
  remainingPaidMicros: number;
  /** The sold line had no price snapshot (label-price line left unallocated): shown as a marker. */
  stockFlag?: 'no_price_snapshot';
}

export interface CatalogueItem {
  product: Product;
  price: PriceSnapshot | null;
  /** Theoretical stock: grams or milli-units. */
  stockQuantity: number;
  stockState: ProductStockState;
}

export interface CostPoint {
  at: string;
  proposalId: Id;
  /** Unit cost, micro-EUR per kg or unit (0 never appears: unknown costs are left out). */
  costMicros: number;
  status: ProposalStatus;
  origin: string;
  deliveryId: Id | null;
}

export interface PricePoint {
  snapshotId: Id;
  /** Start of validity (`price.validated` validFrom). */
  at: string;
  priceTtcMicros: number;
  costMicros: number;
  origin: string;
  /** Real margin of the price on its cost, ppm; null when the cost is unknown. */
  realMarginPpm: number | null;
}

export interface WeekMargin {
  /** ISO week, Europe/Paris: `YYYY-Www`. */
  week: string;
  /** Net of refunds, excl. VAT, micro-EUR. */
  revenueHtMicros: number;
  costMicros: number;
  marginMicros: number;
  /** Real margin = margin / revenue excl. VAT, in ppm (half-even); null without revenue. */
  marginPpm: number | null;
  /** Net quantity sold: grams or milli-units. */
  quantity: number;
  /** Lines left out: no snapshot in force, no known cost, or a free or label-price line. */
  skippedLines: number;
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export type OpeningToComplete = OpeningPending & {
  productName: string;
  saleUnit: SaleUnit;
  /** Kind of date to ask for. */
  dlcKind: DlcKind;
};

export function createQueries(
  state: KiloState,
  ctx: QueryContext = { deviceId: 'local', now: () => new Date().toISOString() },
) {
  /** Opening stock of packaged products waiting for lot and DLC/DDM, oldest first. */
  function openingStockToComplete(): OpeningToComplete[] {
    return [...state.openingPending.values()]
      .filter((p) => !state.openingResolved.has(p.pendingId))
      .map((p) => {
        const product = state.products.get(p.productId);
        return {
          ...p,
          productName: product?.name ?? '',
          saleUnit: product?.saleUnit ?? 'piece',
          dlcKind: p.expiryKind ?? product?.dlcKind ?? 'DLC',
        };
      })
      .sort((a, b) => cmp(a.productName, b.productName) || cmp(a.pendingId, b.pendingId));
  }

  /** Products whose allergens are not given (imported from a file that did not say), by name. */
  function productsWithoutAllergens(): Product[] {
    return [...state.products.values()]
      .filter((p) => p.allergensUnknown === true)
      .sort((a, b) => cmp(a.name, b.name) || cmp(a.id, b.id));
  }

  /** FISCAL: imported history of the former till, per month and product. Not Kilo tickets. */
  function importedSalesHistory(range: { from?: string; to?: string } = {}): ImportedSalesHistory {
    return importedSalesHistoryOf(state, range);
  }

  function register(filter: RegisterFilter = {}): RegisterRow[] {
    const needle = filter.lotNumber?.toLowerCase();
    const rows: RegisterRow[] = [];
    for (const lot of state.lots.values()) {
      if (filter.productId && lot.productId !== filter.productId) continue;
      if (needle && !lot.lotNumber.toLowerCase().includes(needle)) continue;
      const day = parisDay(lot.receivedAt);
      if (filter.from && day < filter.from) continue;
      if (filter.to && day > filter.to) continue;
      const ctx = lotContext(state, lot);
      if (filter.supplierId && ctx.supplierId !== filter.supplierId) continue;
      const product = state.products.get(lot.productId);
      rows.push({
        lotId: lot.id,
        receivedAt: lot.receivedAt,
        deliveryId: lot.deliveryId,
        deliveryNoteNumber: ctx.delivery?.delivery.deliveryNoteNumber ?? null,
        supplierId: ctx.supplierId,
        supplierName: ctx.supplierName,
        productId: lot.productId,
        productName: product?.name ?? '',
        saleUnit: product?.saleUnit ?? 'kg',
        lotNumber: lot.lotNumber,
        internalLot: lot.internal,
        expiry: lot.expiry,
        expiryKind: lot.expiryKind,
        origin: lot.origin,
        quantity: state.receivedByLot.get(lot.id) ?? 0,
      });
    }
    return rows.sort((a, b) => cmp(a.receivedAt, b.receivedAt) || cmp(a.lotId, b.lotId));
  }

  /** Downward trace from a lot, using the lotId index (no log scan). */
  function traceLot(lotId: Id): LotTrace | null {
    const lot = state.lots.get(lotId);
    if (!lot) return null;
    const ctx = lotContext(state, lot);
    const entries = state.lotIndex.get(lotId) ?? [];
    const fills: LotTrace['fills'] = [];
    const sales: LotTrace['sales'] = [];
    const losses: LotTrace['losses'] = [];
    const adjustments: LotTrace['adjustments'] = [];
    let sold = 0;
    let lost = 0;
    let filledTotal = 0;
    for (const e of entries) {
      if (e.kind === 'fill') {
        fills.push({
          fill: e.fill,
          containerCode: state.containers.get(e.fill.containerId)?.container.qrCode ?? '',
        });
        filledTotal += e.fill.quantityGrams;
      } else if (e.kind === 'sale') {
        sales.push({ saleId: e.saleId, lineId: e.lineId, at: e.at, quantity: e.quantity });
        sold += e.quantity;
      } else if (e.reason === 'loss') {
        losses.push({ at: e.at, quantity: -e.quantity, reason: e.note });
        lost += -e.quantity;
      } else if (e.reason === 'inventory' || e.reason === 'return') {
        adjustments.push({ at: e.at, reason: e.reason, quantity: e.quantity });
      }
    }
    const remaining = state.stockByLot.get(lotId) ?? 0;
    const inBins: LotTrace['inBins'] = [];
    for (const c of state.containers.values()) {
      if (c.currentLotId !== lotId) continue;
      inBins.push({
        containerId: c.container.id,
        code: c.container.qrCode,
        quantity: Math.max(0, Math.min(remaining, filledTotal - sold - lost)),
      });
    }
    return {
      lot,
      productName: state.products.get(lot.productId)?.name ?? '',
      supplierName: ctx.supplierName,
      closedAt: state.lotClosedAt.get(lotId) ?? null,
      fills,
      sales,
      losses,
      adjustments,
      totals: { received: state.receivedByLot.get(lotId) ?? 0, sold, lost },
      remaining,
      inBins,
    };
  }

  /** Upward trace: lots and suppliers behind a product sold on a day (Europe/Paris). */
  function traceSale(productId: Id, day: string): SaleTrace {
    const list = state.salesByProductDay.get(`${productId}|${day}`) ?? [];
    const byLot = new Map<Id, SaleTrace['lots'][number]>();
    let unallocated = 0;
    for (const s of list) {
      if (s.lotId === null) {
        unallocated += s.quantity;
        continue;
      }
      let r = byLot.get(s.lotId);
      if (!r) {
        const lot = state.lots.get(s.lotId);
        const ctx = lot ? lotContext(state, lot) : null;
        r = {
          lotId: s.lotId,
          lotNumber: lot?.lotNumber ?? '',
          supplierId: ctx?.supplierId ?? null,
          supplierName: ctx?.supplierName ?? '',
          quantity: 0,
          lines: 0,
        };
        byLot.set(s.lotId, r);
      }
      r.quantity += s.quantity;
      r.lines++;
    }
    return {
      productId,
      day,
      unallocatedQuantity: unallocated,
      lots: [...byLot.values()].sort((a, b) => cmp(a.lotId, b.lotId)),
    };
  }

  /** Lots with stock left whose expiry is at most `thresholdDays` away (or past). */
  function dlcAlerts(today: string, thresholdDays = 3): DlcAlert[] {
    const out: DlcAlert[] = [];
    for (const lot of state.lots.values()) {
      if (!lot.expiry) continue;
      const remaining = state.stockByLot.get(lot.id) ?? 0;
      if (remaining <= 0) continue;
      const daysLeft = daysBetween(today, lot.expiry);
      if (daysLeft > thresholdDays) continue;
      out.push({
        lotId: lot.id,
        productId: lot.productId,
        productName: state.products.get(lot.productId)?.name ?? '',
        lotNumber: lot.lotNumber,
        expiry: lot.expiry,
        expiryKind: lot.expiryKind,
        daysLeft,
        remaining,
      });
    }
    return out.sort((a, b) => a.daysLeft - b.daysLeft || cmp(a.lotId, b.lotId));
  }

  function stockByProduct(): ProductStock[] {
    const byProduct = new Map<Id, ProductStock>();
    for (const [lotId, qty] of state.stockByLot) {
      const lot = state.lots.get(lotId);
      if (!lot || qty === 0) continue;
      let p = byProduct.get(lot.productId);
      if (!p) {
        const product = state.products.get(lot.productId);
        p = {
          productId: lot.productId,
          productName: product?.name ?? '',
          saleUnit: product?.saleUnit ?? 'kg',
          quantity: state.stockByProduct.get(lot.productId) ?? 0,
          lots: [],
        };
        byProduct.set(lot.productId, p);
      }
      p.lots.push({ lotId, lotNumber: lot.lotNumber, quantity: qty });
    }
    for (const p of byProduct.values()) p.lots.sort((a, b) => cmp(a.lotId, b.lotId));
    return [...byProduct.values()].sort(
      (a, b) => cmp(a.productName, b.productName) || cmp(a.productId, b.productId),
    );
  }

  /** RFC 4180, `;` separated, CRLF, UTF-8 BOM, JJ/MM/AAAA, quantities in kg (or pieces) with a comma. */
  function registerCsv(filter: RegisterFilter = {}): string {
    const header = [
      'Date de réception',
      'Fournisseur',
      'N° bon de livraison',
      'Produit',
      'N° de lot',
      'Lot interne',
      'Type de date',
      'Date limite',
      'Origine',
      'Quantité',
      'Unité',
    ];
    const lines = [header.map(csvField).join(';')];
    for (const r of register(filter)) {
      lines.push(
        [
          frDate(r.receivedAt),
          r.supplierName,
          r.deliveryNoteNumber ?? '',
          r.productName,
          r.lotNumber,
          r.internalLot ? 'oui' : 'non',
          r.expiryKind === 'none' ? '' : r.expiryKind,
          r.expiry ? frDate(r.expiry) : '',
          r.origin ?? '',
          decimalComma(r.quantity),
          r.saleUnit === 'kg' ? 'kg' : 'pièce',
        ]
          .map(csvField)
          .join(';'),
      );
    }
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  function viewOf(rec: { sale: Sale; deviceId: string; businessDay: string }): TicketView {
    return {
      sale: rec.sale,
      deviceId: rec.deviceId,
      businessDay: rec.businessDay,
      refunds: state.refundsBySale.get(rec.sale.id) ?? [],
    };
  }

  /** A completed sale with its refunds, or null. */
  function ticket(id: Id): TicketView | null {
    const rec = state.salesById.get(id);
    return rec ? viewOf(rec) : null;
  }

  /** Ticket number is sequential per device and business day. */
  function ticketByNumber(day: string, n: number, deviceId = ctx.deviceId): TicketView | null {
    const rec = (state.salesByDay.get(dayKey(deviceId, day)) ?? []).find(
      (r) => r.sale.ticketNumber === n,
    );
    return rec ? viewOf(rec) : null;
  }

  /** Sales of a business day in validation order (all devices, or one). */
  function salesOfDay(day: string, deviceId?: string): TicketView[] {
    const out: SaleRecord[] = [];
    for (const recs of state.salesByDay.values()) {
      for (const r of recs) {
        if (r.businessDay === day && (deviceId === undefined || r.deviceId === deviceId))
          out.push(r);
      }
    }
    out.sort(
      (a, b) =>
        cmp(a.sale.at, b.sale.at) ||
        cmp(a.deviceId, b.deviceId) ||
        (a.sale.ticketNumber ?? 0) - (b.sale.ticketNumber ?? 0),
    );
    return out.map(viewOf);
  }

  /** Z totals of this device for a business day, without writing anything. */
  function zPreview(day: string, openingFloatMicros = 0): ZTotals {
    return computeDayZ(state, ctx.deviceId, day, openingFloatMicros);
  }

  function refundableLines(saleId: Id): RefundableLine[] | null {
    const rec = state.salesById.get(saleId);
    if (!rec) return null;
    const sale = rec.sale;
    const paid = paidLineTotals(sale.lines, sale.vat ?? []);
    const earlier = (state.refundsBySale.get(saleId) ?? []).flatMap((r) => r.lines);
    return sale.lines.map((l, i) => {
      const mine = earlier.filter((e) => e.saleLineId === l.id);
      const qty = mine.reduce((a, e) => a + e.quantity, 0);
      const amt = mine.reduce((a, e) => a + e.amountMicros, 0);
      const sold = refundUnits(l);
      return {
        saleLineId: l.id,
        productId: l.productId,
        kind: l.kind ?? null,
        soldQuantity: sold,
        refundedQuantity: qty,
        remainingQuantity: sold - qty,
        paidTotalMicros: paid[i] as number,
        remainingPaidMicros: (paid[i] as number) - amt,
        ...(l.stockFlag ? { stockFlag: l.stockFlag } : {}),
      };
    });
  }

  /** Current price snapshot of a product (frozen at validation), or null. */
  function priceOf(productId: Id): PriceSnapshot | null {
    return state.currentSnapshot(productId, ctx.now());
  }

  /**
   * `out` at zero or below, `low` under the product threshold (setting `lowStock:<id>`) or under
   * one day of average sales over the 14 previous days, else `ok`.
   */
  function stockState(productId: Id): ProductStockState {
    const p = state.products.get(productId);
    if (!p) return (state.stockByProduct.get(productId) ?? 0) <= 0 ? 'out' : 'ok';
    return stockFlagOf(state, p, ctx.now());
  }

  /** Stock flag of every product (`out`, `low` by the core rule, or `ok`). */
  function stockFlags(): Record<Id, StockFlag> {
    const at = ctx.now();
    const params = dynamicParamsOf(state);
    const out: Record<Id, StockFlag> = {};
    for (const p of state.products.values()) out[p.id] = stockFlagOf(state, p, at, params);
    return out;
  }

  /** Grid the store would show now, computed from the projection (no event). */
  function dynamicGrid(at: string = ctx.now()): GridResult {
    return computeGrid(state, at, 'opening');
  }

  /** The latest recorded `grid.computed`: what the till shows. Replaying the log gives the same. */
  function currentGrid(): GridResult | null {
    return state.gridState.current?.payload ?? null;
  }

  /** True when no grid was computed yet today (Europe/Paris): the nightly recompute is due. */
  function needsNightlyRecompute(at: string = ctx.now()): boolean {
    const cur = state.gridState.current;
    return cur === null || parisDay(cur.at) < parisDay(at);
  }

  /** Products of a category (name) matching a search (accent and case insensitive), with price and stock state. */
  function catalogue(categoryId?: string, search?: string): CatalogueItem[] {
    const needle = search ? fold(search.trim()) : '';
    const out: CatalogueItem[] = [];
    for (const product of state.products.values()) {
      if (categoryId !== undefined && product.category !== categoryId) continue;
      if (needle && !fold(product.name).includes(needle)) continue;
      out.push({
        product,
        price: priceOf(product.id),
        stockQuantity: state.stockByProduct.get(product.id) ?? 0,
        stockState: stockState(product.id),
      });
    }
    return out.sort(
      (a, b) => cmp(fold(a.product.name), fold(b.product.name)) || cmp(a.product.id, b.product.id),
    );
  }

  /** Discount presets in force (defaults until the first save). */
  function discountPresets(): DiscountPreset[] {
    return decodeDiscountPresets(state.settings.get(POS_DISCOUNT_PRESETS_KEY));
  }

  /** Bag tares in force (defaults 8 g kraft, 3 g plastic until set from Gestion). */
  function bagTares(): BagTares {
    return decodeBagTares((k) => state.settings.get(k));
  }

  /**
   * The abandoned ticket the cashier may take back: the latest abandoned ticket of this register
   * on the current business day, not yet recovered. Null otherwise.
   */
  function recoverableAbandonedTicket(): RecoverableTicket | null {
    const deviceId = ctx.deviceId;
    const day = businessDayAt(state, deviceId, ctx.now());
    const list = state.abandonedByDay.get(dayKey(deviceId, day)) ?? [];
    const latest = list[list.length - 1];
    if (!latest) return null;
    if (state.recoveredByTicket.has(latest.ticketId)) return null;
    const orderNumber = latest.orderId
      ? state.orders[latest.orderId]?.placed?.payload.number
      : undefined;
    return {
      ...(latest.orderId ? { orderId: latest.orderId } : {}),
      ...(orderNumber ? { orderNumber } : {}),
      ticketId: latest.ticketId,
      businessDay: latest.businessDay,
      reason: latest.reason,
      lineCount: latest.lines.length - (latest.cancelledLineIndexes?.length ?? 0),
      totalMicros: latest.totalMicros,
      ...(latest.openedAt !== undefined ? { openedAt: latest.openedAt } : {}),
      abandonedAt: state.abandonedByTicket.get(latest.ticketId)?.at ?? '',
    };
  }

  /** True on a trial store: typed weights are accepted there only. */
  function isTrialStore(): boolean {
    return state.trialStore;
  }

  /** Current settings as a plain key/value map (last write wins by event order). */
  function settings(): Record<string, SettingValue> {
    return Object.fromEntries(state.settings);
  }

  /**
   * FISCAL: settings in force at `at`: per key, the last change with event time <= `at`
   * (a change at exactly `at` counts; ties by event id). Keys never set by then are absent.
   * Binary search per key over the projected history, no event-log scan.
   */
  function settingsAt(at: string): Record<string, SettingValue> {
    const ms = Date.parse(at);
    const out: Record<string, SettingValue> = {};
    if (Number.isNaN(ms)) return out;
    for (const [key, h] of state.settingsHistory) {
      let lo = 0;
      let hi = h.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (h[mid]!.ms <= ms) lo = mid + 1;
        else hi = mid;
      }
      if (lo > 0) out[key] = h[lo - 1]!.value;
    }
    return out;
  }

  /** FISCAL: settings in force at the sale's instant, or null for an unknown sale. */
  function saleSettings(saleId: Id): Record<string, SettingValue> | null {
    const rec = state.salesById.get(saleId);
    return rec ? settingsAt(rec.sale.at) : null;
  }

  /** Store profile completeness. Only a missing store name blocks sales. */
  function storeSetup(): StoreSetup {
    return coreStoreSetup(Object.fromEntries(state.settings));
  }

  /** Product with this weighed-label item code (exact string match), or null. */
  function productByItemCode(code: string): Product | null {
    const id = state.productByItemCode.get(code);
    return (id !== undefined ? state.products.get(id) : undefined) ?? null;
  }

  /** Business day of now for a device: the calendar day, or the next one after its Z. */
  function currentBusinessDay(deviceId: string = ctx.deviceId): string {
    return businessDayAt(state, deviceId, ctx.now());
  }

  /** Next ticket number of the device: one continuous sequence, never reset at the Z. */
  function nextTicketNumber(deviceId: string = ctx.deviceId): number {
    return (state.ticketCounter.get(deviceId) ?? 0) + 1;
  }

  const productOrThrow = (productId: Id): Product => {
    const p = state.products.get(productId);
    if (!p) throw new KiloError('not_found', `product ${productId}`);
    return p;
  };

  /** Proposals still waiting for the manager: the latest per product, not settled. */
  function pendingProposals(): ProposalView[] {
    const out: ProposalView[] = [];
    for (const productId of state.proposalsByProduct.keys()) {
      const id = latestProposalId(state, productId);
      if (id === null || proposalStatus(state, id) !== 'pending') continue;
      const v = proposalView(state, id, priceOf(productId));
      if (v) out.push(v);
    }
    return out.sort(
      (a, b) =>
        cmp(a.proposedAt, b.proposedAt) ||
        cmp(fold(a.productName), fold(b.productName)) ||
        cmp(a.proposalId, b.proposalId),
    );
  }

  function proposal(proposalId: Id): ProposalView | null {
    const p = state.proposals.get(proposalId);
    return p ? proposalView(state, proposalId, priceOf(p.productId)) : null;
  }

  /** Effective margin rule of a product (null if unknown), with the level of each field. */
  function effectiveRule(productId: Id): EffectiveRule | null {
    return effectiveRuleOf(state, productId);
  }

  /** Approach costs rate of a supplier, bps (default 0). */
  function approachRate(supplierId: Id): number {
    return approachBps(state, supplierId);
  }

  /** Minimum price TTC allowed by the floor for a cost (default: the last known cost). */
  function minimumPrice(productId: Id, costMicros?: number): number | null {
    productOrThrow(productId);
    const cost = costMicros ?? referenceCost(state, productId) ?? 0;
    return floorMinimum(state, productId, cost);
  }

  /** Unit costs seen at receiving (proposals, whatever their outcome), oldest first. */
  function costHistory(productId: Id): CostPoint[] {
    productOrThrow(productId);
    const out: CostPoint[] = [];
    for (const id of state.proposalsByProduct.get(productId) ?? []) {
      const p = state.proposals.get(id)!;
      if (p.costMicros <= 0) continue;
      out.push({
        at: state.proposalAt.get(id) ?? '',
        proposalId: id,
        costMicros: p.costMicros,
        status: proposalStatus(state, id)!,
        origin: p.origin,
        deliveryId: p.deliveryId ?? null,
      });
    }
    return out.sort((a, b) => cmp(a.at, b.at) || cmp(a.proposalId, b.proposalId));
  }

  /** Validated prices (snapshots) of a product with their real margin, oldest first. */
  function priceHistory(productId: Id): PricePoint[] {
    const p = productOrThrow(productId);
    return (state.snapshotsByProduct.get(productId) ?? []).map((snap) => {
      const m =
        snap.costMicros > 0 ? realMarginPpm(snap.costMicros, snap.priceTtcMicros, p.vatBps) : null;
      return {
        snapshotId: snap.id,
        at: snap.at,
        priceTtcMicros: snap.priceTtcMicros,
        costMicros: snap.costMicros,
        origin: snap.origin,
        realMarginPpm: m && m.ok ? m.value : null,
      };
    });
  }

  /**
   * Real margin per ISO week (Europe/Paris) from sales and refunds, each line at the snapshot it
   * was sold under (frozen price and cost). Revenue is excl. VAT.
   */
  function marginByWeek(productId: Id): WeekMargin[] {
    productOrThrow(productId);
    const weeks = new Map<string, WeekMargin>();
    const at = (week: string): WeekMargin => {
      let w = weeks.get(week);
      if (!w)
        weeks.set(
          week,
          (w = {
            week,
            revenueHtMicros: 0,
            costMicros: 0,
            marginMicros: 0,
            marginPpm: null,
            quantity: 0,
            skippedLines: 0,
          }),
        );
      return w;
    };
    const ht = (ttc: number, vatBps: number): number =>
      Number(divRound(BigInt(ttc) * 10_000n, BigInt(10_000 + vatBps), 'halfEven'));
    const costOf = (unitCost: number, quantity: number): number =>
      Number(divRound(BigInt(unitCost) * BigInt(quantity), 1000n, 'halfEven'));
    const usable = (line: Sale['lines'][number]) => {
      if (line.kind === 'free') return null;
      const snap = state.snapshots.get(line.priceSnapshotId);
      return snap && snap.costMicros > 0 ? snap : null;
    };
    for (const rec of state.salesById.values()) {
      for (const line of rec.sale.lines) {
        if (line.productId !== productId) continue;
        const w = at(isoWeek(rec.businessDay));
        const snap = usable(line);
        if (!snap) {
          w.skippedLines++;
          continue;
        }
        w.revenueHtMicros += ht(line.totalMicros, line.vatBps);
        w.costMicros += costOf(snap.costMicros, line.quantity);
        w.quantity += line.quantity;
      }
    }
    for (const refunds of state.refundsBySale.values()) {
      for (const r of refunds) {
        const sale = state.salesById.get(r.saleId)?.sale;
        if (!sale) continue;
        for (const rl of r.lines) {
          const line = sale.lines.find((l) => l.id === rl.saleLineId);
          if (!line || line.productId !== productId) continue;
          const snap = usable(line);
          if (!snap) continue;
          const w = at(isoWeek(r.businessDay));
          w.revenueHtMicros -= ht(rl.amountMicros, line.vatBps);
          w.costMicros -= costOf(snap.costMicros, rl.quantity);
          w.quantity -= rl.quantity;
        }
      }
    }
    return [...weeks.values()]
      .sort((a, b) => cmp(a.week, b.week))
      .map((w) => {
        const margin = w.revenueHtMicros - w.costMicros;
        return {
          ...w,
          marginMicros: margin,
          marginPpm:
            w.revenueHtMicros > 0
              ? Number(divRound(BigInt(margin) * 1_000_000n, BigInt(w.revenueHtMicros), 'halfEven'))
              : null,
        };
      });
  }

  /** The print queue, in queue order. Optionally only the jobs of one status. */
  function printQueue(filter: { status?: LabelJobStatus } = {}): PrintQueueItem[] {
    const out: PrintQueueItem[] = [];
    for (const j of orderedJobs(state)) {
      const status = jobStatus(state, j);
      if (filter.status && filter.status !== status) continue;
      out.push({
        id: j.id,
        kind: jobKind(j),
        productId: j.productId,
        productName: state.products.get(j.productId)?.name ?? '',
        lotId: j.lotId,
        templateId: j.templateId,
        priceSnapshotId: effectiveSnapshotId(state, j),
        copies: j.copies ?? 1,
        netGrams: j.netGrams ?? null,
        status,
        reason: status === 'blocked' ? PENDING_PRICE_REASON : null,
        queuedAt: state.printJobAt.get(j.id)?.at ?? null,
        printCount: state.printRecords.get(j.id)?.length ?? 0,
        reprintOf: j.reprintOf ?? null,
      });
    }
    return out;
  }

  /**
   * Print record of a scanned label by EAN-13, only when printed for this product. O(1) on
   * `state.printedByEan`. `outdated` matches `completeSale`: the printed price to pay differs from
   * the current price for the same net weight.
   */
  function printedLabel(ean13: string, productId: Id): PrintedLabelInfo | null {
    const rec = state.printedByEan.get(ean13);
    if (!rec || state.printJobs.get(rec.jobId)?.productId !== productId) return null;
    const product = state.products.get(productId);
    const snap = state.currentSnapshot(productId, ctx.now());
    let current: number | null = null;
    if (product && snap) {
      const r = priceLine({
        kind: 'label_weight',
        productId,
        grams: rec.netGrams,
        pricePerKgMicros: snap.unitPriceMicros,
        vatBps: product.vatBps,
      } as never);
      if (r.ok) current = r.value.grossTotalMicros as number;
    }
    return {
      ean13,
      jobId: rec.jobId,
      snapshotId: rec.snapshotId,
      unitPriceMicros: rec.unitPriceMicros,
      netGrams: rec.netGrams,
      priceToPayMicros: rec.priceToPayMicros,
      printedAt: rec.at,
      currentPriceToPayMicros: current,
      outdated: current !== null && current !== rec.priceToPayMicros,
    };
  }

  /** Every print and reprint of a job with the snapshot, template and values frozen at the time. */
  function printRecords(jobId: Id): PrintRecord[] {
    return [...(state.printRecords.get(jobId) ?? [])];
  }

  /** Active template of each kind (stored, else the shipped default). */
  function labelTemplates(): Record<LabelKind, LabelTemplateConfig> {
    return {
      shelf: activeTemplate(state, 'shelf'),
      weighed: activeTemplate(state, 'weighed'),
      repack: activeTemplate(state, 'repack'),
    };
  }

  return {
    ...createStorefrontQueries(state, ctx),
    ...createOrderQueries(state, ctx),
    printQueue,
    printedLabel,
    printRecords,
    labelTemplates,
    pendingProposals,
    proposal,
    effectiveRule,
    approachRate,
    minimumPrice,
    costHistory,
    priceHistory,
    marginByWeek,
    register,
    openingStockToComplete,
    productsWithoutAllergens,
    importedSalesHistory,
    traceLot,
    traceSale,
    dlcAlerts,
    stockByProduct,
    registerCsv,
    ticket,
    ticketByNumber,
    salesOfDay,
    zPreview,
    refundableLines,
    priceOf,
    stockState,
    stockFlags,
    dynamicGrid,
    currentGrid,
    needsNightlyRecompute,
    catalogue,
    settings,
    discountPresets,
    bagTares,
    recoverableAbandonedTicket,
    isTrialStore,
    settingsAt,
    saleSettings,
    storeSetup,
    defaultLegalMentions,
    productByItemCode,
    duplicateCodes: () => duplicateCodes(state),
    openingConflicts: () => openingConflicts(state),
    deliveryIssues: (deliveryId?: Id) => deliveryIssues(state, deliveryId),
    nextTicketNumber,
    currentBusinessDay,
    oldestUnclosedDay: (deviceId: string = ctx.deviceId) =>
      oldestUnclosedDay(state, deviceId, ctx.now()),
  };
}

export type KiloQueries = ReturnType<typeof createQueries>;

function frDate(iso: string): string {
  const d = parisDay(iso);
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

/** Integer thousandths (grams or milli-units) to a decimal string with a comma, no float. */
function decimalComma(n: number): string {
  const abs = Math.abs(n);
  return `${n < 0 ? '-' : ''}${Math.floor(abs / 1000)},${String(abs % 1000).padStart(3, '0')}`;
}

/**
 * A cell starting with = + - @ tab or CR would be read as a formula by a spreadsheet.
 * Neutralise it with a leading apostrophe, then apply CSV quoting.
 */
function csvField(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
