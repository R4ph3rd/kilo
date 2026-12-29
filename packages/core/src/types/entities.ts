import type { Micros } from '../money.js';
import type { Bps, Grams, MilliUnits } from '../quantity.js';

/** ULID-like string identifier. */
export type Id = string;
/** UTC ISO 8601 timestamp. */
export type IsoDate = string;

export function newId(): Id {
  return globalThis.crypto.randomUUID();
}

export type SaleUnit = 'kg' | 'piece';
export type DlcKind = 'DLC' | 'DDM' | 'none';
export type ProductKind = 'packaged' | 'produce' | 'bulk';
export type UserRole = 'manager' | 'cashier' | 'receiver';

/** Identity of an entity in the system it was imported from (K-PLT-151). */
export interface ExternalRef {
  source: string;
  id: string;
}

export interface Supplier {
  /** Set on creation by an import. */
  externalRef?: ExternalRef;
  id: Id;
  name: string;
  siret: string | null;
  leadTimeDays: number | null;
}

export interface Product {
  id: Id;
  externalRef?: ExternalRef;
  /**
   * Allergen data is missing (« non renseigné »), which is not « no allergen »: `allergens` is
   * then empty and means nothing. Absent: `allergens` is the full list.
   */
  allergensUnknown?: boolean;
  name: string;
  category: string;
  kind: ProductKind;
  saleUnit: SaleUnit;
  vatBps: Bps;
  allergens: string[];
  defaultOrigin: string | null;
  dlcKind: DlcKind;
  /** In-store weighed-label item code (1 to 13 digits), unique per store. */
  itemCode?: string;
  /** Expected loss (freinte), bps in [0, 10000). Absent means 0. Feeds the cost of the product. */
  lossBps?: Bps;
  /**
   * Low-stock threshold in the stock unit (grams for kg products, milli-units for pieces),
   * integer >= 0. Absent: only the average-sales rule applies (K-POS-022).
   */
  lowStockThreshold?: number;
}

export interface SupplierProduct {
  id: Id;
  externalRef?: ExternalRef;
  supplierId: Id;
  productId: Id;
  supplierCode: string | null;
  gtin: string | null;
  /** Packaging, e.g. 10 kg bag or carton of 12. */
  packSizeGrams: Grams | null;
  packSizeUnits: MilliUnits | null;
  purchasePriceHtMicros: Micros;
}

export type CodeType = 'EAN-13' | 'GS1-128' | 'DataMatrix' | 'QR';

export interface CodeAlias {
  id: Id;
  rawCode: string;
  codeType: CodeType;
  supplierProductId: Id;
}

export interface Delivery {
  id: Id;
  supplierId: Id;
  deliveryNoteNumber: string;
  date: IsoDate;
  status: 'open' | 'validated';
}

export interface DeliveryLine {
  id: Id;
  deliveryId: Id;
  supplierProductId: Id;
  packCount: number;
  netWeightGrams: Grams | null;
  netUnits: MilliUnits | null;
  priceMicros: Micros;
  lotNumber: string | null;
  expiry: IsoDate | null;
  origin: string | null;
  /** Set when the line replaces an earlier draft line (never mutated: a new event). */
  replaces?: Id | null;
  expiryKind?: DlcKind | null;
  /** Raw scanned code, turned into a code alias at validation when new. */
  scannedCode?: string | null;
  toBin?: boolean;
  binId?: Id | null;
}

export interface Lot {
  id: Id;
  productId: Id;
  supplierProductId: Id;
  /** Supplier lot number or generated internal lot. */
  lotNumber: string;
  internal: boolean;
  expiry: IsoDate | null;
  expiryKind: DlcKind;
  origin: string | null;
  receivedAt: IsoDate;
  deliveryId: Id | null;
}

export interface Container {
  id: Id;
  qrCode: string;
  productId: Id | null;
  label?: string | null;
  tareGrams?: Grams | null;
}

export interface ContainerFill {
  id: Id;
  containerId: Id;
  lotId: Id;
  filledAt: IsoDate;
  quantityGrams: Grams;
}

export type PriceRuleScope = 'product' | 'category' | 'default';

export interface PriceRule {
  id: Id;
  scope: PriceRuleScope;
  /** Product id or category name; null for the default rule. */
  scopeRef: string | null;
  targetMarginBps: Bps;
  floorMarginBps: Bps;
  roundingStepMicros: Micros;
  shrinkageBps: Bps;
}

export interface PriceSnapshot {
  id: Id;
  productId: Id;
  costMicros: Micros;
  /** Price incl. VAT per sale unit. */
  priceTtcMicros: Micros;
  /** Price per kilo (or per piece for piece products). */
  unitPriceMicros: Micros;
  at: IsoDate;
  origin: string;
}

export type PaymentMethod = 'cash' | 'card' | 'cheque' | 'voucher';

export interface LotAllocation {
  lotId: Id;
  quantity: Grams | MilliUnits;
  /** True when part of the quantity exceeded the theoretical stock of the lot. */
  oversold?: boolean;
}

/** VAT breakdown for one rate. All amounts in micros, TTC amounts after discounts. */
export interface VatBreakdownLine {
  vatBps: Bps;
  baseHtMicros: Micros;
  vatMicros: Micros;
  ttcMicros: Micros;
}

