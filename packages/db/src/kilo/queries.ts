import {
  paidLineTotals,
  refundUnits,
  type ContainerFill,
  type DlcKind,
  type Id,
  type Lot,
  type PriceSnapshot,
  type Product,
  type Sale,
  type SaleUnit,
  type SettingValue,
  type ZTotals,
} from '@kilo/core';
import { addDays, daysBetween, parisDay } from './dates.js';
import { businessDayAt, computeDayZ, oldestUnclosedDay } from './day.js';
import { dayKey, type KiloState, type RefundRecord, type SaleRecord } from './state.js';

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
}

export interface CatalogueItem {
  product: Product;
  price: PriceSnapshot | null;
  /** Theoretical stock: grams or milli-units. */
  stockQuantity: number;
  stockState: ProductStockState;
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function createQueries(
  state: KiloState,
  ctx: QueryContext = { deviceId: 'local', now: () => new Date().toISOString() },
) {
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
    const qty = state.stockByProduct.get(productId) ?? 0;
    if (qty <= 0) return 'out';
    const threshold = state.lowStockThreshold.get(productId) ?? 0;
    if (threshold > 0 && qty < threshold) return 'low';
    const today = parisDay(ctx.now());
    let sold = 0;
    for (let d = 1; d <= 14; d++) {
      for (const e of state.salesByProductDay.get(`${productId}|${addDays(today, -d)}`) ?? [])
        sold += e.quantity;
    }
    return sold > 0 && qty * 14 < sold ? 'low' : 'ok';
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

  /** Current settings as a plain key/value map (last write wins by event order). */
  function settings(): Record<string, SettingValue> {
    return Object.fromEntries(state.settings);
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

  return {
    register,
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
    catalogue,
    settings,
    productByItemCode,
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
