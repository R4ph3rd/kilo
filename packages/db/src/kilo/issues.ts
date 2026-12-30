// What two offline devices can do to the same goods, derived from the projection so that every
// device lists the same cases. Nothing here removes or merges stock: a person settles each case.
import type { DeliveryLine, Id, SaleUnit } from '@kilo/core';
import { lineQuantity } from './quantity.js';
import type { DeliveryState, KiloState, ValidationRecord } from './state.js';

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

export type DeliveryIssueKind =
  /** A line of a validated delivery that no validation stocked (added on another device). */
  | 'line_not_stocked'
  /** Another version of the line was stocked: this change was not. */
  | 'line_changed_not_stocked'
  /** The delivery was validated on two devices: its goods are in stock twice. */
  | 'validated_twice'
  /** Two devices changed one line: both versions are kept. */
  | 'line_changed_twice'
  /** A line removed on one device was stocked by the validation of another. */
  | 'line_removed_but_stocked';

export interface AlertLine {
  lineId: Id;
  supplierProductId: Id;
  productId: Id | null;
  productName: string;
  saleUnit: SaleUnit;
  packCount: number;
  /** Grams or milli-units; null when neither the line nor the pack size says. */
  quantity: number | null;
  lotNumber: string | null;
  expiry: string | null;
  /** Device that wrote this version of the line. */
  deviceId: string;
  /** Lots this very version was stocked in; empty when it was not. */
  lotIds: Id[];
}

export interface AlertLot {
  lotId: Id;
  productId: Id;
  productName: string;
  saleUnit: SaleUnit;
  lotNumber: string;
  expiry: string | null;
  /** Quantity received into the lot, grams or milli-units. */
  quantity: number;
  deviceId: string;
}

export interface DeliveryAlert {
  /** Stable: the same on every device for the same facts. A new fact gives a new id. */
  issueId: string;
  code: DeliveryIssueKind;
  deliveryId: Id;
  supplierId: Id;
  supplierName: string;
  deliveryNoteNumber: string;
  date: string;
  /** The lines concerned; empty for `validated_twice`. */
  lines: AlertLine[];
  /**
   * `validated_twice`: every lot of the delivery. `line_changed_*`: lots of the stocked versions.
   * `line_removed_but_stocked`: lots of the removed line.
   */
  lots: AlertLot[];
  validations: { eventId: Id; deviceId: string; actor: string; at: string }[];
  devices: string[];
}

/** The first version of a line, following `replaces`. */
function rootOf(line: DeliveryLine, byId: ReadonlyMap<Id, DeliveryLine>): Id {
  const seen = new Set<Id>();
  let cur = line;
  while (cur.replaces && !seen.has(cur.id)) {
    seen.add(cur.id);
    const before = byId.get(cur.replaces);
    if (!before) return cur.replaces;
    cur = before;
  }
  return cur.id;
}

/**
 * Which lots each line version was stocked in. A validation names them; one written before M10
 * does not, and its lots are matched on reference, lot number and date, preferring the same
 * quantity and the current version of a line. A removed line only takes a lot no other line can.
 */
function stockedLots(
  state: KiloState,
  d: DeliveryState,
  validations: readonly ValidationRecord[],
  active: ReadonlySet<Id>,
  removed: (line: DeliveryLine) => boolean,
): Map<Id, Id[]> {
  const out = new Map<Id, Id[]>();
  const add = (lineId: Id, lotId: Id) => out.set(lineId, [...(out.get(lineId) ?? []), lotId]);
  const lots = [...(state.deliveryLots.get(d.delivery.id) ?? [])].sort((a, b) =>
    cmp(a.lotId, b.lotId),
  );
  const lines = [...d.lineHistory].sort((a, b) => cmp(a.id, b.id));
  for (const v of validations) {
    if (v.lines) {
      for (const l of v.lines) add(l.lineId, l.lotId);
      continue;
    }
    let left = lots.filter((l) => l.deviceId === v.deviceId);
    const taken = new Set<Id>();
    for (const [sameQuantity, among] of [
      [true, 'current'],
      [true, 'kept'],
      [false, 'current'],
      [true, 'removed'],
      [false, 'kept'],
      [false, 'removed'],
    ] as const) {
      left = left.filter(({ lotId }) => {
        const lot = state.lots.get(lotId);
        if (!lot) return false;
        const line = lines.find(
          (l) =>
            !taken.has(l.id) &&
            (among === 'current' ? active.has(l.id) : removed(l) === (among === 'removed')) &&
            l.supplierProductId === lot.supplierProductId &&
            l.expiry === lot.expiry &&
            (lot.internal ? !l.lotNumber : l.lotNumber === lot.lotNumber) &&
            (!sameQuantity || quantityOf(state, l) === state.receivedByLot.get(lotId)),
        );
        if (!line) return true;
        taken.add(line.id);
        add(line.id, lotId);
        return false;
      });
    }
  }
  return out;
}

function quantityOf(state: KiloState, line: DeliveryLine): number | null {
  const sp = state.supplierProducts.get(line.supplierProductId);
  const product = sp ? state.products.get(sp.productId) : undefined;
  return sp && product ? lineQuantity(line, sp, product) : null;
}

