import {
  aliasKey,
  decodeScan,
  type Delivery,
  type DeliveryLine,
  type DlcKind,
  type Product,
  type Supplier,
  type SupplierProduct,
} from '@kilo/core';
import type { Kilo } from '@kilo/db';
import { fmtQty, frDate, microsToInput, unitLabel } from '../../lib/format';

export interface ContainerInfo {
  id: string;
  qrCode: string;
  label: string | null;
}

export interface DeliveryInfo {
  delivery: Delivery;
  supplierName: string;
  lines: DeliveryLine[];
}

/** Plain snapshot of the receiving read model, rebuilt after every event. */
export interface ReceivingData {
  suppliers: Supplier[];
  products: Map<string, Product>;
  supplierProducts: Map<string, SupplierProduct>;
  containers: ContainerInfo[];
  deliveries: DeliveryInfo[];
}

export async function readReceiving(kilo: Kilo): Promise<ReceivingData> {
  const s = await kilo.state();
  const suppliers = [...s.suppliers.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const deliveries: DeliveryInfo[] = [...s.deliveries.values()].map((d) => ({
    delivery: d.delivery,
    supplierName: s.suppliers.get(d.delivery.supplierId)?.name ?? '',
    lines: s.activeLines(d.delivery.id),
  }));
  // Open deliveries first, then most recent.
  deliveries.sort(
    (a, b) =>
      Number(b.delivery.status === 'open') - Number(a.delivery.status === 'open') ||
      (a.delivery.date < b.delivery.date ? 1 : a.delivery.date > b.delivery.date ? -1 : 0),
  );
  return {
    suppliers,
    products: new Map(s.products),
    supplierProducts: new Map(s.supplierProducts),
    containers: [...s.containers.values()].map((c) => ({
      id: c.container.id,
      qrCode: c.container.qrCode,
      label: c.container.label ?? null,
    })),
    deliveries,
  };
}

/** Select options need unique labels: homonyms get a counter. */
export function uniqueLabels(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = (seen.get(n) ?? 0) + 1;
    seen.set(n, k);
    return k === 1 ? n : `${n} (${k})`;
  });
}

export function packLabel(sp: SupplierProduct, product: Product): string {
  if (product.saleUnit === 'kg' && sp.packSizeGrams) return fmtQty(sp.packSizeGrams, 'kg');
  if (product.saleUnit === 'piece' && sp.packSizeUnits) return fmtQty(sp.packSizeUnits, 'piece');
  return unitLabel(product.saleUnit === 'kg' ? 'kg' : 'piece', true);
}

export interface LineValues {
  packs: number;
  lot: string;
  /** JJ/MM/AAAA as typed. */
  dlc: string;
  kind: 'DLC' | 'DDM';
  origin: string;
  /** Euro text such as 12,50 or 3,4567. */
  price: string;
}

/** Values handed to the app on confirm: the price already parsed to exact micro-euros. */
export interface LineConfirm extends LineValues {
  priceMicros: number;
}

export interface LineInit extends LineValues {
  prefilled: ('lot' | 'dlc')[];
  /** Price before editing, to keep it untouched when the text is unchanged. */
  priceMicros: number;
  /** Net weight read from the code (grams) for a single pack. */
  weightGrams: number | null;
}

export function kindOf(k: DlcKind | null | undefined, fallback: DlcKind): 'DLC' | 'DDM' {
  const v = k && k !== 'none' ? k : fallback;
  return v === 'DDM' ? 'DDM' : 'DLC';
}

export function initFromLine(line: DeliveryLine, product: Product): LineInit {
  return {
    packs: line.packCount,
    lot: line.lotNumber ?? '',
    dlc: line.expiry ? frDate(line.expiry) : '',
    kind: kindOf(line.expiryKind, product.dlcKind),
    origin: line.origin ?? '',
    price: microsToInput(line.priceMicros),
    priceMicros: line.priceMicros,
    prefilled: [],
    weightGrams: null,
  };
}

/** A code `linkCode` and `createFromScan` accept: not a misread one, a bin or a ticket. */
export function isLinkable(raw: string): boolean {
  const decoded = decodeScan(raw);
  return aliasKey(decoded) !== null || decoded.kind === 'gs1';
}

/** True when this price is the one of the reference, set by an earlier validated receipt. */
export function isPriceReused(data: ReceivingData, spId: string, priceMicros: number): boolean {
  return (
    data.supplierProducts.get(spId)?.purchasePriceHtMicros === priceMicros &&
    data.deliveries.some(
      (d) => d.delivery.status === 'validated' && d.lines.some((l) => l.supplierProductId === spId),
    )
  );
}
