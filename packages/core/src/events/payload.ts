import { MAX_SALES_ROWS_PER_DAY } from '../import/sales.js';
import { isOrderNumber } from '../orders/number.js';
import { ORDER_CANCEL_REASONS } from '../orders/types.js';
import { validateDynamicParams } from '../pos/score.js';
import {
  isIsoUtc,
  validateBanner,
  validateOffer,
  validatePickup,
  validateProductSettings,
} from '../storefront/validate.js';
import { isKiloEventType, TECH_EVENT_KINDS, type KiloEventType } from './types.js';

/**
 * Per-type payload guards for untrusted events (remote import, server ingest, local append).
 * Money and quantities must be safe integers (never floats); ids and names must be non-empty
 * strings. Each guard returns the first problem found, or undefined when the payload is fine.
 */
type Check = (v: unknown) => string | undefined;
type Shape = Record<string, Check>;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const str: Check = (v) => (typeof v === 'string' && v !== '' ? undefined : 'non-empty string');
const anyStr: Check = (v) => (typeof v === 'string' ? undefined : 'string');
const int: Check = (v) => (Number.isSafeInteger(v) ? undefined : 'integer');
const nonNegInt: Check = (v) =>
  Number.isSafeInteger(v) && (v as number) >= 0 ? undefined : 'integer >= 0';
const posInt: Check = (v) =>
  Number.isSafeInteger(v) && (v as number) > 0 ? undefined : 'integer > 0';
const bool: Check = (v) => (typeof v === 'boolean' ? undefined : 'boolean');
const oneOf =
  (...values: string[]): Check =>
  (v) =>
    typeof v === 'string' && values.includes(v) ? undefined : `one of ${values.join('|')}`;
const nullable =
  (c: Check): Check =>
  (v) =>
    v === null ? undefined : c(v);
/** Optional: may be absent, undefined or null. */
const optional =
  (c: Check): Check =>
  (v) =>
    v === undefined || v === null ? undefined : c(v);
const arrayOf =
  (c: Check): Check =>
  (v) => {
    if (!Array.isArray(v)) return 'array';
    for (let i = 0; i < v.length; i++) {
      const p = c(v[i]);
      if (p) return `[${i}]: ${p}`;
    }
    return undefined;
  };
const obj =
  (s: Shape): Check =>
  (v) => {
    if (!isObj(v)) return 'object';
    for (const [key, check] of Object.entries(s)) {
      const p = check(v[key]);
      if (p) return `${key}: ${p}`;
    }
    return undefined;
  };
/** Partial object: only the keys present are checked, none may be unknown. */
const partial =
  (s: Shape): Check =>
  (v) => {
    if (!isObj(v)) return 'object';
    for (const [key, val] of Object.entries(v)) {
      const check = s[key];
      if (!check) return `${key}: unknown field`;
      const p = check(val);
      if (p) return `${key}: ${p}`;
    }
    return undefined;
  };

const bpsBelow100: Check = (v) =>
  Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) < 10000
    ? undefined
    : 'bps in [0, 10000)';
const oneOf50_100: Check = (v) =>
  v === 50_000 || v === 100_000 ? undefined : 'step 50000 or 100000 micro-EUR';

const dlcKind = oneOf('DLC', 'DDM', 'none');
const qty = int;

