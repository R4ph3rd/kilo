import type { Micros } from '../money.js';
import type { Grams, MilliUnits } from '../quantity.js';
import type {
  CodeAlias,
  Container,
  ContainerFill,
  Delivery,
  DeliveryLine,
  Id,
  IsoDate,
  Lot,
  PrintJob,
  Product,
  Sale,
  Supplier,
  SupplierProduct,
  User,
} from '../types/entities.js';

export type StockReason = 'reception' | 'sale' | 'loss' | 'inventory' | 'return';

/** Payload per event type. Single source of truth for the KiloEvent union. */
export interface EventPayloads {
  'supplier.created': { supplier: Supplier };
  'product.created': { product: Product };
  'product.updated': { productId: Id; changes: Partial<Omit<Product, 'id'>> };
  'supplier_product.created': { supplierProduct: SupplierProduct };
  'supplier_product.price_updated': {
    supplierProductId: Id;
    purchasePriceHtMicros: Micros;
    previousMicros: Micros;
    deliveryId: Id | null;
  };
  'code_alias.created': { alias: CodeAlias };
  'delivery.opened': { delivery: Delivery };
  'delivery.line_added': { line: DeliveryLine };
  'delivery.validated': { deliveryId: Id };
  'lot.created': { lot: Lot };
  'container.created': { container: Container };
  'container.filled': { fill: ContainerFill };
  'stock.moved': {
    lotId: Id;
    productId: Id;
    /** Signed. Grams for kg products, milli-units for piece products. */
    quantity: Grams | MilliUnits;
    reason: StockReason;
    refId: Id | null;
    /** Free text, e.g. the reason of a loss. */
    note?: string | null;
  };
  'price.proposed': {
    proposalId: Id;
    productId: Id;
    costMicros: Micros;
    priceTtcMicros: Micros;
    unitPriceMicros: Micros;
    origin: string;
  };
  'price.validated': { proposalId: Id; snapshotId: Id; productId: Id; validFrom: IsoDate };
  'price.rejected': { proposalId: Id; reason: string | null };
  'sale.completed': { sale: Sale };
  'sale.refunded': {
    refundId: Id;
    saleId: Id;
    lines: { saleLineId: Id; quantity: Grams | MilliUnits; amountMicros: Micros }[];
    totalMicros: Micros;
  };
  'cash.drawer_opened': { reason: 'sale' | 'manual' };
  'day.closed': { day: string; salesCount: number; totalMicros: Micros; headHash: string };
  'month.closed': { month: string; salesCount: number; totalMicros: Micros; headHash: string };
  'label.queued': { job: PrintJob };
  'label.printed': { jobId: Id };
  'user.created': { user: User };
  'settings.changed': { key: string; value: string | number | boolean | null };
  'correction.recorded': { correctsEventId: Id; reason: string; note: string | null };
}

export type KiloEventType = keyof EventPayloads;

export interface EventBase {
  id: Id;
  storeId: string;
  deviceId: string;
  /** Per-device sequence, starting at 1. */
  seq: number;
  /** UTC ISO 8601. */
  at: IsoDate;
  /** User id or 'system'. */
  actor: string;
  prevHash: string;
  hash: string;
}

export type EventOf<T extends KiloEventType> = EventBase & { type: T; payload: EventPayloads[T] };

export type KiloEvent = { [T in KiloEventType]: EventOf<T> }[KiloEventType];

/** What a caller supplies; the store assigns id, storeId, deviceId, seq, at, prevHash, hash. */
export type EventDraft = {
  [T in KiloEventType]: { type: T; actor: string; payload: EventPayloads[T] };
}[KiloEventType];

export type UnhashedEvent = {
  [T in KiloEventType]: Omit<EventOf<T>, 'hash' | 'prevHash'>;
}[KiloEventType];
