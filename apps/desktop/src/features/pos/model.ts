import {
  DEFAULT_PRICE_LAYOUT,
  POS_PINNED_KEY,
  POS_WEIGHED_LAYOUT_KEY,
  WEIGHT_LAYOUT,
  decodePinned,
  decodeScan,
  decodeWeighedLayout,
  labelPriceGrams,
  orderLabelCharge,
  discountAmount,
  computeTicket,
  priceLine,
  type DiscountSpec,
  type DraftLine,
  type PricedLine,
  type Sale,
  type SettingValue,
  type TicketDraft,
  type TicketTotals,
  bps,
  grams,
  micros,
  milliUnits,
  newId,
} from '@kilo/core';
import { type CatalogueItem, type GridResult, type Kilo } from '@kilo/db';
import { type ReceiptDocument, type StoreProfile } from './receipt';
import { t } from '../../i18n';

export interface PosContainer {
  id: string;
  label: string;
  tareGrams: number;
}

export interface PosData {
  items: CatalogueItem[];
  /** Unit price per price snapshot id (the snapshot a draft line pinned). */
  snapshotPrice: Record<string, number>;
  /** GTIN-14 or raw alias code to product id. */
  codes: Record<string, string>;
  containers: PosContainer[];
  categories: string[];
  /** Synced till settings (`settings.changed`, last write wins). */
  settings: Record<string, SettingValue>;
  /** Latest recorded dynamic grid (K-POS-022), null before the first compute. */
  grid: GridResult | null;
}

export type GridTile = GridResult['tiles'][number];

const pad14 = (g: string) => g.padStart(14, '0');

export async function readPos(kilo: Kilo): Promise<PosData> {
  const [catalogue, s, settings, flags, grid] = await Promise.all([
    kilo.queries.catalogue(),
    kilo.state(),
    kilo.queries.settings(),
    kilo.queries.stockFlags(),
    kilo.queries.currentGrid(),
  ]);
  // One source for the stock states: the grid flags (they use the store's low-stock parameters).
  const items = catalogue.map((i) => ({ ...i, stockState: flags[i.product.id] ?? i.stockState }));
  const snapshotPrice: Record<string, number> = {};
  for (const [id, snap] of s.snapshots) snapshotPrice[id] = snap.unitPriceMicros;
  const codes: Record<string, string> = {};
  for (const sp of s.supplierProducts.values()) if (sp.gtin) codes[pad14(sp.gtin)] = sp.productId;
  for (const a of s.codeAliases.values()) {
    const sp = s.supplierProducts.get(a.supplierProductId);
    if (sp) codes[a.rawCode] = sp.productId;
  }
  const containers = [...s.containers.values()]
    .filter((c) => c.container.tareGrams != null)
    .map((c) => ({
      id: c.container.id,
      label: c.container.label || c.container.qrCode,
      tareGrams: c.container.tareGrams as number,
    }));
  return {
    items,
    snapshotPrice,
    codes,
    containers,
    settings,
    grid,
    categories: [...new Set(items.map((i) => i.product.category))].sort((a, b) =>
      a.localeCompare(b, 'fr'),
    ),
  };
}

/** Keeps the order seen when a ticket opened; products that appear later go last. */
export function stableOrder(frozen: string[] | null, current: string[]): string[] {
  if (!frozen) return current;
  const now = new Set(current);
  const kept = frozen.filter((id) => now.has(id));
  const known = new Set(kept);
  return [...kept, ...current.filter((id) => !known.has(id))];
}

/**
 * Invariant 7 for the dynamic zone: the tiles seen when a ticket opened stay (same products, same
 * order) until it is completed, held or cancelled. Returns the frozen list to keep (null when no
 * ticket is open).
 */
export function freezeGrid(
  frozen: GridTile[] | null,
  open: boolean,
  live: GridTile[],
): GridTile[] | null {
  if (!open) return null;
  return frozen ?? live;
}

/** The tiles to render: the frozen ones while a ticket is open, else the live grid. */
export const shownGrid = (frozen: GridTile[] | null, live: GridTile[]): GridTile[] =>
  frozen ?? live;

export const emptyDraft = (): TicketDraft => ({ lines: [] });

export const activeCount = (d: TicketDraft): number =>
  d.lines.length - (d.cancelledLineIndexes?.length ?? 0);

/**
 * The ticket id exists from its first line, synchronously: it is the idempotency key of the
 * sale and of the recovery event, so it must never be "unknown until a save returns".
 */
