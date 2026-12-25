// Turning an order into lines for the till at pickup (D3, invariants 3 and 4).
import { labelPriceGrams } from '../pos/label.js';
import type { DraftLine } from '../pos/draft.js';
import { priceLine } from '../pos/line.js';
import type { OrderPriceRef } from '../types/entities.js';
import type { Order, OrderLine } from './types.js';

export interface CurrentPrice {
  unitPriceMicros: number;
  priceSnapshotId: string;
  vatBps: number;
}

interface TillLineBase {
  /** Index of the order line. */
  lineIndex: number;
  productId: string;
  label: string;
  vatBps: number;
  /** min(frozen, current) price, per piece or per kg. */
  unitPriceMicros: number;
  /** Till price snapshot the price refers to. */
  priceSnapshotId: string;
  /**
   * True when `unitPriceMicros` is not the price of `priceSnapshotId` (frozen promo price): a
   * draft line pinning the snapshot alone would charge the wrong amount.
   */
  priceOverride: boolean;
  /**
   * Present when the frozen price is lower than the current one: copy it to the draft line
   * (`DraftLine.orderPrice`), so the till charges it and records it on the sale.
   */
  orderPrice?: OrderPriceRef;
}

export type TillLine = TillLineBase &
  (
    | { kind: 'unit'; quantityMilli: number }
    /** « à peser »: no weight until the scale gives one (invariant 4). */
    | { kind: 'weight'; toWeigh: true; requestedGrams: number }
  );

export interface TillDraft {
  orderId: string;
  orderNumber: string;
  lines: TillLine[];
  skippedLineIndexes: number[];
}

function priceFor(line: OrderLine, orderId: string, current: CurrentPrice | undefined) {
  const frozen = line.priceSnapshot;
  if (current && current.unitPriceMicros <= frozen.unitPriceTtcMicros) {
    return {
      unitPriceMicros: current.unitPriceMicros,
      priceSnapshotId: current.priceSnapshotId,
      vatBps: current.vatBps,
      priceOverride: false,
    };
  }
  return {
    unitPriceMicros: frozen.unitPriceTtcMicros,
    priceSnapshotId: frozen.id,
    vatBps: current?.vatBps ?? frozen.vatBps,
    priceOverride: frozen.unitPriceTtcMicros !== frozen.listPriceTtcMicros,
    orderPrice: {
      orderId,
      unitPriceTtcMicros: frozen.unitPriceTtcMicros,
      snapshotId: frozen.id,
    },
  };
}

/** Unavailable lines are skipped. `currentPrices` is keyed by product id. */
export function orderToTillDraft(
  order: Order,
  currentPrices: Readonly<Record<string, CurrentPrice>>,
): TillDraft {
  const lines: TillLine[] = [];
  order.lines.forEach((line, lineIndex) => {
    if (order.unavailableLineIndexes.includes(lineIndex)) return;
    const base = {
      lineIndex,
      productId: line.productId,
      label: line.priceSnapshot.label,
      ...priceFor(line, order.id, currentPrices[line.productId]),
    };
    lines.push(
      line.kind === 'unit'
        ? { ...base, kind: 'unit', quantityMilli: line.quantity }
        : { ...base, kind: 'weight', toWeigh: true, requestedGrams: line.quantity },
    );
  });
  return {
    orderId: order.id,
    orderNumber: order.number,
    lines,
    skippedLineIndexes: [...order.unavailableLineIndexes],
  };
}

/** A weighed line of a pickup: charged only once read on the scale (invariant 4). */
export interface PickupWeighLine {
  productId: string;
  label: string;
  requestedGrams: number;
  unitPriceMicros: number;
  priceSnapshotId: string;
  orderPrice?: OrderPriceRef;
}

/**
 * What an open ticket (`TicketDraft.order`) remembers of the order being collected. Device-local,
 * never part of an event. No personal data.
 */
export interface PickupContext {
  orderId: string;
  number: string;
  /** Products of the served lines. */
  productIds: string[];
  weigh: PickupWeighLine[];
  /** Weighed products the cashier left out of this pickup. */
  skipped: string[];
}

/** Pickup context of a till draft: every served weighed line, none skipped. */
export function pickupContext(till: TillDraft): PickupContext {
  return {
    orderId: till.orderId,
    number: till.orderNumber,
    productIds: till.lines.map((l) => l.productId),
    weigh: till.lines.flatMap((l) =>
      l.kind === 'weight'
        ? [
            {
              productId: l.productId,
              label: l.label,
              requestedGrams: l.requestedGrams,
              unitPriceMicros: l.unitPriceMicros,
              priceSnapshotId: l.priceSnapshotId,
              ...(l.orderPrice ? { orderPrice: l.orderPrice } : {}),
            },
          ]
        : [],
    ),
    skipped: [],
  };
}

/**
 * D12: puts the pickup's order price on the line about to be added for a weighed product still to
 * weigh: a scale weighing or a scanned weight or price label. Other lines come back unchanged.
 * Pass the weighed lines not yet on the ticket. The weight itself is never touched (invariant 4).
 */
export function withOrderPrice(line: DraftLine, pending: readonly PickupWeighLine[]): DraftLine {
  if (line.kind !== 'weight' && line.kind !== 'label_weight' && line.kind !== 'label_price')
    return line;
  const w = pending.find((p) => p.productId === line.productId);
  if (!w) return line;
  const price = w.orderPrice ? { orderPrice: w.orderPrice } : {};
  // A label keeps its own snapshot pin; a weighing is pinned to the order's.
  return line.kind === 'weight'
    ? { ...line, snapshotId: w.priceSnapshotId, ...price }
    : { ...line, ...price };
}

/** A scanned label of a kg product: its weight (printed or in the print records), else its amount. */
export type ScannedLabel = { grams: number } | { amountMicros: number };

export interface OrderLabelCharge {
  /** Net grams charged per kg at the order price. */
  grams: number;
  /** True when the grams come from the label amount, not from a weight. */
  derived: boolean;
}

/**
 * D12: how a label is charged at the order price. Null when the order price does not apply and the
 * label is charged as usual: it is not lower than the current price per kg, or (price label) no
 * weight can be derived, or the result would exceed the amount on the label.
 * A price label's grams are derived from the current price, as for its stock estimate.
 */
export function orderLabelCharge(
  label: ScannedLabel,
  orderPerKgMicros: number,
  currentPerKgMicros: number | null,
): OrderLabelCharge | null {
  if (currentPerKgMicros !== null && currentPerKgMicros <= orderPerKgMicros) return null;
  if ('grams' in label) return { grams: label.grams, derived: false };
  const { amountMicros } = label;
  // Labels are whole cents; anything else is left to the usual path, which refuses it.
  if (amountMicros % 10_000 !== 0) return null;
  const grams = labelPriceGrams(amountMicros, currentPerKgMicros);
  if (grams === null || grams <= 0) return null;
  const charged = priceLine({
    kind: 'label_weight',
    productId: '',
    grams,
    pricePerKgMicros: orderPerKgMicros,
    vatBps: 0,
  });
  return charged.ok && charged.value.totalMicros <= amountMicros ? { grams, derived: true } : null;
}