/** Open cases of one delivery or of all, oldest delivery first. Settled ones are left out. */
export function deliveryIssues(state: KiloState, deliveryId?: Id): DeliveryAlert[] {
  const out: DeliveryAlert[] = [];
  const ids = deliveryId === undefined ? [...state.deliveries.keys()] : [deliveryId];
  for (const id of ids) {
    const d = state.deliveries.get(id);
    if (!d) continue;
    const validations = [...(state.deliveryValidations.get(id) ?? [])].sort(
      (a, b) => cmp(a.at, b.at) || cmp(a.eventId, b.eventId),
    );
    const active = state.activeLines(id);
    const byId = new Map(d.lineHistory.map((l) => [l.id, l]));
    const families = new Map<Id, DeliveryLine[]>();
    for (const line of active) {
      const root = rootOf(line, byId);
      families.set(root, [...(families.get(root) ?? []), line]);
    }
    const twice = [...families.values()].some((f) => f.length > 1);
    if (validations.length === 0 && !twice) continue;
    // Removed: withdrawn itself, or no version of the line is left (an edit of it was withdrawn).
    const removed = (l: DeliveryLine) =>
      state.isLineCancelled(id, l.id) || !families.has(rootOf(l, byId));
    const stocked = stockedLots(state, d, validations, new Set(active.map((l) => l.id)), removed);

    const lineOf = (l: DeliveryLine): AlertLine => {
      const sp = state.supplierProducts.get(l.supplierProductId);
      const product = sp ? state.products.get(sp.productId) : undefined;
      return {
        lineId: l.id,
        supplierProductId: l.supplierProductId,
        productId: product?.id ?? null,
        productName: product?.name ?? '',
        saleUnit: product?.saleUnit ?? 'piece',
        packCount: l.packCount,
        quantity: quantityOf(state, l),
        lotNumber: l.lotNumber,
        expiry: l.expiry,
        deviceId: state.lineDevices.get(l.id) ?? '',
        lotIds: [...(stocked.get(l.id) ?? [])].sort(cmp),
      };
    };
    const lotsOf = (lotIds: Id[]): AlertLot[] =>
      distinct(lotIds).flatMap((lotId) => {
        const lot = state.lots.get(lotId);
        if (!lot) return [];
        const product = state.products.get(lot.productId);
        return [
          {
            lotId,
            productId: lot.productId,
            productName: product?.name ?? '',
            saleUnit: product?.saleUnit ?? 'piece',
            lotNumber: lot.lotNumber,
            expiry: lot.expiry,
            quantity: state.receivedByLot.get(lotId) ?? 0,
            deviceId: state.deliveryLots.get(id)?.find((l) => l.lotId === lotId)?.deviceId ?? '',
          },
        ];
      });
    const validationIds = validations.map((v) => v.eventId).sort(cmp);
    const push = (
      code: DeliveryIssueKind,
      key: string,
      lines: AlertLine[],
      lots: AlertLot[],
      others: string[] = [],
    ) => {
      const issueId = `delivery:${code}:${id}:${key}`;
      if (state.settledIssues.has(issueId)) return;
      const devices = [
        ...lines.map((l) => l.deviceId),
        ...lots.map((l) => l.deviceId),
        ...validations.map((v) => v.deviceId),
        ...others,
      ];
      out.push({
        issueId,
        code,
        deliveryId: id,
        supplierId: d.delivery.supplierId,
        supplierName: state.suppliers.get(d.delivery.supplierId)?.name ?? '',
        deliveryNoteNumber: d.delivery.deliveryNoteNumber,
        date: d.delivery.date,
        lines,
        lots,
        validations: validations.map(({ eventId, deviceId, actor, at }) => ({
          eventId,
          deviceId,
          actor,
          at,
        })),
        devices: distinct(devices.filter((x) => x !== '')),
      });
    };

    if (validations.length > 1) {
      const all = (state.deliveryLots.get(id) ?? []).map((l) => l.lotId);
      push('validated_twice', validationIds.join('+'), [], lotsOf(all));
    }
    for (const [root, family] of [...families].sort((a, b) => cmp(a[0], b[0]))) {
      const versionLots = d.lineHistory
        .filter((l) => rootOf(l, byId) === root)
        .flatMap((l) => stocked.get(l.id) ?? []);
      if (family.length > 1) {
        const lines = family.map(lineOf).sort((a, b) => cmp(a.lineId, b.lineId));
        const key = `${lines.map((l) => l.lineId).join('+')}:${validationIds.join('+')}`;
        push('line_changed_twice', key, lines, lotsOf(versionLots));
      } else if (validations.length > 0 && !stocked.has(family[0]!.id)) {
        const code = versionLots.length > 0 ? 'line_changed_not_stocked' : 'line_not_stocked';
        push(code, family[0]!.id, [lineOf(family[0]!)], lotsOf(versionLots));
      }
    }
    // Only a validation can have stocked a removed line, and one that knew of the removal did not.
    const dropped = new Map<Id, DeliveryLine[]>();
    for (const l of d.lineHistory) {
      if (!stocked.has(l.id) || !removed(l)) continue;
      const root = rootOf(l, byId);
      dropped.set(root, [...(dropped.get(root) ?? []), l]);
    }
    for (const [root, versions] of [...dropped].sort((a, b) => cmp(a[0], b[0]))) {
      const lines = versions.map(lineOf).sort((a, b) => cmp(a.lineId, b.lineId));
      const removers = d.lineHistory
        .filter((l) => rootOf(l, byId) === root)
        .flatMap((l) => [...(state.lineRemovers.get(l.id) ?? [])]);
      push(
        'line_removed_but_stocked',
        `${lines.map((l) => l.lineId).join('+')}:${validationIds.join('+')}`,
        lines,
        lotsOf(lines.flatMap((l) => l.lotIds)),
        removers,
      );
    }
  }
  return out.sort(
    (a, b) => cmp(a.date, b.date) || cmp(a.deliveryId, b.deliveryId) || cmp(a.issueId, b.issueId),
  );
}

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
    const issueId = `opening:${pendingId ?? group.replace('\u0000', ':')}:${distinct(lots.map((l) => l.lotId)).join('+')}`;
    if (state.settledIssues.has(issueId)) continue;
    out.push({
      issueId,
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
