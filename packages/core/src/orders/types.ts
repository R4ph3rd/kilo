// Click & collect domain (« Commandes », M9). Pure: no I/O, serialisable plain data.
// Money is integer micro-EUR, quantities integer grams (bulk) or milli-units (pieces),
// timestamps UTC ISO 8601. NOTHING here carries personal data (D1): a customer is an opaque id.
import type { Id, IsoDate } from '../types/entities.js';
import type { Storefront, StorefrontProduct } from '../storefront/types.js';

/** `unit`: counted in milli-units. `weight`: bulk, requested grams, weighed at pickup. */
export type OrderLineKind = 'unit' | 'weight';

/** Price frozen at the time of ordering (invariant 3). */
export interface OrderPriceSnapshot {
  /** Id of the till price snapshot in force when ordering. */
  id: string;
  /** Price the customer was shown, TTC: per piece or per kg (the promo price when there is one). */
  unitPriceTtcMicros: number;
  /** Price of the till snapshot `id`. Differs from `unitPriceTtcMicros` only for a promo. */
  listPriceTtcMicros: number;
  vatBps: number;
  /** Product name as shown to the customer. */
  label: string;
}

export interface OrderRequestLine {
  productId: Id;
  kind: OrderLineKind;
  /** Milli-units (`unit`) or requested grams (`weight`). */
  quantity: number;
}

export interface OrderLine extends OrderRequestLine {
  priceSnapshot: OrderPriceSnapshot;
}

export interface PickupSlot {
  start: IsoDate;
  end: IsoDate;
}

/** What the store site sends. The customer identity is handled apart by the server. */
export interface OrderRequest {
  lines: OrderRequestLine[];
  slot: PickupSlot;
}

/** Opaque customer id. Never a name, phone or email. */
export interface CustomerRef {
  customerId: Id;
}

/** Short human order number, e.g. « K-4821 ». */
export type OrderNumber = string;

export type OrderStatus = 'placed' | 'accepted' | 'ready' | 'collected' | 'cancelled';
export type OrderCancelActor = 'store' | 'customer';
export const ORDER_CANCEL_REASONS = [
  'customer_request',
  'out_of_stock',
  'store_closed',
  'not_collected',
  'other',
] as const;
export type OrderCancelReason = (typeof ORDER_CANCEL_REASONS)[number];

export interface Order {
  id: Id;
  number: OrderNumber;
  customer: CustomerRef;
  slot: PickupSlot;
  lines: OrderLine[];
  /** Frozen at ordering time (bulk lines are estimates). */
  estimatedTotalMicros: number;
  /** Estimate without the lines marked unavailable. */
  availableTotalMicros: number;
  status: OrderStatus;
  /** Ascending indexes into `lines`. */
  unavailableLineIndexes: number[];
  placedAt: IsoDate;
  acceptedAt?: IsoDate;
  readyAt?: IsoDate;
  collectedAt?: IsoDate;
  cancelledAt?: IsoDate;
  cancelledBy?: OrderCancelActor;
  cancelReason?: OrderCancelReason;
  /** Ticket (sale id) of the pickup. */
  ticketId?: Id;
}

/** Weekday "0" (Monday) to "6" (Sunday): [open, close] as Europe/Paris « HH:MM », null = closed. */
export type OpeningHours = Record<string, [string, string] | null>;

export interface PickupRules {
  slotMinutes: number;
  minPrepMinutes: number;
  /** Days after today (Paris) that can be booked. 0 = today only. */
  maxDaysAhead: number;
}

export interface OrderSettings extends PickupRules {
  /** Online orders switched on. */
  enabled: boolean;
  openingHours: OpeningHours;
}

export interface OrderingProduct extends StorefrontProduct {
  vatBps: number;
  priceSnapshotId: string;
}

/** The storefront as the server sees it when taking an order. */
export interface OrderingStorefront extends Omit<Storefront, 'products'> {
  products: OrderingProduct[];
  ordering: OrderSettings;
}