export function addLine(d0: TicketDraft, line: DraftLine): TicketDraft {
  const d: TicketDraft = d0.id ? d0 : { ...d0, id: newId() };
  const last = d.lines[d.lines.length - 1];
  const lastIdx = d.lines.length - 1;
  const cancelled = d.cancelledLineIndexes ?? [];
  if (
    line.kind === 'unit' &&
    last?.kind === 'unit' &&
    last.productId === line.productId &&
    last.snapshotId === line.snapshotId &&
    !last.discount &&
    // A line of an order keeps the ordered quantity: extra pieces go on their own line.
    !last.orderPrice &&
    !line.orderPrice &&
    !cancelled.includes(lastIdx)
  ) {
    const lines = [...d.lines];
    lines[lastIdx] = { ...last, quantityMilli: last.quantityMilli + line.quantityMilli };
    return { ...d, lines };
  }
  return { ...d, lines: [...d.lines, line] };
}

export function cancelLine(d: TicketDraft, index: number): TicketDraft {
  const cur = d.cancelledLineIndexes ?? [];
  if (cur.includes(index) || index < 0 || index >= d.lines.length) return d;
  return { ...d, cancelledLineIndexes: [...cur, index] };
}

export function setLineDiscount(d: TicketDraft, index: number, spec: DiscountSpec): TicketDraft {
  const lines = [...d.lines];
  const l = lines[index];
  if (!l) return d;
  lines[index] = { ...l, discount: spec };
  return { ...d, lines };
}

export const setTicketDiscount = (d: TicketDraft, spec: DiscountSpec): TicketDraft => ({
  ...d,
  discount: spec,
});

export interface PreviewLine {
  index: number;
  name: string;
  cancelled: boolean;
  priced: PricedLine | null;
  origin: string | null;
  /** Label-price line on a kg product with no price to estimate the stock draw (stockFlag). */
  stockCheck: boolean;
  /** The scanned label showed another price than the current one, which is charged. */
  labelOutdated: boolean;
  /** The frozen price of an online order is the one charged. */
  orderPriced: boolean;
  /** Weight derived from a price label (D12, D13): not a weighing. */
  weightFromLabel: boolean;
}

/** What the print records say about a printed weighed label (looked up by its EAN-13). */
export interface PrintedLabel {
  netGrams: number;
  priceToPayMicros: number;
}

export interface Preview {
  lines: PreviewLine[];
  totals: TicketTotals | null;
}

/** The frozen order price, unless the current price is lower or equal (the till rule, D3). */
export const orderUnitPrice = (ordered: number, current: number | undefined): number =>
  current !== undefined && current <= ordered ? current : ordered;

