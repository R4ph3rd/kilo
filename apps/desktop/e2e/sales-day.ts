import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * The synthetic business day of analytics/fixtures/sales_day.json (K-ANA-003) and the pure maths
 * the M2 acceptance test needs: which tickets the UI can replay, the Z they must add up to, and
 * the seed events of the catalogue. Nothing here is hard-coded from the fixture: it is all derived.
 */
export interface FxLine {
  kind: 'unit' | 'weight' | 'label_price' | 'label_weight' | 'free';
  productId?: string;
  categoryId?: string;
  quantityMilli?: number;
  grossGrams?: number;
  tareGrams?: number;
  grams?: number;
  amountMicros?: number;
  vatBps?: number;
  discount?: { type: 'percent'; bps: number } | { type: 'amount'; amountMicros: number } | null;
}
export interface FxVat {
  vatBps: number;
  baseHtMicros: number;
  vatMicros: number;
  ttcMicros: number;
}
export interface FxTicket {
  id: string;
  number: number;
  validatedAt: string;
  lines: FxLine[];
  cancelledLineIndexes: number[];
  discount: FxLine['discount'];
  payments: { method: 'cash' | 'card' | 'cheque'; amountMicros: number }[];
  held: unknown;
  modes: string[];
  expected: {
    totalMicros: number;
    changeMicros: number;
    vat: FxVat[];
    paidLineTotalsMicros: number[];
  };
}
export interface FxRefund {
  id: string;
  at: string;
  ticketNumber: number;
  lines: { lineIndex: number; quantity: number; amountMicros: number }[];
  method: 'cash' | 'card' | 'cheque';
  amountMicros: number;
  vat: FxVat[];
}
export interface FxProduct {
  id: string;
  name: string;
  categoryId: string;
  saleUnit: 'kg' | 'unit';
  vatBps: number;
  salesModes: string[];
  priceSnapshots: {
    id: string;
    effectiveFrom: string;
    priceMicros: number;
    origin: string;
  }[];
}
export interface FxZ {
  salesCount: number;
  refundsCount: number;
  cancelledLinesCount: number;
  salesTotalMicros: number;
  refundsTotalMicros: number;
  netTotalMicros: number;
  byMethod: { method: string; salesMicros: number; refundsMicros: number; netMicros: number }[];
  byVat: FxVat[];
  cashExpectedMicros: number;
}
export interface SalesDay {
  businessDate: string;
  openingFloatMicros: number;
  catalogue: {
    products: FxProduct[];
    lots: {
      id: string;
      productId: string;
      expiryKind: string;
      expiry: string;
      receivedAt: string;
      openingQty: number;
    }[];
    bins: {
      id: string;
      productId: string;
      fills: { at: string; lotId: string; quantity: number }[];
    }[];
  };
  tickets: FxTicket[];
  refunds: FxRefund[];
  expectedZ: FxZ & { countedCashMicros: number };
}

export function loadSalesDay(): SalesDay {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), '../../analytics/fixtures/sales_day.json'), 'utf8'),
  ) as SalesDay;
}

/** The register has no way to sell a fractional number of pieces: those tickets are not replayed. */
export const replayable = (t: FxTicket): boolean =>
  t.lines.every((l) => l.kind !== 'unit' || (l.quantityMilli as number) % 1000 === 0);

/** A refund the Retours screen can express: every line is refunded whole, on a ticket without voids. */
export function wholeLineRefund(r: FxRefund, tickets: FxTicket[]): boolean {
  const t = tickets.find((x) => x.number === r.ticketNumber);
  if (!t || t.cancelledLineIndexes.length > 0) return false;
  return r.lines.every((l) => l.amountMicros === t.expected.paidLineTotalsMicros[l.lineIndex]);
}

/** The Z of a set of tickets and refunds, the way the fixture's own `expectedZ` is made. */
export function zOf(tickets: FxTicket[], refunds: FxRefund[], openingFloatMicros: number): FxZ {
  const sales = new Map<string, number>();
  const back = new Map<string, number>();
  const vat = new Map<number, FxVat>();
  const addVat = (v: FxVat, sign: 1 | -1) => {
    const cur = vat.get(v.vatBps) ?? {
      vatBps: v.vatBps,
      baseHtMicros: 0,
      vatMicros: 0,
      ttcMicros: 0,
    };
    cur.baseHtMicros += sign * v.baseHtMicros;
    cur.vatMicros += sign * v.vatMicros;
    cur.ttcMicros += sign * v.ttcMicros;
    vat.set(v.vatBps, cur);
  };
  for (const t of tickets) {
    t.payments.forEach((p, i) => {
      // The change is given back out of the last payment, which is the cash one.
      const net = p.amountMicros - (i === t.payments.length - 1 ? t.expected.changeMicros : 0);
      sales.set(p.method, (sales.get(p.method) ?? 0) + net);
    });
    for (const v of t.expected.vat) addVat(v, 1);
  }
  for (const r of refunds) {
    back.set(r.method, (back.get(r.method) ?? 0) + r.amountMicros);
    for (const v of r.vat) addVat(v, -1);
  }
  const methods = ['cash', 'card', 'cheque'].filter((m) => sales.has(m) || back.has(m));
  const byMethod = methods.map((method) => ({
    method,
    salesMicros: sales.get(method) ?? 0,
    refundsMicros: back.get(method) ?? 0,
    netMicros: (sales.get(method) ?? 0) - (back.get(method) ?? 0),
  }));
  const salesTotalMicros = byMethod.reduce((a, m) => a + m.salesMicros, 0);
  const refundsTotalMicros = byMethod.reduce((a, m) => a + m.refundsMicros, 0);
  const cash = byMethod.find((m) => m.method === 'cash')?.netMicros ?? 0;
  return {
    salesCount: tickets.length,
    refundsCount: refunds.length,
    cancelledLinesCount: tickets.reduce((a, t) => a + t.cancelledLineIndexes.length, 0),
    salesTotalMicros,
    refundsTotalMicros,
    netTotalMicros: salesTotalMicros - refundsTotalMicros,
    byMethod,
    byVat: [...vat.values()].sort((a, b) => a.vatBps - b.vatBps),
    cashExpectedMicros: openingFloatMicros + cash,
  };
}