/** A discount recorded on a sale, at ticket level or on one line. */
export interface SaleDiscount {
  scope: 'ticket' | 'line';
  /** Set when scope is 'line'. */
  lineId?: Id;
  type: 'percent' | 'amount';
  /** Name of the preset the discount came from (« Anti-gaspi »), frozen with the sale. */
  label?: string;
  /** Set when type is 'percent'. */
  bps?: Bps;
  /** Discount actually applied, micros. */
  amountMicros: Micros;
}

/**
 * FISCAL (placeholder M9-9): the frozen price of an online order charged on a till line because
 * it was lower than the current price (D3, D11). Recorded on the line, never changed (invariant 3).
 */
export interface OrderPriceRef {
  orderId: Id;
  /** Frozen unit price of the order line: per piece or per kg, TTC. */
  unitPriceTtcMicros: number;
  /** Till price snapshot frozen on the order line. */
  snapshotId: Id;
}

export interface SaleLine {
  id: Id;
  productId: Id;
  unit: SaleUnit;
  /** Grams for kg products, milli-units for piece products. Scale weight, never altered. */
  quantity: Grams | MilliUnits;
  /** Frozen unit price (invariant 3). */
  unitPriceMicros: Micros;
  priceSnapshotId: Id;
  vatBps: Bps;
  /** TTC total after the line discount. */
  totalMicros: Micros;
  allocations: LotAllocation[];
  /** Sales mode of the line. Optional for events written before M2. */
  kind?: 'unit' | 'weight' | 'free' | 'label_price' | 'label_weight';
  /** Weighed lines: gross scale weight as read, and tare (invariant 4: never altered). */
  grossGrams?: Grams;
  tareGrams?: Grams;
  /** Weighed lines: `'manual'` when the weight was typed (trial store only), else the scale. */
  weightSource?: 'scale' | 'manual';
  /** Line-level discount applied, micros. */
  discountMicros?: Micros;
  /** Free-amount lines: the category sold on (productId is then `category:<id>`). */
  categoryId?: string;
  /**
   * Price label on a kg product: `quantity` (grams) is derived from the label amount and the price
   * per kg, NOT a scale reading (invariant 4). On a `label_price` line it is a stock estimate; on a
   * `label_weight` line (order price, D12) it is also what was charged.
   */
  quantityDerived?: boolean;
  /**
   * FISCAL (M9-9): set only on a price label charged at an order price (D12): the amount printed on
   * the label. Lets a recovered ticket rebuild the scanned line.
   */
  labelAmountMicros?: number;
  /** Label lines: the EAN-13 scanned (a label with this code counts as sold). */
  ean13?: string;
  /** Label lines: the label showed another price than the current one, which was charged. */
  labelPriceOutdated?: boolean;
  /** Label-price line on a kg product with no price snapshot: recorded unallocated, to check in stock. */
  stockFlag?: 'no_price_snapshot';
  /** Online order price charged on this line. Absent on older events and normal lines. */
  orderPrice?: OrderPriceRef;
}

export interface Sale {
  id: Id;
  at: IsoDate;
  lines: SaleLine[];
  totalMicros: Micros;
  payments: { method: PaymentMethod; amountMicros: Micros }[];
  /** Sequential per device and business day. */
  ticketNumber?: number;
  deviceId?: string;
  /** Business day (YYYY-MM-DD, Europe/Paris), advanced after a Z. */
  businessDay?: string;
  /** Lines cancelled before payment, kept for the record (FISCAL). */
  cancelledLines?: SaleLine[];
  discounts?: SaleDiscount[];
  vat?: VatBreakdownLine[];
  /** Change given back, from cash only. */
  changeMicros?: Micros;
  cashierId?: Id;
  /** FISCAL: perpetual grand total (net, micro-EUR) after this ticket. Part of the signed content. */
  grandTotalMicros?: Micros;
  /** FISCAL: register signature (base64url) and the previous ticket signature in the chain. */
  signature?: string;
  prevSignature?: string;
}

export type PosZone = 'pinned' | 'dynamic' | 'catalog';

export interface PosLayout {
  id: Id;
  name: string;
}

export interface PosTile {
  id: Id;
  layoutId: Id;
  zone: PosZone;
  productId: Id;
  position: number;
  score: number | null;
  reason: string | null;
}

export type PrintStatus = 'queued' | 'printed' | 'failed';

export interface PrintJob {
  id: Id;
  templateId: Id;
  productId: Id;
  priceSnapshotId: Id;
  lotId: Id | null;
  status: PrintStatus;
  /** Label kind. Absent on jobs queued before M3: read as `shelf`. */
  kind?: 'shelf' | 'weighed' | 'repack';
  /** Number of copies. Absent: 1. */
  copies?: number;
  /** Net weight in grams as read from the scale (weighed and repack jobs). Never altered. */
  netGrams?: number;
  /** Ingredients text (repack jobs). */
  ingredients?: string;
  /** Reprint queued by a price validation: the printed job whose label it replaces. */
  reprintOf?: Id;
}

export interface User {
  id: Id;
  name: string;
  role: UserRole;
}