/** Live pricing of an open ticket with core rules; prices come from the pinned snapshots. */
export function previewDraft(
  draft: TicketDraft,
  data: PosData,
  printed: Readonly<Record<string, PrintedLabel>> = {},
): Preview {
  const byId = new Map(data.items.map((i) => [i.product.id, i]));
  const cancelled = new Set(draft.cancelledLineIndexes ?? []);
  const lines: PreviewLine[] = [];
  const priced: PricedLine[] = [];
  let failed = false;
  draft.lines.forEach((l, i) => {
    const disc = l.discount ? { discount: l.discount } : {};
    let name = '';
    let origin: string | null = null;
    let stockCheck = false;
    let shown: number | null = null;
    let orderPriced = false;
    let weightFromLabel = false;
    // Current price per kg of an order line, to tell an outdated label from an order price.
    let currentKg: number | null = null;
    let r: ReturnType<typeof priceLine> | null = null;
    if (l.kind === 'free') {
      name = l.categoryId;
      r = priceLine({
        kind: 'free',
        categoryId: l.categoryId,
        amountMicros: l.amountMicros,
        vatBps: l.vatBps,
        ...disc,
      });
    } else {
      const item = byId.get(l.productId);
      if (item) {
        name = item.product.name;
        origin = item.product.defaultOrigin;
        const ordered = l.orderPrice;
        const current = item.price?.unitPriceMicros;
        if (ordered) orderPriced = current === undefined || current > ordered.unitPriceTtcMicros;
        const unit = ordered
          ? orderUnitPrice(ordered.unitPriceTtcMicros, item.price?.unitPriceMicros)
          : (l.kind === 'unit' || l.kind === 'weight' || l.kind === 'label_weight') && l.snapshotId
            ? (data.snapshotPrice[l.snapshotId] ?? item.price?.unitPriceMicros)
            : item.price?.unitPriceMicros;
        const vat = item.product.vatBps;
        const rec =
          (l.kind === 'label_price' || l.kind === 'label_weight') && l.ean13
            ? printed[l.ean13]
            : undefined;
        const charge =
          l.kind === 'label_price' && ordered && item.product.saleUnit === 'kg'
            ? orderLabelCharge(
                rec && item.price ? { grams: rec.netGrams } : { amountMicros: l.amountMicros },
                ordered.unitPriceTtcMicros,
                current ?? null,
              )
            : null;
        // A price label is charged at the order price only through a weight.
        if (l.kind === 'label_price') orderPriced = charge !== null;
        if (l.kind === 'label_price' && ordered && charge) {
          if (!charge.derived) shown = l.amountMicros;
          weightFromLabel = charge.derived;
          currentKg = current ?? null;
          r = priceLine({
            kind: 'label_weight',
            productId: l.productId,
            grams: charge.grams,
            pricePerKgMicros: ordered.unitPriceTtcMicros,
            vatBps: vat,
            ...disc,
          });
        } else if (
          l.kind === 'label_price' &&
          rec &&
          item.product.saleUnit === 'kg' &&
          item.price
        ) {
          // Found in the print records: charged at the current price for the printed net weight.
          shown = l.amountMicros;
          r = priceLine({
            kind: 'label_weight',
            productId: l.productId,
            grams: rec.netGrams,
            pricePerKgMicros: item.price.unitPriceMicros,
            vatBps: vat,
            ...disc,
          });
        } else if (l.kind === 'label_price') {
          stockCheck =
            item.product.saleUnit === 'kg' &&
            labelPriceGrams(l.amountMicros, item.price?.unitPriceMicros ?? null) === null;
          r = priceLine({
            kind: 'label_price',
            productId: l.productId,
            amountMicros: l.amountMicros,
            vatBps: vat,
            ...disc,
          });
        } else if (unit !== undefined) {
          if (l.kind === 'unit')
            r = priceLine({
              kind: 'unit',
              productId: l.productId,
              quantityMilli: l.quantityMilli,
              unitPriceMicros: unit,
              vatBps: vat,
              ...disc,
            });
          else if (l.kind === 'weight') {
            const tare =
              l.tareGrams ?? data.containers.find((c) => c.id === l.containerId)?.tareGrams ?? 0;
            r = priceLine({
              kind: 'weight',
              productId: l.productId,
              grossGrams: l.grossGrams,
              tareGrams: tare,
              pricePerKgMicros: unit,
              vatBps: vat,
              ...disc,
            });
          } else {
            if (orderPriced) currentKg = current ?? null;
            r = priceLine({
              kind: 'label_weight',
              productId: l.productId,
              grams: l.grams,
              pricePerKgMicros: unit,
              vatBps: vat,
              ...disc,
            });
          }
        }
      }
    }
    const pl = r && r.ok ? r.value : null;
    if (!pl) failed = true;
    if (shown === null && l.kind === 'label_weight' && l.ean13 && printed[l.ean13])
      shown = printed[l.ean13]!.priceToPayMicros;
    // An order price is not a label price change: compare with the current price.
    let expected = pl ? Number(pl.grossTotalMicros) : 0;
    if (pl && currentKg !== null && pl.netGrams !== null) {
      const atCurrent = priceLine({
        kind: 'label_weight',
        productId: '',
        grams: pl.netGrams,
        pricePerKgMicros: currentKg,
        vatBps: pl.vatBps,
      });
      if (atCurrent.ok) expected = atCurrent.value.grossTotalMicros;
    }
    const labelOutdated = shown !== null && pl !== null && shown !== expected;
    lines.push({
      index: i,
      name,
      cancelled: cancelled.has(i),
      priced: pl,
      origin,
      stockCheck,
      labelOutdated,
      orderPriced,
      weightFromLabel,
    });
    priced.push(pl as PricedLine);
  });
  if (failed) return { lines, totals: null };
  const t = computeTicket({
    lines: priced,
    cancelledLineIndexes: [...cancelled],
    ...(draft.discount ? { discount: draft.discount } : {}),
  });
  return { lines, totals: t.ok ? t.value : null };
}

/** Discount in micros for a base amount, or the core error code. */
export function discountPreview(
  baseMicros: number,
  spec: DiscountSpec,
): { ok: true; micros: number } | { ok: false; error: string } {
  const r = discountAmount(BigInt(baseMicros), spec);
  return r.ok ? { ok: true, micros: Number(r.value) } : { ok: false, error: r.error };
}

export type ScanOutcome =
  | { kind: 'product'; productId: string }
  | { kind: 'label_price'; productId: string; amountMicros: number; ean13?: string }
  | { kind: 'label_weight'; productId: string; grams: number; ean13?: string }
  | { kind: 'ticket'; saleId: string }
  | { kind: 'unknown' };

export type LabelLayout = 'price' | 'weight';

/** Pinned product ids, in the order the manager chose them. */
export const pinnedOf = (data: PosData): string[] => decodePinned(data.settings[POS_PINNED_KEY]);