const externalRef = obj({ source: str, id: str });
const supplier = obj({
  id: str,
  name: str,
  siret: optional(anyStr),
  leadTimeDays: optional(int),
  externalRef: optional(externalRef),
});
const productFields: Shape = {
  id: str,
  name: str,
  category: anyStr,
  kind: oneOf('packaged', 'produce', 'bulk'),
  saleUnit: oneOf('kg', 'piece'),
  vatBps: nonNegInt,
  allergens: arrayOf(anyStr),
  defaultOrigin: optional(anyStr),
  dlcKind,
  lossBps: optional((v) =>
    Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) < 10000
      ? undefined
      : 'loss bps in [0, 10000)',
  ),
  itemCode: optional((v) =>
    typeof v === 'string' && /^\d{1,13}$/.test(v) ? undefined : 'item code: 1 to 13 digits',
  ),
  lowStockThreshold: optional(nonNegInt),
  allergensUnknown: optional(bool),
  externalRef: optional(externalRef),
};
const { id: _pid, externalRef: _ref, ...productChangeFields } = productFields;
void _pid;
void _ref;
const supplierProduct = obj({
  id: str,
  supplierId: str,
  productId: str,
  supplierCode: optional(anyStr),
  gtin: optional(anyStr),
  packSizeGrams: optional(nonNegInt),
  packSizeUnits: optional(nonNegInt),
  purchasePriceHtMicros: nonNegInt,
  externalRef: optional(externalRef),
});
const deliveryLine = obj({
  id: str,
  deliveryId: str,
  supplierProductId: str,
  packCount: posInt,
  netWeightGrams: optional(nonNegInt),
  netUnits: optional(nonNegInt),
  priceMicros: nonNegInt,
  lotNumber: optional(anyStr),
  expiry: optional(anyStr),
  origin: optional(anyStr),
  replaces: optional(str),
  expiryKind: optional(dlcKind),
  scannedCode: optional(anyStr),
  toBin: optional(bool),
  binId: optional(str),
});
const lot = obj({
  id: str,
  productId: str,
  supplierProductId: str,
  lotNumber: str,
  internal: bool,
  expiry: optional(anyStr),
  expiryKind: dlcKind,
  origin: optional(anyStr),
  receivedAt: str,
  deliveryId: optional(str),
});
const saleLine = obj({
  id: str,
  productId: str,
  unit: oneOf('kg', 'piece'),
  quantity: qty,
  unitPriceMicros: nonNegInt,
  priceSnapshotId: str,
  vatBps: nonNegInt,
  totalMicros: int,
  allocations: arrayOf(obj({ lotId: str, quantity: qty })),
  kind: optional(oneOf('unit', 'weight', 'free', 'label_price', 'label_weight')),
  grossGrams: optional(nonNegInt),
  tareGrams: optional(nonNegInt),
  weightSource: optional(oneOf('scale', 'manual')),
  discountMicros: optional(int),
  categoryId: optional(anyStr),
  quantityDerived: optional(bool),
  labelAmountMicros: optional(nonNegInt),
  ean13: optional(anyStr),
  labelPriceOutdated: optional(bool),
  stockFlag: optional(oneOf('no_price_snapshot')),
  // `strictOrderPrice` is declared below: called at validation time only.
  orderPrice: optional((v) => strictOrderPrice(v)),
});
const paymentMethod = oneOf('cash', 'card', 'cheque', 'voucher');
const vatLine = obj({ vatBps: nonNegInt, baseHtMicros: int, vatMicros: int, ttcMicros: int });
const discount = obj({
  scope: oneOf('ticket', 'line'),
  lineId: optional(str),
  type: oneOf('percent', 'amount'),
  label: optional(anyStr),
  bps: optional(nonNegInt),
  amountMicros: int,
});
const discountSpec = obj({
  type: oneOf('percent', 'amount'),
  label: optional(anyStr),
  bps: optional(nonNegInt),
  amountMicros: optional(nonNegInt),
});
const sale = obj({
  id: str,
  at: str,
  lines: arrayOf(saleLine),
  totalMicros: int,
  payments: arrayOf(obj({ method: paymentMethod, amountMicros: int })),
  ticketNumber: optional(nonNegInt),
  deviceId: optional(str),
  businessDay: optional(str),
  cancelledLines: optional(arrayOf(saleLine)),
  discounts: optional(arrayOf(discount)),
  vat: optional(arrayOf(vatLine)),
  changeMicros: optional(int),
  cashierId: optional(str),
  grandTotalMicros: optional(int),
  signature: optional(str),
  prevSignature: optional(anyStr),
});
const zTotals: Check = (v) => {
  if (!isObj(v)) return 'object';
  for (const k of [
    'salesCount',
    'refundsCount',
    'abandonedCount',
    'cancelledLinesCount',
    'salesTotalMicros',
    'refundsTotalMicros',
    'netTotalMicros',
    'openingFloatMicros',
    'cashExpectedMicros',
  ]) {
    if (!Number.isSafeInteger(v[k])) return `${k}: integer`;
  }
  const by = arrayOf(
    obj({ method: paymentMethod, salesMicros: int, refundsMicros: int, netMicros: int }),
  )(v.byMethod);
  if (by) return `byMethod: ${by}`;
  const bv = arrayOf(vatLine)(v.byVat);
  return bv ? `byVat: ${bv}` : undefined;
};
const byMethodRows = arrayOf(
  obj({ method: paymentMethod, salesMicros: int, refundsMicros: int, netMicros: int }),
);
const closureTotals = obj({
  salesCount: nonNegInt,
  refundsCount: nonNegInt,
  abandonedCount: nonNegInt,
  salesTotalMicros: int,
  refundsTotalMicros: int,
  netTotalMicros: int,
  byMethod: byMethodRows,
  byVat: arrayOf(vatLine),
});
const grandTotals = obj({
  salesCount: nonNegInt,
  refundsCount: nonNegInt,
  salesTotalMicros: nonNegInt,
  refundsTotalMicros: nonNegInt,
  netTotalMicros: int,
});
const signatureFields: Shape = {
  signature: optional(str),
  prevSignature: optional(anyStr),
};
const credential = obj({
  algo: oneOf('PBKDF2-SHA256'),
  iterations: posInt,
  salt: str,
  hash: str,
});
const user = obj({ id: str, name: str, role: oneOf('manager', 'cashier', 'receiver') });
const printJob = obj({
  id: str,
  templateId: str,
  productId: str,
  priceSnapshotId: str,
  lotId: optional(str),
  status: oneOf('queued', 'printed', 'failed'),
  kind: optional(oneOf('shelf', 'weighed', 'repack')),
  copies: optional(posInt),
  netGrams: optional(posInt),
  reprintOf: optional(str),
  ingredients: optional(anyStr),
});
const finiteNum: Check = (v) =>
  typeof v === 'number' && Number.isFinite(v) ? undefined : 'number';
