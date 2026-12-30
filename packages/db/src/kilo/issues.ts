// What two offline devices can do to the same goods, derived from the projection so that every
// device lists the same cases. Nothing here removes or merges stock: a person settles each case.
import type { Id, SaleUnit } from '@kilo/core';
import type { KiloState } from './state.js';

export interface OpeningConflictLot {
  lotId: Id;
  lotNumber: string;
  expiry: string | null;
  /** Grams or milli-units taken into stock by this entry. */
  quantity: number;
  deviceId: string;
  actor: string;
  at: string;
}

/** The same opening stock taken into stock on two devices. */
export interface OpeningConflict {
  /** Stable: the same on every device for the same entries. */
  issueId: string;
  productId: Id;
  productName: string;
  saleUnit: SaleUnit;
  source: string;
  /** The waiting entry both devices completed; null when entered directly. */
  pendingId: Id | null;
  lots: OpeningConflictLot[];
  devices: string[];
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const distinct = (items: string[]): string[] => [...new Set(items)].sort(cmp);

export function openingConflicts(state: KiloState): OpeningConflict[] {
  const out: OpeningConflict[] = [];
  for (const [group, records] of state.openingRecords) {
    const devices = distinct(records.map((r) => r.deviceId));
    if (devices.length < 2) continue;
    const { productId, source, pendingId } = records[0]!;
    const product = state.products.get(productId);
    const lots = records
      .map((r) => {
        const lot = state.lots.get(r.lotId);
        return {
          lotId: r.lotId,
          lotNumber: lot?.lotNumber ?? '',
          expiry: lot?.expiry ?? null,
          quantity: r.quantity,
          deviceId: r.deviceId,
          actor: r.actor,
          at: r.at,
        };
      })
      .sort((a, b) => cmp(a.deviceId, b.deviceId) || cmp(a.lotId, b.lotId));
    out.push({
      issueId: `opening:${pendingId ?? group.replace('\u0000', ':')}:${distinct(lots.map((l) => l.lotId)).join('+')}`,
      productId,
      productName: product?.name ?? '',
      saleUnit: product?.saleUnit ?? 'piece',
      source,
      pendingId,
      lots,
      devices,
    });
  }
  return out.sort((a, b) => cmp(a.productName, b.productName) || cmp(a.issueId, b.issueId));
}