/** Weighed-label pattern in force: the stored one, else the price layout. */
export function layoutPattern(data: PosData): string {
  return decodeWeighedLayout(data.settings[POS_WEIGHED_LAYOUT_KEY]) ?? DEFAULT_PRICE_LAYOUT.pattern;
}

/** Which value the store's weighed labels embed (a custom pattern counts by its W or P). */
export const layoutKind = (data: PosData): LabelLayout =>
  layoutPattern(data).includes('W') ? 'weight' : 'price';

export const patternOf = (kind: LabelLayout): string =>
  kind === 'weight' ? WEIGHT_LAYOUT.pattern : DEFAULT_PRICE_LAYOUT.pattern;

/** Resolves a scanned code. The item code of a weighed label is looked up through `byItemCode`. */
export async function resolveScan(
  raw: string,
  data: PosData,
  byItemCode: (code: string) => Promise<string | null>,
): Promise<ScanOutcome> {
  const tk = /^KILO-TICKET:(.+)$/.exec(raw);
  if (tk) return { kind: 'ticket', saleId: tk[1] as string };
  const alias = data.codes[raw];
  if (alias) return { kind: 'product', productId: alias };
  const d = decodeScan(raw, { weighedLayout: { pattern: layoutPattern(data) } });
  if (d.embedded) {
    const productId = await byItemCode(d.embedded.itemCode);
    if (!productId) return { kind: 'unknown' };
    // The scanned EAN-13 travels with the line so the till finds the print record of the label.
    const ean = /^\d{13}$/.test(raw) ? { ean13: raw } : {};
    return d.embedded.type === 'price'
      ? { kind: 'label_price', productId, amountMicros: d.embedded.value, ...ean }
      : { kind: 'label_weight', productId, grams: d.embedded.value, ...ean };
  }
  if (d.gtin) {
    const productId = data.codes[d.gtin];
    if (productId) return { kind: 'product', productId };
  }
  return { kind: 'unknown' };
}

/**
 * Frozen snapshot of a validated sale for printing (invariant 3). The VAT rows are the ones
 * core computed for the sale (the same figures as the Z); nothing is recomputed here.
 */
export function buildTicketDocument(
  sale: Sale,
  names: Map<string, string>,
  store: StoreProfile,
  methodLabel: (m: string) => string,
): ReceiptDocument {
  const vat = sale.vat ?? [];
  return {
    ticketNumber: String(sale.ticketNumber ?? ''),
    issuedAt: sale.at,
    header: {
      name: store.name,
      addressLines:
        store.address === ''
          ? []
          : store.address
              .split(/\r?\n|;/)
              .map((l) => l.trim())
              .filter((l) => l !== ''),
      ...(store.siret !== '' ? { siret: store.siret } : {}),
      ...(store.vatNumber !== '' ? { vatNumber: store.vatNumber } : {}),
    },
    lines: sale.lines.map((l) => {
      // A price-embedded label on a kg product has no measured weight (the grams are a stock
      // estimate): print the label amount only, never a weight.
      const labelOnly = l.kind === 'label_price' && (l.quantityDerived || l.stockFlag);
      const name = names.get(l.productId) ?? l.productId.replace(/^category:/, '');
      // D13: a weight derived from a price label is never presented as a till weighing.
      const fromLabel = l.kind === 'label_weight' && l.labelAmountMicros !== undefined;
      return {
        label: fromLabel ? t('receipt.weightFromLabel', { name }) : name,
        ...(labelOnly
          ? { milliUnits: milliUnits(1000) }
          : l.unit === 'kg'
            ? { grams: grams(l.quantity) }
            : { milliUnits: milliUnits(l.quantity) }),
        unitPrice: labelOnly
          ? micros(l.totalMicros + (l.discountMicros ?? 0))
          : micros(l.unitPriceMicros),
        total: l.totalMicros,
        vatBps: bps(l.vatBps),
      };
    }),
    vat: vat.map((v) => ({
      vatBps: v.vatBps,
      base: v.baseHtMicros,
      vat: v.vatMicros,
      ttc: v.ttcMicros,
    })),
    totalExclVat: micros(vat.reduce((a, v) => a + v.baseHtMicros, 0)),
    totalInclVat: sale.totalMicros,
    payments: sale.payments.map((p) => ({ method: methodLabel(p.method), amount: p.amountMicros })),
    changeGiven: sale.changeMicros ?? micros(0),
    ...(store.footer !== '' ? { footer: store.footer } : {}),
  };
}

/** `5,5 %` from basis points, integer arithmetic. */
export function fmtBps(b: number): string {
  const whole = Math.floor(b / 100);
  const frac = String(b % 100)
    .padStart(2, '0')
    .replace(/0+$/, '');
  return `${whole}${frac ? ',' + frac : ''} %`;
}
