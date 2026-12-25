import type { OrderPriceRef, PaymentMethod } from '../types/entities.js';
import type { PickupContext } from '../orders/till.js';
import type { DiscountSpec } from './line.js';

interface DraftLineBase {
  /** Line-level discount. */
  discount?: DiscountSpec;
}

/**
 * A line of an open ticket, as the register holds it. Prices and VAT are NOT supplied by the
 * caller except for free-amount lines: they come from the frozen price snapshot (invariant 3),
 * `snapshotId` pinning the snapshot the cashier saw (latest when absent).
 */
export type DraftLine =
  | (DraftLineBase & {
      kind: 'unit';
      productId: string;
      quantityMilli: number;
      snapshotId?: string;
      /** Line of a ready online order: charged when lower than the current price. */
      orderPrice?: OrderPriceRef;
    })
  | (DraftLineBase & {
      kind: 'weight';
      productId: string;
      /** Gross scale weight, passed through unchanged (invariant 4). */
      grossGrams: number;
      /**
       * `'manual'`: weight typed by hand, accepted only on a trial store (`store.trial`).
       * Absent or `'scale'`: read from the scale, never modified.
       */
      weightSource?: 'scale' | 'manual';
      /** Typed tare. Wins over the container's tare when both are given. */
      tareGrams?: number;
      containerId?: string;
      snapshotId?: string;
      /** Line of a ready online order: charged when lower than the current price. */
      orderPrice?: OrderPriceRef;
    })
  | (DraftLineBase & { kind: 'free'; categoryId: string; amountMicros: number; vatBps: number })
  | (DraftLineBase & {
      kind: 'label_price';
      productId: string;
      amountMicros: number;
      /** EAN-13 as scanned: lets the till find the print record of the label. */
      ean13?: string;
      /** D12: label of a ready order's bulk line, charged at this price when lower. */
      orderPrice?: OrderPriceRef;
    })
  | (DraftLineBase & {
      kind: 'label_weight';
      productId: string;
      grams: number;
      snapshotId?: string;
      /** EAN-13 as scanned: lets the till find the print record of the label. */
      ean13?: string;
      /** D12: label of a ready order's bulk line, charged at this price when lower. */
      orderPrice?: OrderPriceRef;
    });

export interface DraftPayment {
  method: PaymentMethod;
  amountMicros: number;
}

/** An open ticket. Held drafts are this shape, stored outside the event log. */
export interface TicketDraft {
  /**
   * Ticket id, set when the first line is added. It is the sale id and the idempotency key of
   * `completeSale`, `abandonTicket` and `recoverOpenTicket`.
   */
  id?: string;
  lines: DraftLine[];
  /** Abandoned ticket this one was recovered from (`recoverAbandonedTicket`). */
  recoveredFrom?: string;
  /** Indexes into `lines` cancelled before payment (recorded, FISCAL). */
  cancelledLineIndexes?: number[];
  /** Ticket-level discount. */
  discount?: DiscountSpec;
  payments?: DraftPayment[];
  cashierId?: string;
  /** Online order being collected on this ticket (kept with held and open drafts). */
  order?: PickupContext;
}
