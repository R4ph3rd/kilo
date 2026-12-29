// Imported sales history (K-PLT-156): pure reads over the projection. FISCAL: nothing here touches
// tickets, numbering, signatures, closures, grand totals, stock or FEFO.
import type { EventPayloads, Id, SaleUnit } from '@kilo/core';
import type { ImportedSalesDay, KiloState } from './state.js';

/** Content of a day, without the import id: identical content has the same digest. */
export function salesDayDigest(
  p: Pick<EventPayloads['sales_history.imported'], 'rows' | 'ticketCount' | 'withKiloSales'>,
): string {
  const text = JSON.stringify([
    p.ticketCount ?? null,
    p.withKiloSales === true,
    p.rows.map((r) => [
      r.productId,
      r.externalId ?? null,
      r.label,
      r.quantity,
      r.unit,
      r.totalTtcMicros,
      r.vatBps ?? null,
    ]),
  ]);
  // cyrb53: a fast synchronous 53-bit hash (change detection, not security).
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}:${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

/** A Kilo day hides the imported one, unless it was explicitly included. */
export const isSuperseded = (state: KiloState, d: ImportedSalesDay): boolean =>
  !d.withKiloSales && state.kiloSaleDays.has(d.day);

export function effectiveSalesDays(state: KiloState): ImportedSalesDay[] {
  return [...state.salesHistory.values()].filter((d) => !isSuperseded(state, d));
}

/**
 * Quantity sold per product and day in the imported history, all sources added. Rows in another
 * unit than the product's are left out; a day with more refunds than sales counts zero.
 */
export function importedQuantities(
  state: KiloState,
): { productId: Id; day: string; quantity: number }[] {
  const unitOf = new Map<Id, SaleUnit>();
  for (const p of state.products.values()) unitOf.set(p.id, p.saleUnit);
  const byDay = new Map<string, Map<Id, number>>();
  for (const d of effectiveSalesDays(state)) {
    let day = byDay.get(d.day);
    if (!day) byDay.set(d.day, (day = new Map()));
    for (const [productId, unit, quantity] of d.rows)
      if (productId !== null && unitOf.get(productId) === unit)
        day.set(productId, (day.get(productId) ?? 0) + quantity);
  }
  const out: { productId: Id; day: string; quantity: number }[] = [];
  for (const [day, products] of byDay)
    for (const [productId, quantity] of products)
      out.push({ productId, day, quantity: Math.max(0, quantity) });
  return out;
}

export interface ImportedMonth {
  /** YYYY-MM. */
  month: string;
  totalTtcMicros: number;
  days: number;
  /** Sum over the days that give a count. */
  ticketCount: number;
}

export interface ImportedProductTotal {
  /** Null: unmatched article, identified by its label. */
  productId: Id | null;
  label: string;
  unit: SaleUnit;
  quantity: number;
  totalTtcMicros: number;
}

export interface ImportedSalesHistory {
  from: string | null;
  to: string | null;
  totalTtcMicros: number;
  days: number;
  months: ImportedMonth[];
  /** Largest revenue first. */
  products: ImportedProductTotal[];
  /** Imported days left out because Kilo has sales on them. */
  supersededDays: string[];
}

export function importedSalesHistoryOf(
  state: KiloState,
  range: { from?: string; to?: string } = {},
): ImportedSalesHistory {
  const months = new Map<string, ImportedMonth>();
  const products = new Map<string, ImportedProductTotal>();
  const days = new Set<string>();
  const superseded = new Set<string>();
  let total = 0;
  for (const d of state.salesHistory.values()) {
    if ((range.from && d.day < range.from) || (range.to && d.day > range.to)) continue;
    if (isSuperseded(state, d)) {
      superseded.add(d.day);
      continue;
    }
    const month = d.day.slice(0, 7);
    let m = months.get(month);
    if (!m) months.set(month, (m = { month, totalTtcMicros: 0, days: 0, ticketCount: 0 }));
    if (!days.has(d.day)) m.days++;
    days.add(d.day);
    m.ticketCount += d.ticketCount ?? 0;
    for (const [productId, unit, quantity, ttc, label] of d.rows) {
      m.totalTtcMicros += ttc;
      total += ttc;
      const key = `${productId ?? `~${label}`}\u0000${unit}`;
      let p = products.get(key);
      if (!p)
        products.set(
          key,
          (p = {
            productId,
            label: productId === null ? label! : (state.products.get(productId)?.name ?? ''),
            unit,
            quantity: 0,
            totalTtcMicros: 0,
          }),
        );
      p.quantity += quantity;
      p.totalTtcMicros += ttc;
    }
  }
  const sorted = [...days].sort();
  const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return {
    from: sorted[0] ?? null,
    to: sorted[sorted.length - 1] ?? null,
    totalTtcMicros: total,
    days: sorted.length,
    months: [...months.values()].sort((a, b) => text(a.month, b.month)),
    products: [...products.values()].sort(
      (a, b) => b.totalTtcMicros - a.totalTtcMicros || text(a.label, b.label),
    ),
    supersededDays: [...superseded].sort(),
  };
}