const labelTemplate = obj({
  id: str,
  kind: oneOf('shelf', 'weighed', 'repack'),
  paper: obj({ widthMm: finiteNum, heightMm: finiteNum }),
  fontScalePermille: int,
  logo: optional(anyStr),
  fields: arrayOf(anyStr),
});
const labelDocument = obj({
  kind: oneOf('shelf', 'weighed', 'repack'),
  priceSnapshotId: str,
  productId: str,
  lotId: nullable(str),
  name: anyStr,
  origin: nullable(anyStr),
  allergens: arrayOf(anyStr),
  ingredients: nullable(anyStr),
  unitPriceMicros: int,
  unit: oneOf('kg', 'piece'),
  netGrams: nullable(int),
  priceToPayMicros: nullable(int),
  expiry: nullable(obj({ date: str, kind: oneOf('DLC', 'DDM') })),
  lotNumber: nullable(anyStr),
  ean13: nullable(anyStr),
  binQr: nullable(anyStr),
});

// Order and customer payloads are closed: an unknown field is rejected and ids are opaque
// tokens, so personal data cannot enter the log (D1).
const strict =
  (s: Shape): Check =>
  (v) => {
    if (!isObj(v)) return 'object';
    const unknown = Object.keys(v).find((k) => !Object.prototype.hasOwnProperty.call(s, k));
    return unknown === undefined ? obj(s)(v) : `${unknown}: unknown field`;
  };
