import type { SalesHistoryRow } from '../import/sales.js';
import type { DiscountSpec } from '../pos/line.js';
import type { LabelDocument } from '../labels/document.js';
import type { LabelTemplateConfig } from '../labels/template.js';
import type {
  OrderCancelActor,
  OrderCancelReason,
  OrderLine,
  OrderNumber,
  PickupSlot,
} from '../orders/types.js';
import type { Micros } from '../money.js';
import type { ClosureTotals, GrandTotals } from '../fiscal/totals.js';
import type { ZTotals } from '../pos/closing.js';
import type { DynamicParams, TileReason } from '../pos/score.js';
import type { Bps, Grams, MilliUnits } from '../quantity.js';
import type {
  StorefrontBanner,
  StorefrontOffer,
  StorefrontPickup,
  StorefrontProductSettings,
} from '../storefront/types.js';
import type {
  CodeAlias,
  DlcKind,
  ExternalRef,
  Container,
  ContainerFill,
  Delivery,
  DeliveryLine,
  Id,
  IsoDate,
  Lot,
  PrintJob,
  PaymentMethod,
  Product,
  Sale,
  SaleLine,
  VatBreakdownLine,
  Supplier,
  SupplierProduct,
  User,
} from '../types/entities.js';

/** PBKDF2 PIN credential. The PIN itself is never stored. */
export interface PinCredential {
  algo: 'PBKDF2-SHA256';
  iterations: number;
  /** Hex, 16 random bytes. */
  salt: string;
  /** Hex, 32 bytes. */
  hash: string;
}

export type PriceRuleLevel = 'product' | 'category' | 'store';

export const TECH_EVENT_KINDS = [
  'sign_in',
  'sign_out',
  'pin_failed',
  'closure',
  'archive',
  'audit',
  'export',
  'settings_changed',
  'software_version',
  'error',
  'register.replaced',
] as const;
export type TechEventKind = (typeof TECH_EVENT_KINDS)[number];

/** `opening`: stock taken over from a former system (K-PLT-151), `refId` = `opening:<source>`. */
export type StockReason = 'reception' | 'sale' | 'loss' | 'inventory' | 'return' | 'opening';