/** Euro amount as the keypad takes it: comma, two decimals. Integer arithmetic on cents. */
export function keypad(micros: number): string {
  const cents = Math.round(micros / 10_000);
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

/** Discount value as typed: percent in basis points reads as hundredths of a percent. */
export const discountKeys = (d: NonNullable<FxLine['discount']>): string =>
  d.type === 'percent' ? keypad(d.bps * 10_000) : keypad(d.amountMicros);

const WEIGHED_PREFIX = '2';
/** 13-digit in-store label: prefix, 5-digit item code, 6-digit value, EAN-13 check digit. */
export function labelCode(itemCode: string, value: number): string {
  const body = `${WEIGHED_PREFIX}${itemCode}${String(value).padStart(6, '0')}`;
  const sum = [...body].reduce((a, d, i) => a + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

/** Item codes of the products sold from a label (the fixture has none). */
export function itemCodes(day: SalesDay): Map<string, string> {
  const codes = new Map<string, string>();
  for (const p of day.catalogue.products)
    if (p.salesModes.some((m) => m === 'label_price' || m === 'label_weight'))
      codes.set(p.id, String(10_001 + codes.size));
  return codes;
}

export interface SeedDraft {
  type: string;
  actor: string;
  payload: unknown;
}

/** Catalogue, prices, lots and bins of the fixture as events, as the Kilo API itself writes them. */
export function seedEvents(day: SalesDay): SeedDraft[] {
  const codes = itemCodes(day);
  const bins = day.catalogue.bins;
  const out: SeedDraft[] = [];
  for (const p of day.catalogue.products) {
    const code = codes.get(p.id);
    out.push({
      type: 'product.created',
      actor: 'seed',
      payload: {
        product: {
          id: p.id,
          name: p.name,
          category: p.categoryId,
          kind: bins.some((b) => b.productId === p.id)
            ? 'bulk'
            : p.saleUnit === 'kg'
              ? 'produce'
              : 'packaged',
          saleUnit: p.saleUnit === 'kg' ? 'kg' : 'piece',
          vatBps: p.vatBps,
          allergens: [],
          defaultOrigin: null,
          dlcKind: 'none',
          ...(code ? { itemCode: code } : {}),
        },
      },
    });
    // The fixture gives the label-price products no shelf price (the label carries it), but the
    // register refuses a scan of a product without one: a nominal price is seeded for them.
    const snapshots = p.priceSnapshots.length
      ? p.priceSnapshots
      : [
          {
            id: `snap-${p.id}-nominal`,
            effectiveFrom: '2026-11-16T23:00:00Z',
            priceMicros: 10_000_000,
            origin: 'manual',
          },
        ];
    for (const sn of snapshots) {
      out.push({
        type: 'price.proposed',
        actor: 'seed',
        payload: {
          proposalId: `prop-${sn.id}`,
          productId: p.id,
          costMicros: 0,
          priceTtcMicros: sn.priceMicros,
          unitPriceMicros: sn.priceMicros,
          origin: sn.origin,
        },
      });
      out.push({
        type: 'price.validated',
        actor: 'seed',
        payload: {
          proposalId: `prop-${sn.id}`,
          snapshotId: sn.id,
          productId: p.id,
          validFrom: sn.effectiveFrom,
        },
      });
    }
  }
  for (const l of day.catalogue.lots) {
    out.push({
      type: 'lot.created',
      actor: 'seed',
      payload: {
        lot: {
          id: l.id,
          productId: l.productId,
          supplierProductId: 'sp',
          lotNumber: l.id,
          internal: false,
          expiry: l.expiry,
          expiryKind: l.expiryKind,
          origin: null,
          receivedAt: l.receivedAt,
          deliveryId: null,
        },
      },
    });
    out.push({
      type: 'stock.moved',
      actor: 'seed',
      payload: {
        lotId: l.id,
        productId: l.productId,
        quantity: l.openingQty,
        reason: 'reception',
        refId: null,
      },
    });
  }
  for (const b of bins)
    out.push({
      type: 'container.created',
      actor: 'seed',
      payload: { container: { id: b.id, qrCode: b.id, productId: b.productId } },
    });
  return out;
}