const opaqueId: Check = (v) =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? undefined : 'opaque id';
const isoUtc: Check = (v) => (isIsoUtc(v) ? undefined : 'UTC ISO 8601');
const strictOrderPrice = strict({
  orderId: opaqueId,
  unitPriceTtcMicros: nonNegInt,
  snapshotId: str,
});
const orderLine = strict({
  productId: str,
  kind: oneOf('unit', 'weight'),
  quantity: posInt,
  priceSnapshot: strict({
    id: str,
    unitPriceTtcMicros: nonNegInt,
    listPriceTtcMicros: nonNegInt,
    vatBps: nonNegInt,
    label: str,
  }),
});

const calendarDay: Check = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v)
    ? undefined
    : 'YYYY-MM-DD';
const salesHistoryRow = strict({
  productId: nullable(str),
  externalId: optional(str),
  label: str,
  quantity: int,
  unit: oneOf('kg', 'piece'),
  totalTtcMicros: int,
  vatBps: optional(nonNegInt),
});

const GUARDS: { [T in KiloEventType]: Check } = {
  'sales_history.imported': strict({
    source: str,
    importId: str,
    day: calendarDay,
    ticketCount: optional(nonNegInt),
    rows: (v) =>
      Array.isArray(v) && (v.length === 0 || v.length > MAX_SALES_ROWS_PER_DAY)
        ? `1 to ${MAX_SALES_ROWS_PER_DAY} rows`
        : arrayOf(salesHistoryRow)(v),
    withKiloSales: optional(bool),
  }),
  'supplier.created': obj({ supplier }),
  'product.created': obj({ product: obj(productFields) }),
  'product.updated': obj({ productId: str, changes: partial(productChangeFields) }),
  'supplier_product.created': obj({ supplierProduct }),
  'supplier_product.price_updated': obj({
    supplierProductId: str,
    purchasePriceHtMicros: nonNegInt,
    previousMicros: nonNegInt,
    deliveryId: nullable(str),
  }),
  'code_alias.created': obj({
    alias: obj({
      id: str,
      rawCode: str,
      codeType: oneOf('EAN-13', 'GS1-128', 'DataMatrix', 'QR'),
      supplierProductId: str,
    }),
  }),
  'code_alias.reassigned': strict({
    supplierId: str,
    key: str,
    fromSupplierProductId: str,
    toSupplierProductId: str,
    reason: nullable(anyStr),
    supersedes: optional(arrayOf(str)),
  }),
  'delivery.opened': obj({
    delivery: obj({
      id: str,
      supplierId: str,
      deliveryNoteNumber: anyStr,
      date: str,
      status: oneOf('open', 'validated'),
    }),
  }),
  'delivery.line_added': obj({ line: deliveryLine }),
  'delivery.validated': obj({
    deliveryId: str,
    lines: optional(arrayOf(obj({ lineId: str, lotId: str }))),
  }),
  'issue.settled': strict({ issueId: str, note: str }),
  'delivery.line_cancelled': (v) =>
    strict({ deliveryId: str, lineId: str, reason: nullable(anyStr) })(v),
  'lot.created': obj({ lot }),
  'container.created': obj({
    container: obj({
      id: str,
      qrCode: str,
      productId: optional(str),
      label: optional(anyStr),
      tareGrams: optional(nonNegInt),
    }),
  }),
  'container.filled': obj({
    fill: obj({ id: str, containerId: str, lotId: str, filledAt: str, quantityGrams: nonNegInt }),
  }),
  'stock.moved': obj({
    lotId: str,
    productId: str,
    quantity: qty,
    reason: oneOf('reception', 'sale', 'loss', 'inventory', 'return', 'opening'),
    refId: nullable(str),
    note: optional(anyStr),
    pendingId: optional(str),
  }),
  'external_ref.linked': obj({
    entity: oneOf('supplier', 'product', 'supplier_product'),
    entityId: str,
    externalRef,
  }),
  'stock.opening_pending': obj({
    pendingId: str,
    productId: str,
    source: str,
    quantity: posInt,
    lotNumber: nullable(anyStr),
    expiry: nullable(anyStr),
    expiryKind: nullable(dlcKind),
  }),
  'price.proposed': obj({
    proposalId: str,
    productId: str,
    costMicros: nonNegInt,
    priceTtcMicros: nonNegInt,
    unitPriceMicros: nonNegInt,
    origin: anyStr,
    deliveryId: optional(str),
    adjustsProposalId: optional(str),
  }),
  'price_rule.set': (v) => {
    const p = obj({
      level: oneOf('product', 'category', 'store'),
      targetMarginBps: bpsBelow100,
      floorMarginBps: bpsBelow100,
      stepMicros: optional(oneOf50_100),
    })(v);
    if (p) return p;
    const r = v as Record<string, unknown>;
    if (r.level === 'store') {
      if (r.targetId !== null && r.targetId !== undefined)
        return 'targetId: must be null for store';
    } else if (typeof r.targetId !== 'string' || r.targetId === '')
      return 'targetId: non-empty string';
    if ((r.floorMarginBps as number) > (r.targetMarginBps as number))
      return 'floorMarginBps: above target';
    return undefined;
  },
  'price.validated': obj({ proposalId: str, snapshotId: str, productId: str, validFrom: str }),
  'price.rejected': obj({ proposalId: str, reason: nullable(anyStr) }),
  'sale.completed': obj({ sale }),
  'sale.refunded': obj({
    refundId: str,
    saleId: str,
    lines: arrayOf(obj({ saleLineId: str, quantity: qty, amountMicros: int })),
    totalMicros: int,
    method: optional(paymentMethod),
    vat: optional(arrayOf(vatLine)),
    businessDay: optional(str),
    deviceId: optional(str),
    restocked: optional(arrayOf(str)),
    grandTotalMicros: optional(int),
    ...signatureFields,
  }),
  'sale.abandoned': obj({
    ticketId: str,
    deviceId: str,
    businessDay: str,
    cashierId: nullable(str),
    lines: arrayOf(saleLine),
    totalMicros: int,
    reason: nullable(anyStr),
    openedAt: optional(str),
    cancelledLineIndexes: optional(arrayOf(nonNegInt)),
    lineDiscounts: optional(arrayOf(obj({ lineIndex: nonNegInt, discount: discountSpec }))),
    ticketDiscount: optional(discountSpec),
    // `opaqueId` is declared below: called at validation time only.
    orderId: optional((v) => opaqueId(v)),
  }),
  'sale.recovered': obj({
    abandonedTicketId: str,
    ticketId: str,
    deviceId: str,
    businessDay: str,
    priceChangedProductIds: arrayOf(str),
  }),
  'cash.drawer_opened': obj({ reason: oneOf('sale', 'manual') }),
  'day.closed': obj({
    day: str,
    salesCount: nonNegInt,
    totalMicros: int,
    headHash: str,
    z: optional(zTotals),
    countedCashMicros: optional(int),
    cashGapMicros: optional(int),
    deviceId: optional(str),
    grand: optional(grandTotals),
    ...signatureFields,
  }),
  'month.closed': obj({
    month: (v) =>
      typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? undefined : 'YYYY-MM',
    salesCount: nonNegInt,
    totalMicros: int,
    headHash: str,
    totals: optional(closureTotals),
    grand: optional(grandTotals),
    deviceId: optional(str),
    ...signatureFields,
  }),
  'year.closed': obj({
    year: (v) => (typeof v === 'string' && /^\d{4}$/.test(v) ? undefined : 'YYYY'),
    salesCount: nonNegInt,
    totalMicros: int,
    headHash: str,
    totals: optional(closureTotals),
    grand: optional(grandTotals),
    deviceId: optional(str),
    ...signatureFields,
  }),
  'device.key_registered': obj({
    deviceId: str,
    publicKeyJwk: (v) =>
      isObj(v) &&
      v.kty === 'EC' &&
      v.crv === 'P-256' &&
      str(v.x) === undefined &&
      str(v.y) === undefined
        ? undefined
        : 'EC P-256 JWK',
    algorithm: oneOf('ECDSA-P256-SHA256'),
  }),
  'ticket.duplicated': obj({ saleId: str, copyNumber: posInt }),
  'archive.created': obj({
    period: str,
    eventCount: nonNegInt,
    firstHash: str,
    lastHash: str,
    manifestHash: str,
    signature: str,
  }),
  'tech.event': (v) => {
    const base = obj({ kind: oneOf(...TECH_EVENT_KINDS), detail: optional(anyStr) })(v);
    if (base) return base;
    const p = v as Record<string, unknown>;
    const reason = optional(anyStr)(p.reason);
    if (reason) return `reason: ${reason}`;
    if (p.kind === 'register.replaced') return obj({ replacedDeviceId: str })(v);
    return p.replacedDeviceId === undefined
      ? undefined
      : 'replacedDeviceId: only for register.replaced';
  },
  'label.queued': obj({ job: printJob }),
  'label.bound': obj({ jobId: str, snapshotId: str }),
  'label.printed': obj({
    jobId: str,
    snapshotId: optional(str),
    templateId: optional(str),
    template: optional(labelTemplate),
    document: optional(labelDocument),
    copies: optional(posInt),
    reprint: optional(bool),
  }),
  'label_template.saved': obj({ template: labelTemplate }),
  'user.created': obj({ user, credential: optional(credential) }),
  'user.pin_changed': obj({ userId: str, credential }),
  'settings.changed': obj({
    key: str,
    value: (v) =>
      v === null || typeof v === 'boolean' || typeof v === 'string' || Number.isSafeInteger(v)
        ? undefined
        : 'string|integer|boolean|null',
  }),
  'grid.computed': obj({
    trigger: oneOf('opening', 'delivery', 'nightly', 'stock'),
    at: str,
    params: (v) => {
      if (!isObj(v)) return 'object';
      try {
        const errs = validateDynamicParams(v as never);
        return errs.length ? `params: ${errs[0]!.field}: ${errs[0]!.message}` : undefined;
      } catch {
        return 'params: malformed';
      }
    },
    tiles: arrayOf(
      obj({
        productId: str,
        reason: oneOf('top', 'new', 'expiring'),
        score: (v) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? undefined : 'decimal'),
      }),
    ),
  }),
  'correction.recorded': obj({ correctsEventId: str, reason: str, note: nullable(anyStr) }),
  'storefront.product_set': obj({ settings: validateProductSettings }),
  'storefront.banner_set': obj({ banner: validateBanner }),
  'storefront.offer_set': obj({ offer: validateOffer }),
  'storefront.pickup_set': obj({ pickup: validatePickup }),
  'order.placed': strict({
    orderId: opaqueId,
    number: (v) => (isOrderNumber(v) ? undefined : 'order number K-0000'),
    customerId: opaqueId,
    slot: strict({ start: isoUtc, end: isoUtc }),
    lines: (v) => (Array.isArray(v) && v.length === 0 ? 'non-empty array' : arrayOf(orderLine)(v)),
    estimatedTotalMicros: nonNegInt,
  }),
  'order.accepted': strict({ orderId: opaqueId }),
  'order.line_unavailable': strict({ orderId: opaqueId, lineIndex: nonNegInt }),
  'order.ready': strict({ orderId: opaqueId }),
  'order.collected': strict({ orderId: opaqueId, ticketId: str }),
  'order.cancelled': strict({
    orderId: opaqueId,
    by: oneOf('store', 'customer'),
    reason: oneOf(...ORDER_CANCEL_REASONS),
  }),
  'customer.registered': strict({ customerId: opaqueId }),
  'customer.erased': strict({ customerId: opaqueId }),
};

/** Validate the payload of an event of the given type. Returns the problem, or undefined. */
export function validateEventPayload(type: unknown, payload: unknown): string | undefined {
  if (!isKiloEventType(type)) return 'unknown type';
  if (!isObj(payload)) return 'payload must be an object';
  const p = GUARDS[type](payload);
  return p ? `invalid ${type} payload: ${p}` : undefined;
}