/** Payload per event type. Single source of truth for the KiloEvent union. */
export interface EventPayloads {
  'supplier.created': { supplier: Supplier };
  'product.created': { product: Product };
  'product.updated': {
    productId: Id;
    changes: Partial<Omit<Product, 'id' | 'itemCode' | 'lowStockThreshold' | 'externalRef'>> & {
      itemCode?: string | null;
      /** null clears the threshold. */
      lowStockThreshold?: number | null;
    };
  };
  'supplier_product.created': { supplierProduct: SupplierProduct };
  'supplier_product.price_updated': {
    supplierProductId: Id;
    purchasePriceHtMicros: Micros;
    previousMicros: Micros;
    deliveryId: Id | null;
  };
  'code_alias.created': { alias: CodeAlias };
  /** Correction of a code linked to the wrong product. `key` is its identity (`codeIdentity`). */
  'code_alias.reassigned': {
    supplierId: Id;
    key: string;
    fromSupplierProductId: Id;
    toSupplierProductId: Id;
    reason: string | null;
    /**
     * Events that claimed this code and were known when it was corrected. They lose to this
     * correction even when its device's clock is behind theirs.
     */
    supersedes?: Id[];
  };
  'delivery.opened': { delivery: Delivery };
  'delivery.line_added': { line: DeliveryLine };
  /**
   * A line of an open delivery is withdrawn (K-RCV-015). The line events stay in the log. Named
   * « cancelled »: the chain audit refuses type names that claim to remove history.
   */
  'delivery.line_cancelled': { deliveryId: Id; lineId: Id; reason: string | null };
  'delivery.validated': {
    deliveryId: Id;
    /** The lines stocked and the lot of each. Absent from validations written before M10. */
    lines?: { lineId: Id; lotId: Id }[];
  };
  /**
   * A person has dealt with a case two offline devices created (see `deliveryIssues` and
   * `openingConflicts`). It only hides the warning: no stock or line changes.
   */
  'issue.settled': { issueId: string; note: string };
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
    /** Reason `opening`: the « to complete » entry this movement resolves. */
    pendingId?: Id;
  };
  /** An existing entity is recognised as an entity of a former system (K-PLT-151). */
  'external_ref.linked': {
    entity: 'supplier' | 'product' | 'supplier_product';
    entityId: Id;
    externalRef: ExternalRef;
  };
  /**
   * Opening stock of a packaged product that lacks its lot or DLC/DDM: nothing is in stock until
   * they are entered (invariant 9).
   */
  'stock.opening_pending': {
    pendingId: Id;
    productId: Id;
    source: string;
    /** Grams or milli-units. */
    quantity: Grams | MilliUnits;
    lotNumber: string | null;
    expiry: IsoDate | null;
    expiryKind: DlcKind | null;
  };
  /**
   * FISCAL: one day of sales of a former till (K-PLT-156). Statistics only: never a Kilo ticket,
   * never numbered, signed or totalled. The latest event by (at, id) per (source, day) wins.
   */
  'sales_history.imported': {
    source: string;
    importId: Id;
    /** YYYY-MM-DD, Europe/Paris. */
    day: string;
    ticketCount?: number;
    rows: SalesHistoryRow[];
    /** The user included this day although Kilo has sales on it. */
    withKiloSales?: true;
  };
  'price.proposed': {
    proposalId: Id;
    productId: Id;
    costMicros: Micros;
    priceTtcMicros: Micros;
    unitPriceMicros: Micros;
    origin: string;
    /** Delivery that triggered the proposal (origin `delivery`). Absent on older events. */
    deliveryId?: Id | null;
    /** Proposal this one replaces when the manager adjusted the price. Absent otherwise. */
    adjustsProposalId?: Id | null;
  };
  /**
   * A margin rule at one level. `targetId` is the product id (level product), the category name
   * (level category) or null (level store). The latest write per (level, targetId) wins.
   */
  'price_rule.set': {
    level: PriceRuleLevel;
    targetId: string | null;
    targetMarginBps: Bps;
    floorMarginBps: Bps;
    /** Rounding step, micro-EUR (50 000 or 100 000). Absent: inherit from the next level. */
    stepMicros?: Micros | null;
  };
  'price.validated': { proposalId: Id; snapshotId: Id; productId: Id; validFrom: IsoDate };
  'price.rejected': { proposalId: Id; reason: string | null };
  'sale.completed': { sale: Sale };
  'sale.refunded': {
    refundId: Id;
    saleId: Id;
    lines: { saleLineId: Id; quantity: Grams | MilliUnits; amountMicros: Micros }[];
    totalMicros: Micros;
    /** How the money went back. Optional for events written before M2. */
    method?: PaymentMethod;
    /** VAT included in the refund, per rate. */
    vat?: VatBreakdownLine[];
    /** Business day (Europe/Paris, after the last Z) and device of the refund. */
    businessDay?: string;
    deviceId?: string;
    /** Per refunded line: true when the goods went back to stock. */
    restocked?: Id[];
    /** FISCAL: perpetual net grand total after this refund, and the signature chain. */
    grandTotalMicros?: Micros;
    signature?: string;
    prevSignature?: string;
  };
  // FISCAL: abandoned tickets with lines are recorded, never dropped.
  'sale.abandoned': {
    ticketId: Id;
    deviceId: string;
    businessDay: string;
    cashierId: Id | null;
    lines: SaleLine[];
    totalMicros: Micros;
    reason: string | null;
    /** When the lost ticket was opened (recovered tickets only); absent on older events. */
    openedAt?: string;
    /**
     * What the cashier had done to the ticket, so that recovery restores it (K-POS-036). Indexes
     * are positions in `lines`, which holds every line, cancelled ones included. All three are
     * absent on older events and when there is nothing to record.
     */
    cancelledLineIndexes?: number[];
    lineDiscounts?: { lineIndex: number; discount: NonNullable<DiscountSpec> }[];
    ticketDiscount?: NonNullable<DiscountSpec>;
    /** Online order that was being collected (K-PLT-140). Absent on older events. */
    orderId?: Id;
  };
  // FISCAL (placeholder): an abandoned ticket taken back into a new open ticket. Not a sale.
  'sale.recovered': {
    /** The abandoned ticket (`sale.abandoned.ticketId`). */
    abandonedTicketId: Id;
    /** The new open ticket (its draft id). */
    ticketId: Id;
    deviceId: string;
    businessDay: string;
    /** Products whose current price differs from the snapshot kept on the line. */
    priceChangedProductIds: Id[];
  };
  'cash.drawer_opened': { reason: 'sale' | 'manual' };
  // FISCAL: Z closing. `z` carries the Z totals (absent on events written before M2).
  'day.closed': {
    day: string;
    salesCount: number;
    totalMicros: Micros;
    headHash: string;
    z?: ZTotals;
    /** FISCAL: cash counted at closing and the gap (counted minus expected). Absent before M2. */
    countedCashMicros?: Micros;
    cashGapMicros?: Micros;
    deviceId?: string;
    /** FISCAL: perpetual grand totals after this Z, and the signature chain. Absent before M4. */
    grand?: GrandTotals;
    signature?: string;
    prevSignature?: string;
  };
  // FISCAL: month closure. All fields after `headHash` are absent on events written before M4.
  'month.closed': {
    month: string;
    salesCount: number;
    totalMicros: Micros;
    headHash: string;
    totals?: ClosureTotals;
    grand?: GrandTotals;
    deviceId?: string;
    signature?: string;
    prevSignature?: string;
  };
  // FISCAL: calendar year closure, same shape as the month closure. `year` is YYYY.
  'year.closed': {
    year: string;
    salesCount: number;
    totalMicros: Micros;
    headHash: string;
    totals?: ClosureTotals;
    grand?: GrandTotals;
    deviceId?: string;
    signature?: string;
    prevSignature?: string;
  };
  // FISCAL: public key of a register; its signatures are verified against it.
  'device.key_registered': {
    deviceId: string;
    publicKeyJwk: Record<string, unknown>;
    algorithm: 'ECDSA-P256-SHA256';
  };
  // FISCAL: a receipt reprint, marked DUPLICATA n° copyNumber.
  'ticket.duplicated': { saleId: Id; copyNumber: number };
  // FISCAL: signed archive of a closed period.
  'archive.created': {
    period: string;
    eventCount: number;
    firstHash: string;
    lastHash: string;
    manifestHash: string;
    signature: string;
  };
  // FISCAL: technical events journal (JET) entry.
  'tech.event': {
    kind: TechEventKind;
    detail?: string | null;
    /** Kind `register.replaced`: the device id of the register this workstation replaces. */
    replacedDeviceId?: string;
    reason?: string | null;
  };
  'label.queued': { job: PrintJob };
  /**
   * Binds a queued job to a validated price snapshot (a `NO_SNAPSHOT` job whose price was pending).
   * The job's effective snapshot is the binding when there is one. Written by the price validation
   * commands, in the same append as `price.validated`.
   */
  'label.bound': { jobId: Id; snapshotId: Id };
  /**
   * A label job went to the printer. `document` and `template` freeze exactly what was printed
   * (invariant 3); `snapshotId` is the price snapshot it came from. A reprint carries
   * `reprint: true` and repeats the original values. All new fields are absent on older events.
   */
  'label.printed': {
    jobId: Id;
    snapshotId?: Id;
    templateId?: Id;
    template?: LabelTemplateConfig;
    document?: LabelDocument;
    copies?: number;
    reprint?: boolean;
  };
  /** Stored label template. The latest save per kind is the active one (defaults otherwise). */
  'label_template.saved': { template: LabelTemplateConfig };
  'user.created': { user: User; credential?: PinCredential };
  'user.pin_changed': { userId: Id; credential: PinCredential };
  'settings.changed': { key: string; value: string | number | boolean | null };
  /** Result of one dynamic grid recompute (K-POS-022): replayable, the latest one is shown. */
  'grid.computed': {
    /** `stock`: a product of the grid ran out (additive, M4 fix; older events stay valid). */
    trigger: 'opening' | 'delivery' | 'nightly' | 'stock';
    at: IsoDate;
    params: DynamicParams;
    tiles: { productId: Id; reason: TileReason; score: string }[];
  };
  'correction.recorded': { correctsEventId: Id; reason: string; note: string | null };
  /** Online settings of a product (« Boutique en ligne »). Latest write per product wins. */
  'storefront.product_set': { settings: StorefrontProductSettings };
  /** A promo banner, created or edited; `removed: true` retires it (never deleted). */
  'storefront.banner_set': { banner: StorefrontBanner };
  /** An offer (panier or percentage), created or edited; `removed: true` retires it. */
  'storefront.offer_set': { offer: StorefrontOffer };
  /** Public business info of the store for click and collect. Latest write wins. */
  'storefront.pickup_set': { pickup: StorefrontPickup };
  // Click and collect (M9). No personal data, ever (D1): customers are opaque ids.
  /** Written by the server. Lines carry their frozen price snapshot (invariant 3). */
  'order.placed': {
    orderId: Id;
    number: OrderNumber;
    customerId: Id;
    slot: PickupSlot;
    lines: OrderLine[];
    estimatedTotalMicros: number;
  };
  'order.accepted': { orderId: Id };
  'order.line_unavailable': { orderId: Id; lineIndex: number };
  'order.ready': { orderId: Id };
  'order.collected': { orderId: Id; ticketId: Id };
  'order.cancelled': { orderId: Id; by: OrderCancelActor; reason: OrderCancelReason };
  'customer.registered': { customerId: Id };
  /** RGPD: the server blanks the personal fields of this customer. */
  'customer.erased': { customerId: Id };
}

export type KiloEventType = keyof EventPayloads;

const EVENT_TYPE_MAP: { [T in KiloEventType]: true } = {
  'supplier.created': true,
  'product.created': true,
  'product.updated': true,
  'supplier_product.created': true,
  'supplier_product.price_updated': true,
  'code_alias.created': true,
  'code_alias.reassigned': true,
  'delivery.opened': true,
  'delivery.line_added': true,
  'delivery.line_cancelled': true,
  'delivery.validated': true,
  'issue.settled': true,
  'lot.created': true,
  'container.created': true,
  'container.filled': true,
  'stock.moved': true,
  'external_ref.linked': true,
  'stock.opening_pending': true,
  'sales_history.imported': true,
  'price.proposed': true,
  'price_rule.set': true,
  'price.validated': true,
  'price.rejected': true,
  'sale.completed': true,
  'sale.refunded': true,
  'sale.abandoned': true,
  'sale.recovered': true,
  'cash.drawer_opened': true,
  'day.closed': true,
  'month.closed': true,
  'year.closed': true,
  'device.key_registered': true,
  'ticket.duplicated': true,
  'archive.created': true,
  'tech.event': true,
  'label.queued': true,
  'label.bound': true,
  'label.printed': true,
  'label_template.saved': true,
  'user.created': true,
  'user.pin_changed': true,
  'settings.changed': true,
  'grid.computed': true,
  'correction.recorded': true,
  'storefront.product_set': true,
  'storefront.banner_set': true,
  'storefront.offer_set': true,
  'storefront.pickup_set': true,
  'order.placed': true,
  'order.accepted': true,
  'order.line_unavailable': true,
  'order.ready': true,
  'order.collected': true,
  'order.cancelled': true,
  'customer.registered': true,
  'customer.erased': true,
};

/** Runtime list of every known event type (compile-time exhaustive). */
export const KILO_EVENT_TYPES: readonly KiloEventType[] = Object.keys(
  EVENT_TYPE_MAP,
) as KiloEventType[];

export function isKiloEventType(value: unknown): value is KiloEventType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(EVENT_TYPE_MAP, value);
}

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
