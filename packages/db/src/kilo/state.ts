import type {
  Claim,
  MatchAlias,
  Bps,
  Micros,
  CodeAlias,
  CodeType,
  Container,
  ContainerFill,
  Delivery,
  DeliveryLine,
  ExternalRef,
  GrandTotals,
  Id,
  KiloEvent,
  LabelDocument,
  LabelKind,
  LabelTemplateConfig,
  Lot,
  PriceSnapshot,
  PrintJob,
  Product,
  Sale,
  SaleUnit,
  Supplier,
  SupplierProduct,
  TechEventKind,
  User,
  ZTotals,
} from '@kilo/core';
import { correctedClaims, settleCodes } from './codes.js';
import type { EventPayloads, PriceRuleLevel } from '@kilo/core';
import {
  addToGrandTotals,
  claimBefore,
  emptyStorefrontSource,
  LOW_STOCK_PREFIX,
  reduceStorefrontSource,
  type StorefrontSource,
  projectOrders,
  reduceOrderSource,
  type OrderSource,
  validateEventPayload,
  type SettingValue,
} from '@kilo/core';
import { parisDay } from './dates.js';
import { salesDayDigest } from './sales-history.js';

export type RefundRecord = EventPayloads['sale.refunded'] & {
  at: string;
  deviceId: string;
  businessDay: string;
};

export interface SaleRecord {
  sale: Sale;
  deviceId: string;
  businessDay: string;
  /** Position in the event stream, for stable ordering. */
  pos: number;
}

/** One `settings.changed` in a key's history (FISCAL). */
export interface SettingChange {
  ms: number;
  id: string;
  value: SettingValue;
}

/** A reprint of a ticket (`ticket.duplicated`). */
export interface TicketCopyRecord {
  copyNumber: number;
  at: string;
  actor: string;
  eventId: Id;
}

/**
 * Settings key of the trial-store flag (« magasin d'essai »). Written once by the pilot dataset
 * loader (K-PLT-057); its value names the dataset. The write is journaled in the JET
 * (`settings_changed`) like any setting.
 */
export const TRIAL_STORE_KEY = 'store.trial';

/** One entry of the technical events journal (`tech.event`). */
export interface TechRecord {
  eventId: Id;
  at: string;
  kind: TechEventKind;
  detail: string | null;
  /** Kind `register.replaced`: the register this workstation replaces. */
  replacedDeviceId?: string;
  reason?: string | null;
  actor: string;
  deviceId: string;
}

export interface ClosureRecord {
  at: string;
  deviceId: string;
  payload: EventPayloads['day.closed'];
  /** FISCAL: perpetual grand totals of the device after this Z (stored, or folded from the Zs). */
  grandAfter?: GrandTotals;
}

/** A month or year closure of a device. */
export interface PeriodClosureRecord {
  kind: 'month' | 'year';
  /** YYYY-MM or YYYY. */
  period: string;
  at: string;
  deviceId: string;
  payload: EventPayloads['month.closed'] | EventPayloads['year.closed'];
}

/** A public key registered for a device (`device.key_registered`), oldest first. */
export interface DeviceKeyRecord {
  eventId: Id;
  at: string;
  publicKeyJwk: Record<string, unknown>;
  algorithm: 'ECDSA-P256-SHA256';
}

export interface PriceRuleRecord {
  level: PriceRuleLevel;
  targetId: string | null;
  targetMarginBps: Bps;
  floorMarginBps: Bps;
  stepMicros: Micros | null;
  at: string;
  eventId: Id;
}

/** What one `label.printed` event froze. The first non-reprint record is the original print. */
export interface PrintRecord {
  eventId: Id;
  at: string;
  jobId: Id;
  snapshotId: Id | null;
  templateId: Id | null;
  template: LabelTemplateConfig | null;
  document: LabelDocument | null;
  copies: number;
  reprint: boolean;
}

export interface LabelBinding {
  snapshotId: Id;
  at: string;
  eventId: Id;
}

/** One `grid.computed` event, kept as the current grid when it is the latest by `at`, then by log order. */
export interface GridRecord {
  at: string;
  eventId: Id;
  payload: EventPayloads['grid.computed'];
}

export const priceRuleKey = (level: PriceRuleLevel, targetId: string | null): string =>
  `${level}|${targetId ?? ''}`;

export const dayKey = (deviceId: string, day: string): string => `${deviceId}|${day}`;

export interface DeliveryState {
  delivery: Delivery;
  /** Every line event, in order, including replaced drafts (history). */
  lineHistory: DeliveryLine[];
  /** Ids of lines replaced by a later line. */
  replaced: Set<Id>;
  validatedAt: string | null;
}

interface FillRef {
  at: string;
  id: Id;
  fill: ContainerFill;
}

export interface ContainerState {
  container: Container;
  currentLotId: Id | null;
  currentFill: ContainerFill | null;
  fillCount: number;
}

/** One entry of the lotId index: what happened to a lot, in event order. */
export type LotEntry =
  | {
      kind: 'stock';
      pos: number;
      at: string;
      reason: string;
      quantity: number;
      refId: Id | null;
      note: string | null;
    }
  | { kind: 'fill'; pos: number; at: string; fill: ContainerFill }
  | {
      kind: 'sale';
      pos: number;
      at: string;
      saleId: Id;
      lineId: Id;
      productId: Id;
      quantity: number;
    };

export interface SaleEntry {
  pos: number;
  at: string;
  saleId: Id;
  lineId: Id;
  lotId: Id | null;
  quantity: number;
}

export type ExternalEntity = EventPayloads['external_ref.linked']['entity'];

export interface OpeningRecord {
  productId: Id;
  source: string;
  pendingId: Id | null;
  lotId: Id;
  quantity: number;
  deviceId: string;
  actor: string;
  at: string;
}

/** One `delivery.validated` event. */
export interface ValidationRecord {
  eventId: Id;
  at: string;
  deviceId: string;
  actor: string;
  lines: { lineId: Id; lotId: Id }[] | null;
}

export interface SettledIssue {
  eventId: Id;
  at: string;
  actor: string;
  note: string;
}

export type OpeningPending = EventPayloads['stock.opening_pending'] & { at: string };

/** Key of the external identity index. NUL cannot appear in a name typed or read from a file. */
export const externalKey = (entity: ExternalEntity, source: string, id: string): string =>
  `${entity}\u0000${source}\u0000${id}`;

export const salesHistoryKey = (source: string, day: string): string => `${source}\u0000${day}`;

/** Imported sales row, compact: the projection keeps years of them. */
export type ImportedRow = [
  productId: Id | null,
  unit: SaleUnit,
  quantity: number,
  totalTtcMicros: number,
  /** Kept for unmatched rows only. */
  label: string | null,
];

/** The winning `sales_history.imported` of one (source, day). FISCAL: statistics only. */
export interface ImportedSalesDay {
  source: string;
  day: string;
  importId: Id;
  at: string;
  eventId: Id;
  ticketCount: number | null;
  withKiloSales: boolean;
  /** `salesDayDigest` of the event content. */
  digest: string;
  rows: ImportedRow[];
}

export const openingKey = (productId: Id, source: string): string => `${productId}\u0000${source}`;

/** Events that can change what an import plan would do: a plan older than one of them is stale. */
const CATALOGUE_EVENT = /^(supplier|product|supplier_product|code_alias|external_ref|price)[._]/;

/**
 * The single read model. Derived only from events; `apply` is deterministic and
 * idempotent by event id. `KiloState.rebuild(events)` equals incremental application.
 */
export class KiloState {
  readonly suppliers = new Map<Id, Supplier>();
  readonly products = new Map<Id, Product>();
  readonly supplierProducts = new Map<Id, SupplierProduct>();
  readonly codeAliases = new Map<Id, CodeAlias>();
  /** Aliases that lost a code to an earlier claim of another product (see `settleCodes`). */
  readonly shadowedAliases = new Map<Id, CodeAlias>();
  /** Event that created each alias and each supplier reference: the order of code claims. */
  readonly aliasClaims = new Map<Id, Claim>();
  readonly supplierProductClaims = new Map<Id, Claim>();
  /** Item code to the products holding it, with the event that gave it to each. */
  readonly itemCodeClaims = new Map<string, Map<Id, Claim>>();
  /**
   * `code_alias.reassigned` by event id. Each one also stands in `codeAliases` under that id, so
   * the till's code map follows it.
   */
  readonly codeReassignments = new Map<Id, EventPayloads['code_alias.reassigned']>();
  /** External identity (see `externalKey`) to the entity holding it; earliest claim wins. */
  readonly externalRefs = new Map<string, { entityId: Id; claim: Claim }>();
  /** Opening stock recorded (see `openingKey`). */
  readonly openingStock = new Set<string>();
  /** Opening stock waiting for lot and DLC/DDM, by pending id. */
  readonly openingPending = new Map<Id, OpeningPending>();
  readonly openingResolved = new Set<Id>();
  /**
   * Opening stock movements, grouped by the waiting entry they complete, else by
   * `openingKey`. A group written by two devices is stock entered twice.
   */
  readonly openingRecords = new Map<string, OpeningRecord[]>();
  /** Every validation of a delivery: two devices may each have written one. */
  readonly deliveryValidations = new Map<Id, ValidationRecord[]>();
  /** Lots created by the validations of a delivery, with the device that wrote each. */
  readonly deliveryLots = new Map<Id, { lotId: Id; deviceId: string }[]>();
  /** The device that wrote each delivery line. */
  readonly lineDevices = new Map<Id, string>();
  /** The devices that removed each line id (`delivery.line_cancelled`). */
  readonly lineRemovers = new Map<Id, Set<string>>();
  /** `issue.settled` by issue id; the earliest one is kept. */
  readonly settledIssues = new Map<string, SettledIssue>();
  /** Counts the events an import plan depends on (not sales, not technical events). */
  catalogRevision = 0;
  /** True when a reference or an alias was applied since the last `settle()`. */
  codesDirty = false;
  readonly deliveries = new Map<Id, DeliveryState>();
  /**
   * Withdrawn line ids per delivery (`delivery.line_cancelled`). Kept apart from `deliveries` so
   * that it holds whatever arrives first: the withdrawal, the line or the delivery.
   */
  readonly cancelledLines = new Map<Id, Set<Id>>();
  readonly lots = new Map<Id, Lot>();
  readonly lotClosedAt = new Map<Id, string>();
  readonly containers = new Map<Id, ContainerState>();
  readonly users = new Map<Id, User>();
  readonly printJobs = new Map<Id, PrintJob>();
  /** Event time and id of each `label.queued`, in queue order of arrival. */
  readonly printJobAt = new Map<Id, { at: string; eventId: Id }>();
  /** `label.bound`: effective snapshot of a job queued before its price was validated. */
  readonly labelBindings = new Map<Id, LabelBinding>();
  /** `label.printed` records per job, ordered by (at, event id). */
  readonly printRecords = new Map<Id, PrintRecord[]>();
  /** Printed price-embedded labels by EAN-13 (first print wins): what the till compares against. */
  readonly printedByEan = new Map<
    string,
    {
      jobId: Id;
      netGrams: number;
      priceToPayMicros: number;
      snapshotId: Id | null;
      unitPriceMicros: number | null;
      at: string;
    }
  >();
  /** EAN-13 codes of labels a sale line carried: those labels are sold. */
  readonly soldEans = new Set<string>();
  /** Active stored template per kind, latest save by (time, event id). */
  readonly labelTemplates = new Map<
    LabelKind,
    { template: LabelTemplateConfig; at: string; eventId: Id }
  >();
  /** Remaining quantity per lot (sum of signed stock.moved). */
  readonly stockByLot = new Map<Id, number>();
  readonly stockByProduct = new Map<Id, number>();
  readonly receivedByLot = new Map<Id, number>();
  /** Price snapshot placeholder: latest validated snapshot id per product. */
  readonly latestSnapshotByProduct = new Map<Id, Id>();
  readonly lastOriginByProduct = new Map<Id, string>();
  /** Index lotId -> entries (event positions). */
  readonly lotIndex = new Map<Id, LotEntry[]>();
  /** Index `${productId}|${day}` -> sale allocations (Europe/Paris day). */
  readonly salesByProductDay = new Map<string, SaleEntry[]>();
  /** Europe/Paris days with at least one Kilo sale. */
  readonly kiloSaleDays = new Set<string>();
  /** Imported history by `salesHistoryKey`. Never read by tickets, closures or stock. */
  readonly salesHistory = new Map<string, ImportedSalesDay>();
  /** Lots per product, in creation order. */
  readonly lotsByProduct = new Map<Id, Id[]>();
  /** Latest container fill time per lot. */
  readonly lastFillByLot = new Map<Id, string>();
  /** Price snapshots by id, built from price.proposed + price.validated (either order). */
  readonly snapshots = new Map<Id, PriceSnapshot>();
  /** Snapshots per product, sorted by validity start. */
  readonly snapshotsByProduct = new Map<Id, PriceSnapshot[]>();
  readonly proposals = new Map<Id, EventPayloads['price.proposed']>();
  readonly validations = new Map<Id, EventPayloads['price.validated']>();
  /** Event time of each proposal. */
  readonly proposalAt = new Map<Id, string>();
  /** Proposal ids per product, in event order. */
  readonly proposalsByProduct = new Map<Id, Id[]>();
  /** Proposals ignored by the manager (`price.rejected`). */
  readonly rejections = new Map<Id, { reason: string | null; at: string }>();
  /** Current margin rules by `level|targetId`; the latest write by (time, event id) wins. */
  readonly priceRules = new Map<string, PriceRuleRecord>();
  readonly salesById = new Map<Id, SaleRecord>();
  /** `${deviceId}|${day}` -> sales, in event order. */
  readonly salesByDay = new Map<string, SaleRecord[]>();
  /** Last ticket number per device (unbroken sequence). */
  readonly ticketCounter = new Map<string, number>();
  readonly refundsBySale = new Map<Id, RefundRecord[]>();
  readonly refundsByDay = new Map<string, RefundRecord[]>();
  readonly abandonedByDay = new Map<string, EventPayloads['sale.abandoned'][]>();
  /** First `sale.abandoned` event of each ticket id (a ticket has one outcome). */
  readonly abandonedByTicket = new Map<Id, KiloEvent>();
  /** First `sale.recovered` event per abandoned ticket id (a ticket is recovered once). */
  readonly recoveredByTicket = new Map<Id, KiloEvent>();
  /** Current settings (`settings.changed`), last write wins by event order. */
  readonly settings = new Map<string, SettingValue>();
  /**
   * FISCAL: append-only history of `settings.changed` per key, kept sorted by (at ms, event id)
   * so the result does not depend on arrival order. Read by `settingsAt`.
   */
  readonly settingsHistory = new Map<string, SettingChange[]>();
  /** Product id by in-store weighed-label item code (earliest claim by (time, id) wins). */
  readonly productByItemCode = new Map<string, Id>();
  /** Low-stock thresholds from `settings.changed` keys `lowStock:<productId>`. */
  readonly lowStockThreshold = new Map<Id, number>();
  /**
   * Storefront events (`storefront.*`) folded by core's `reduceStorefrontSource`. Only the
   * online, banners, offers and pickup parts are filled here; see `storefrontSourceOf`.
   */
  readonly storefront: StorefrontSource = emptyStorefrontSource();
  /** Click and collect orders (`order.*`), folded by core's `reduceOrderSource`. */
  readonly orders: OrderSource = {};
  /** Latest dynamic grid computation by (payload.at, event id): same on every device. */
  readonly gridState: { current: GridRecord | null } = { current: null };
  readonly closures = new Map<string, ClosureRecord>();
  /** FISCAL: month and year closures, key `deviceId|period`, in event order. */
  readonly periodClosures = new Map<string, PeriodClosureRecord>();
  /** FISCAL: registered public keys per device. */
  readonly deviceKeys = new Map<string, DeviceKeyRecord[]>();
  /** FISCAL: last closure signature per device (day, month or year), the head of the chain. */
  readonly lastClosureSignature = new Map<string, string>();
  /** FISCAL: running perpetual grand totals per device, after the latest Z. */
  readonly grandByDevice = new Map<string, GrandTotals>();
  /**
   * FISCAL: head of the ticket chain per device: the last signature of a ticket or refund. The
   * ticket chain is separate from the closure chain (`lastClosureSignature`).
   */
  readonly lastTicketSignature = new Map<string, string>();
  /** FISCAL: running perpetual net grand total per device (sales minus refunds, micro-EUR). */
  readonly netByDevice = new Map<string, number>();
  /** Reprints per ticket id, in copy order. */
  readonly ticketCopies = new Map<Id, TicketCopyRecord[]>();
  /** Technical events journal, in event order. */
  readonly techEvents: TechRecord[] = [];
  /** Last `software_version` recorded per device. */
  readonly softwareVersionByDevice = new Map<string, string>();
  /** Device ids already declared replaced (`register.replaced`). */
  readonly replacedDeviceIds = new Set<string>();
  /** Latest closed business day per device. */
  readonly lastClosedDay = new Map<string, string>();
  /** Events skipped because their payload is invalid (never thrown, kept for diagnosis). */
  readonly invalidEvents: { id: Id; type: string; reason: string }[] = [];
  private readonly seen = new Set<Id>();
  private readonly fillRefs = new Map<Id, FillRef[]>();
  private readonly closedByContainer = new Map<Id, Map<Id, string>>();
  private position = 0;

  get eventCount(): number {
    return this.position;
  }

  /**
   * Version of a persisted projection. Bump when `apply` changes meaning; a change in the set of
   * state fields invalidates it too (see `projectionVersion`).
   */
  static readonly PROJECTION_VERSION = 1;

  /** True on a store loaded with a pilot dataset (« magasin d'essai »). Derived from settings. */
  get trialStore(): boolean {
    const v = this.settings.get(TRIAL_STORE_KEY);
    return typeof v === 'string' && v !== '';
  }

  /** Own data of the projection, structured-cloneable (Maps and Sets), without the prototype. */
  toSnapshot(): object {
    // `seen` (one id per event) is left out: it only guards against re-applying an event, and a
    // restored projection resumes after its cursor, so events before it are never offered again.
    const { seen: _seen, ...data } = this;
    void _seen;
    return data;
  }

  /** Rebuild a state from `toSnapshot` data; undefined if the shape does not match this code. */
  static fromSnapshot(data: unknown): KiloState | undefined {
    if (typeof data !== 'object' || data === null) return undefined;
    const fresh = new KiloState();
    const keys = Object.keys(fresh).filter((k) => k !== 'seen');
    const d = data as Record<string, unknown>;
    for (const k of keys) {
      const want = (fresh as unknown as Record<string, unknown>)[k];
      const got = d[k];
      if (typeof got !== typeof want) return undefined;
      if (want instanceof Map ? !(got instanceof Map) : false) return undefined;
      if (want instanceof Set ? !(got instanceof Set) : false) return undefined;
      if (Array.isArray(want) !== Array.isArray(got)) return undefined;
    }
    if (Object.keys(d).length !== keys.length) return undefined;
    return Object.assign(fresh, d);
  }

  static rebuild(events: Iterable<KiloEvent>): KiloState {
    const s = new KiloState();
    for (const e of events) s.apply(e);
    s.settle();
    return s;
  }

  activeLines(deliveryId: Id): DeliveryLine[] {
    const d = this.deliveries.get(deliveryId);
    if (!d) return [];
    const current = d.lineHistory.filter((l) => !d.replaced.has(l.id));
    if (!this.cancelledLines.has(deliveryId)) return current;
    return current.filter((l) => !this.isLineCancelled(deliveryId, l.id));
  }

  /**
   * True when the line, or an earlier draft it replaces, was withdrawn: an edit made on another
   * device at the same time does not bring a withdrawn line back.
   */
  isLineCancelled(deliveryId: Id, lineId: Id): boolean {
    const cancelled = this.cancelledLines.get(deliveryId);
    if (!cancelled) return false;
    const history = this.deliveries.get(deliveryId)?.lineHistory ?? [];
    const replaces = new Map(history.map((l) => [l.id, l.replaces ?? null]));
    const visited = new Set<Id>();
    let id: Id | null = lineId;
    while (id !== null && !visited.has(id)) {
      if (cancelled.has(id)) return true;
      visited.add(id);
      id = replaces.get(id) ?? null;
    }
    return false;
  }

  /** Supplier product ids with their raw alias codes, as the matching cascade expects. */
  aliasContext(): MatchAlias[] {
    const out: MatchAlias[] = [];
    const corrected = correctedClaims(this).aliases;
    for (const aliases of [this.codeAliases, this.shadowedAliases]) {
      for (const a of aliases.values()) {
        const sp = this.supplierProducts.get(a.supplierProductId);
        const claim = this.aliasClaims.get(a.id);
        if (sp && !corrected.has(a.id))
          out.push({
            code: a.rawCode,
            supplierProductId: sp.id,
            supplierId: sp.supplierId,
            ...(claim ? { claim } : {}),
            ...(this.codeReassignments.has(a.id) ? { reassigned: true as const } : {}),
          });
      }
    }
    return out;
  }

  /** Supplier references with the claim of each, as the matching cascade expects. */
  referenceContext(): (SupplierProduct & { claim?: Claim })[] {
    const corrected = correctedClaims(this).references;
    return [...this.supplierProducts.values()].map((sp) => {
      const claim = this.supplierProductClaims.get(sp.id);
      const seen = corrected.has(sp.id) ? { ...sp, gtin: null } : sp;
      return claim ? { ...seen, claim } : seen;
    });
  }

  /** Call after a batch of `apply` and before reading the code maps. */
  settle(): void {
    if (!this.codesDirty) return;
    settleCodes(this);
    this.codesDirty = false;
  }

  private entries(lotId: Id): LotEntry[] {
    let l = this.lotIndex.get(lotId);
    if (!l) {
      l = [];
      this.lotIndex.set(lotId, l);
    }
    return l;
  }

  /**
   * The current lot of a bin is the lot of its latest fill by fill time (`filledAt`, then
   * event id), never by arrival order, so a live projection and a rebuild agree under any
   * import order (invariant 6). `lotClosedAt` follows the same order.
   */
  private placeFill(eventId: Id, fill: ContainerFill): void {
    const c = this.containers.get(fill.containerId)!;
    let refs = this.fillRefs.get(fill.containerId);
    if (!refs) this.fillRefs.set(fill.containerId, (refs = []));
    const ref: FillRef = { at: fill.filledAt, id: eventId, fill };
    const before = (a: FillRef, b: FillRef) => a.at < b.at || (a.at === b.at && a.id < b.id);
    let i = refs.length;
    while (i > 0 && before(ref, refs[i - 1]!)) i--;
    refs.splice(i, 0, ref);
    const closed = this.closedByContainer.get(fill.containerId) ?? new Map<Id, string>();
    this.closedByContainer.set(fill.containerId, closed);
    const touched = new Set<Id>();
    if (i === refs.length - 1) {
      const prev = refs[i - 1];
      if (prev && prev.fill.lotId !== fill.lotId) {
        closed.set(prev.fill.lotId, ref.at);
        touched.add(prev.fill.lotId);
      }
    } else {
      for (const l of closed.keys()) touched.add(l);
      closed.clear();
      for (let k = 1; k < refs.length; k++) {
        const a = refs[k - 1]!.fill.lotId;
        if (a !== refs[k]!.fill.lotId) {
          closed.set(a, refs[k]!.at);
          touched.add(a);
        }
      }
    }
    for (const lot of touched) {
      let latest: string | undefined;
      for (const m of this.closedByContainer.values()) {
        const t = m.get(lot);
        if (t !== undefined && (latest === undefined || t > latest)) latest = t;
      }
      if (latest === undefined) this.lotClosedAt.delete(lot);
      else this.lotClosedAt.set(lot, latest);
    }
    const last = refs[refs.length - 1]!;
    c.currentLotId = last.fill.lotId;
    c.currentFill = last.fill;
    c.fillCount = refs.length;
  }

  has(id: Id): boolean {
    return this.seen.has(id);
  }

  /** Never throws: an event with an invalid payload is skipped and recorded. */
  apply(event: KiloEvent): void {
    if (this.seen.has(event.id)) return;
    this.seen.add(event.id);
    const invalid = validateEventPayload(event.type, event.payload);
    if (invalid) {
      this.invalidEvents.push({ id: event.id, type: String(event.type), reason: invalid });
      return;
    }
    try {
      this.applyValid(event);
    } catch (err) {
      this.invalidEvents.push({
        id: event.id,
        type: String(event.type),
        reason: err instanceof Error ? err.message : 'apply failed',
      });
    }
  }

  private applyValid(event: KiloEvent): void {
    const pos = this.position++;
    if (
      CATALOGUE_EVENT.test(event.type) ||
      (event.type === 'stock.moved' &&
        (event.payload.reason === 'reception' || event.payload.reason === 'opening')) ||
      event.type === 'stock.opening_pending'
    )
      this.catalogRevision++;
    switch (event.type) {
      case 'supplier.created':
        this.suppliers.set(event.payload.supplier.id, event.payload.supplier);
        this.claimExternal('supplier', event.payload.supplier, event);
        break;
      case 'external_ref.linked':
        this.claimExternal(
          event.payload.entity,
          { id: event.payload.entityId, externalRef: event.payload.externalRef },
          event,
        );
        break;
      case 'stock.opening_pending':
        this.openingPending.set(event.payload.pendingId, { ...event.payload, at: event.at });
        break;
      case 'product.created':
        this.products.set(event.payload.product.id, event.payload.product);
        this.claimExternal('product', event.payload.product, event);
        this.claimItemCode(event.payload.product.id, event.payload.product.itemCode, {
          at: event.at,
          eventId: event.id,
        });
        break;
      case 'product.updated': {
        const p = this.products.get(event.payload.productId);
        if (p) {
          const { itemCode, lowStockThreshold, ...rest } = event.payload.changes;
          const next: Product = { ...p, ...rest };
          // A new allergen list is data: it replaces « non renseigné ».
          if (rest.allergens !== undefined && rest.allergensUnknown === undefined)
            delete next.allergensUnknown;
          if (lowStockThreshold === null) delete next.lowStockThreshold;
          else if (lowStockThreshold !== undefined) next.lowStockThreshold = lowStockThreshold;
          if (itemCode !== undefined) {
            if (p.itemCode !== undefined && p.itemCode !== itemCode)
              this.releaseItemCode(p.id, p.itemCode);
            if (itemCode === null) delete next.itemCode;
            else next.itemCode = itemCode;
            this.products.set(p.id, next);
            this.claimItemCode(p.id, itemCode ?? undefined, { at: event.at, eventId: event.id });
          } else this.products.set(p.id, next);
        }
        break;
      }
      case 'supplier_product.created':
        this.supplierProducts.set(event.payload.supplierProduct.id, event.payload.supplierProduct);
        this.supplierProductClaims.set(event.payload.supplierProduct.id, {
          at: event.at,
          eventId: event.id,
        });
        this.claimExternal('supplier_product', event.payload.supplierProduct, event);
        this.codesDirty = true;
        break;
      case 'supplier_product.price_updated': {
        const sp = this.supplierProducts.get(event.payload.supplierProductId);
        if (sp) {
          this.supplierProducts.set(sp.id, {
            ...sp,
            purchasePriceHtMicros: event.payload.purchasePriceHtMicros,
          });
        }
        break;
      }
      case 'code_alias.created':
        this.codeAliases.set(event.payload.alias.id, event.payload.alias);
        this.aliasClaims.set(event.payload.alias.id, { at: event.at, eventId: event.id });
        this.codesDirty = true;
        break;
      case 'code_alias.reassigned': {
        const p = event.payload;
        this.codeReassignments.set(event.id, p);
        this.codeAliases.set(event.id, {
          id: event.id,
          rawCode: p.key,
          codeType: codeTypeOfKey(p.key),
          supplierProductId: p.toSupplierProductId,
        });
        this.aliasClaims.set(event.id, { at: event.at, eventId: event.id });
        this.codesDirty = true;
        break;
      }
      case 'delivery.opened':
        this.deliveries.set(event.payload.delivery.id, {
          delivery: event.payload.delivery,
          lineHistory: [],
          replaced: new Set(),
          validatedAt: null,
        });
        break;
      case 'delivery.line_added': {
        this.lineDevices.set(event.payload.line.id, event.deviceId);
        const d = this.deliveries.get(event.payload.line.deliveryId);
        if (d) {
          d.lineHistory.push(event.payload.line);
          if (event.payload.line.replaces) d.replaced.add(event.payload.line.replaces);
        }
        break;
      }
      case 'delivery.line_cancelled': {
        const { deliveryId, lineId } = event.payload;
        let ids = this.cancelledLines.get(deliveryId);
        if (!ids) this.cancelledLines.set(deliveryId, (ids = new Set()));
        ids.add(lineId);
        let by = this.lineRemovers.get(lineId);
        if (!by) this.lineRemovers.set(lineId, (by = new Set()));
        by.add(event.deviceId);
        break;
      }
      case 'issue.settled': {
        const { issueId, note } = event.payload;
        const cur = this.settledIssues.get(issueId);
        const claim = { at: event.at, eventId: event.id };
        if (!cur || claimBefore(claim, cur))
          this.settledIssues.set(issueId, { ...claim, actor: event.actor, note });
        break;
      }
      case 'delivery.validated': {
        const id = event.payload.deliveryId;
        let validations = this.deliveryValidations.get(id);
        if (!validations) this.deliveryValidations.set(id, (validations = []));
        validations.push({
          eventId: event.id,
          at: event.at,
          deviceId: event.deviceId,
          actor: event.actor,
          lines: event.payload.lines ?? null,
        });
        const d = this.deliveries.get(event.payload.deliveryId);
        if (d) {
          d.delivery = { ...d.delivery, status: 'validated' };
          d.validatedAt = event.at;
        }
        break;
      }
      case 'lot.created': {
        const lot = event.payload.lot;
        this.lots.set(lot.id, lot);
        {
          let l = this.lotsByProduct.get(lot.productId);
          if (!l) this.lotsByProduct.set(lot.productId, (l = []));
          l.push(lot.id);
        }
        if (lot.origin) this.lastOriginByProduct.set(lot.productId, lot.origin);
        if (lot.deliveryId) {
          let l = this.deliveryLots.get(lot.deliveryId);
          if (!l) this.deliveryLots.set(lot.deliveryId, (l = []));
          l.push({ lotId: lot.id, deviceId: event.deviceId });
        }
        break;
      }
      case 'container.created':
        this.containers.set(event.payload.container.id, {
          container: event.payload.container,
          currentLotId: null,
          currentFill: null,
          fillCount: 0,
        });
        break;
      case 'container.filled': {
        const fill = event.payload.fill;
        if (this.containers.has(fill.containerId)) this.placeFill(event.id, fill);
        if ((this.lastFillByLot.get(fill.lotId) ?? '') < fill.filledAt)
          this.lastFillByLot.set(fill.lotId, fill.filledAt);
        this.entries(fill.lotId).push({ kind: 'fill', pos, at: fill.filledAt, fill });
        break;
      }
      case 'stock.moved': {
        const { lotId, productId, quantity, reason, refId } = event.payload;
        this.stockByLot.set(lotId, (this.stockByLot.get(lotId) ?? 0) + quantity);
        this.stockByProduct.set(productId, (this.stockByProduct.get(productId) ?? 0) + quantity);
        if (reason === 'opening') {
          if (refId?.startsWith('opening:'))
            this.openingStock.add(openingKey(productId, refId.slice('opening:'.length)));
          if (event.payload.pendingId) this.openingResolved.add(event.payload.pendingId);
          const source = refId?.startsWith('opening:') ? refId.slice('opening:'.length) : '';
          const pendingId = event.payload.pendingId ?? null;
          const group = pendingId ?? openingKey(productId, source);
          let records = this.openingRecords.get(group);
          if (!records) this.openingRecords.set(group, (records = []));
          records.push({
            productId,
            source,
            pendingId,
            lotId,
            quantity,
            deviceId: event.deviceId,
            actor: event.actor,
            at: event.at,
          });
        }
        if (reason === 'reception' || reason === 'opening') {
          this.receivedByLot.set(lotId, (this.receivedByLot.get(lotId) ?? 0) + quantity);
        }
        this.entries(lotId).push({
          kind: 'stock',
          pos,
          at: event.at,
          reason,
          quantity,
          refId,
          note: event.payload.note ?? null,
        });
        break;
      }
      case 'settings.changed': {
        const { key, value } = event.payload;
        this.settings.set(key, value);
        {
          const ms = Date.parse(event.at);
          let h = this.settingsHistory.get(key);
          if (!h) this.settingsHistory.set(key, (h = []));
          const entry: SettingChange = { ms: Number.isNaN(ms) ? 0 : ms, id: event.id, value };
          let i = h.length;
          while (
            i > 0 &&
            (h[i - 1]!.ms > entry.ms || (h[i - 1]!.ms === entry.ms && h[i - 1]!.id > entry.id))
          )
            i--;
          h.splice(i, 0, entry);
        }
        if (key.startsWith(LOW_STOCK_PREFIX) && typeof value === 'number')
          this.lowStockThreshold.set(key.slice(LOW_STOCK_PREFIX.length), value);
        break;
      }
      case 'sales_history.imported': {
        const p = event.payload;
        const key = salesHistoryKey(p.source, p.day);
        const cur = this.salesHistory.get(key);
        if (cur && (cur.at > event.at || (cur.at === event.at && cur.eventId > event.id))) break;
        this.salesHistory.set(key, {
          source: p.source,
          day: p.day,
          importId: p.importId,
          at: event.at,
          eventId: event.id,
          ticketCount: p.ticketCount ?? null,
          withKiloSales: p.withKiloSales === true,
          digest: salesDayDigest(p),
          rows: p.rows.map((r) => [
            r.productId,
            r.unit,
            r.quantity,
            r.totalTtcMicros,
            r.productId === null ? r.label : null,
          ]),
        });
        break;
      }
      case 'price.proposed': {
        const p = event.payload;
        if (!this.proposals.has(p.proposalId)) {
          this.proposalAt.set(p.proposalId, event.at);
          let l = this.proposalsByProduct.get(p.productId);
          if (!l) this.proposalsByProduct.set(p.productId, (l = []));
          l.push(p.proposalId);
        }
        this.proposals.set(p.proposalId, p);
        this.resolveSnapshot(p.proposalId);
        break;
      }
      case 'price.rejected':
        if (!this.rejections.has(event.payload.proposalId))
          this.rejections.set(event.payload.proposalId, {
            reason: event.payload.reason,
            at: event.at,
          });
        break;
      case 'price_rule.set': {
        const p = event.payload;
        const key = priceRuleKey(p.level, p.targetId ?? null);
        const cur = this.priceRules.get(key);
        if (!cur || cur.at < event.at || (cur.at === event.at && cur.eventId < event.id))
          this.priceRules.set(key, {
            level: p.level,
            targetId: p.targetId ?? null,
            targetMarginBps: p.targetMarginBps,
            floorMarginBps: p.floorMarginBps,
            stepMicros: p.stepMicros ?? null,
            at: event.at,
            eventId: event.id,
          });
        break;
      }
      case 'storefront.product_set':
      case 'storefront.banner_set':
      case 'storefront.offer_set':
      case 'storefront.pickup_set':
        reduceStorefrontSource(this.storefront, event);
        break;
      case 'order.placed':
      case 'order.accepted':
      case 'order.line_unavailable':
      case 'order.ready':
      case 'order.collected':
      case 'order.cancelled':
        reduceOrderSource(this.orders, event);
        break;
      case 'price.validated':
        this.latestSnapshotByProduct.set(event.payload.productId, event.payload.snapshotId);
        this.validations.set(event.payload.proposalId, event.payload);
        this.resolveSnapshot(event.payload.proposalId);
        break;
      case 'sale.abandoned': {
        const p = event.payload;
        const key = dayKey(p.deviceId || event.deviceId, p.businessDay);
        let l = this.abandonedByDay.get(key);
        if (!l) this.abandonedByDay.set(key, (l = []));
        l.push(p);
        if (!this.abandonedByTicket.has(p.ticketId)) this.abandonedByTicket.set(p.ticketId, event);
        break;
      }
      case 'sale.recovered': {
        const p = event.payload;
        if (!this.recoveredByTicket.has(p.abandonedTicketId))
          this.recoveredByTicket.set(p.abandonedTicketId, event);
        break;
      }
      case 'sale.refunded': {
        const p = event.payload;
        const rec: RefundRecord = {
          ...p,
          at: event.at,
          deviceId: p.deviceId ?? event.deviceId,
          businessDay: p.businessDay ?? parisDay(event.at),
        };
        this.netByDevice.set(
          rec.deviceId,
          (this.netByDevice.get(rec.deviceId) ?? 0) - p.totalMicros,
        );
        if (p.signature) this.lastTicketSignature.set(rec.deviceId, p.signature);
        let a = this.refundsBySale.get(p.saleId);
        if (!a) this.refundsBySale.set(p.saleId, (a = []));
        a.push(rec);
        const key = dayKey(rec.deviceId, rec.businessDay);
        let b = this.refundsByDay.get(key);
        if (!b) this.refundsByDay.set(key, (b = []));
        b.push(rec);
        break;
      }
      case 'day.closed': {
        const p = event.payload;
        const deviceId = p.deviceId ?? event.deviceId;
        const prevGrand = this.grandByDevice.get(deviceId);
        const grandAfter: GrandTotals | undefined =
          p.grand ?? grandAfterLegacyZ(prevGrand, p.z, p.salesCount, p.totalMicros);
        if (grandAfter) this.grandByDevice.set(deviceId, grandAfter);
        this.closures.set(dayKey(deviceId, p.day), {
          at: event.at,
          deviceId,
          payload: p,
          ...(grandAfter ? { grandAfter } : {}),
        });
        if (p.signature) this.lastClosureSignature.set(deviceId, p.signature);
        const prev = this.lastClosedDay.get(deviceId);
        if (!prev || prev < p.day) this.lastClosedDay.set(deviceId, p.day);
        break;
      }
      case 'month.closed':
      case 'year.closed': {
        const p = event.payload as EventPayloads['month.closed'] & EventPayloads['year.closed'];
        const kind = event.type === 'month.closed' ? 'month' : 'year';
        const period = kind === 'month' ? p.month : p.year;
        const deviceId = p.deviceId ?? event.deviceId;
        const key = `${deviceId}|${period}`;
        // first closure of a period wins (a replayed or duplicate one never overrides it)
        if (!this.periodClosures.has(key))
          this.periodClosures.set(key, { kind, period, at: event.at, deviceId, payload: p });
        if (p.signature) this.lastClosureSignature.set(deviceId, p.signature);
        break;
      }
      case 'device.key_registered': {
        const p = event.payload;
        const list = this.deviceKeys.get(p.deviceId) ?? [];
        list.push({
          eventId: event.id,
          at: event.at,
          publicKeyJwk: p.publicKeyJwk,
          algorithm: p.algorithm,
        });
        this.deviceKeys.set(p.deviceId, list);
        break;
      }
      case 'sale.completed': {
        const sale = event.payload.sale;
        {
          const deviceId = sale.deviceId ?? event.deviceId;
          const businessDay = sale.businessDay ?? parisDay(sale.at);
          const rec: SaleRecord = { sale, deviceId, businessDay, pos };
          if (!this.salesById.has(sale.id)) {
            this.netByDevice.set(
              deviceId,
              (this.netByDevice.get(deviceId) ?? 0) + sale.totalMicros,
            );
            if (sale.signature) this.lastTicketSignature.set(deviceId, sale.signature);
          }
          this.salesById.set(sale.id, rec);
          const key = dayKey(deviceId, businessDay);
          let l = this.salesByDay.get(key);
          if (!l) this.salesByDay.set(key, (l = []));
          l.push(rec);
          // one continuous sequence per device, never reset at the Z
          if ((this.ticketCounter.get(deviceId) ?? 0) < (sale.ticketNumber ?? 0))
            this.ticketCounter.set(deviceId, sale.ticketNumber ?? 0);
        }
        const day = parisDay(sale.at);
        this.kiloSaleDays.add(day);
        for (const line of sale.lines) {
          if (line.ean13) this.soldEans.add(line.ean13);
          const key = `${line.productId}|${day}`;
          let list = this.salesByProductDay.get(key);
          if (!list) {
            list = [];
            this.salesByProductDay.set(key, list);
          }
          if (line.allocations.length === 0) {
            list.push({
              pos,
              at: sale.at,
              saleId: sale.id,
              lineId: line.id,
              lotId: null,
              quantity: line.quantity,
            });
          }
          for (const a of line.allocations) {
            list.push({
              pos,
              at: sale.at,
              saleId: sale.id,
              lineId: line.id,
              lotId: a.lotId,
              quantity: a.quantity,
            });
            this.entries(a.lotId).push({
              kind: 'sale',
              pos,
              at: sale.at,
              saleId: sale.id,
              lineId: line.id,
              productId: line.productId,
              quantity: a.quantity,
            });
          }
        }
        break;
      }
      case 'grid.computed': {
        const cur = this.gridState.current;
        const at = event.payload.at;
        // latest `at` wins; on a tie the later event in log order wins (monotonic, so a
        // constant clock never lets an earlier grid beat a later recompute)
        if (!cur || cur.at <= at)
          this.gridState.current = { at, eventId: event.id, payload: event.payload };
        break;
      }
      case 'label.queued':
        if (!this.printJobs.has(event.payload.job.id)) {
          this.printJobAt.set(event.payload.job.id, { at: event.at, eventId: event.id });
          const printed = (this.printRecords.get(event.payload.job.id)?.length ?? 0) > 0;
          this.printJobs.set(
            event.payload.job.id,
            printed ? { ...event.payload.job, status: 'printed' } : event.payload.job,
          );
        }
        break;
      case 'label.bound': {
        const { jobId, snapshotId } = event.payload;
        const cur = this.labelBindings.get(jobId);
        // The latest binding by (time, event id) wins on every device, whatever the arrival order.
        if (!cur || cur.at < event.at || (cur.at === event.at && cur.eventId < event.id))
          this.labelBindings.set(jobId, { snapshotId, at: event.at, eventId: event.id });
        break;
      }
      case 'label.printed': {
        const p = event.payload;
        const rec: PrintRecord = {
          eventId: event.id,
          at: event.at,
          jobId: p.jobId,
          snapshotId: p.snapshotId ?? p.document?.priceSnapshotId ?? null,
          templateId: p.templateId ?? null,
          template: p.template ?? null,
          document: p.document ?? null,
          copies: p.copies ?? 1,
          reprint: p.reprint === true,
        };
        const doc = p.document;
        if (doc?.ean13 && doc.netGrams != null && doc.priceToPayMicros != null) {
          const prev = this.printedByEan.get(doc.ean13);
          if (!prev || prev.jobId > p.jobId)
            this.printedByEan.set(doc.ean13, {
              jobId: p.jobId,
              netGrams: doc.netGrams,
              priceToPayMicros: doc.priceToPayMicros,
              snapshotId: rec.snapshotId,
              unitPriceMicros: doc.unitPriceMicros ?? null,
              at: event.at,
            });
        }
        let l = this.printRecords.get(p.jobId);
        if (!l) this.printRecords.set(p.jobId, (l = []));
        l.push(rec);
        l.sort((a, b) => (a.at === b.at ? (a.eventId < b.eventId ? -1 : 1) : a.at < b.at ? -1 : 1));
        const j = this.printJobs.get(p.jobId);
        if (j) this.printJobs.set(j.id, { ...j, status: 'printed' });
        break;
      }
      case 'label_template.saved': {
        const t = event.payload.template;
        const cur = this.labelTemplates.get(t.kind);
        if (!cur || cur.at < event.at || (cur.at === event.at && cur.eventId < event.id))
          this.labelTemplates.set(t.kind, { template: t, at: event.at, eventId: event.id });
        break;
      }
      case 'user.created':
        this.users.set(event.payload.user.id, event.payload.user);
        break;
      case 'ticket.duplicated': {
        const p = event.payload;
        let l = this.ticketCopies.get(p.saleId);
        if (!l) this.ticketCopies.set(p.saleId, (l = []));
        l.push({ copyNumber: p.copyNumber, at: event.at, actor: event.actor, eventId: event.id });
        break;
      }
      case 'tech.event': {
        const p = event.payload;
        this.techEvents.push({
          eventId: event.id,
          at: event.at,
          kind: p.kind,
          detail: p.detail ?? null,
          ...(p.replacedDeviceId !== undefined ? { replacedDeviceId: p.replacedDeviceId } : {}),
          ...(p.reason !== undefined ? { reason: p.reason } : {}),
          actor: event.actor,
          deviceId: event.deviceId,
        });
        if (p.kind === 'register.replaced' && p.replacedDeviceId)
          this.replacedDeviceIds.add(p.replacedDeviceId);
        if (p.kind === 'software_version' && p.detail)
          this.softwareVersionByDevice.set(event.deviceId, p.detail);
        break;
      }
      default:
        break;
    }
  }

  private claimExternal(
    entity: ExternalEntity,
    holder: { id: Id; externalRef?: ExternalRef },
    event: KiloEvent,
  ): void {
    const ref = holder.externalRef;
    if (!ref) return;
    const key = externalKey(entity, ref.source, ref.id);
    const claim = { at: event.at, eventId: event.id };
    const cur = this.externalRefs.get(key);
    if (!cur || claimBefore(claim, cur.claim))
      this.externalRefs.set(key, { entityId: holder.id, claim });
  }

  private claimItemCode(productId: Id, code: string | undefined, claim: Claim): void {
    if (code === undefined) return;
    let holders = this.itemCodeClaims.get(code);
    if (!holders) this.itemCodeClaims.set(code, (holders = new Map()));
    // The product's earliest claim, not the first to arrive: every device must elect the same.
    const cur = holders.get(productId);
    if (!cur || claimBefore(claim, cur)) holders.set(productId, claim);
    this.electItemCode(code);
  }

  private releaseItemCode(productId: Id, code: string): void {
    this.itemCodeClaims.get(code)?.delete(productId);
    this.electItemCode(code);
  }

  private electItemCode(code: string): void {
    let best: [Id, Claim] | undefined;
    for (const holder of this.itemCodeClaims.get(code) ?? [])
      if (!best || claimBefore(holder[1], best[1])) best = holder;
    if (best) this.productByItemCode.set(code, best[0]);
    else {
      this.productByItemCode.delete(code);
      this.itemCodeClaims.delete(code);
    }
  }

  private resolveSnapshot(proposalId: Id): void {
    const p = this.proposals.get(proposalId);
    const v = this.validations.get(proposalId);
    if (!p || !v || this.snapshots.has(v.snapshotId)) return;
    const snap: PriceSnapshot = {
      id: v.snapshotId,
      productId: p.productId,
      costMicros: p.costMicros,
      priceTtcMicros: p.priceTtcMicros,
      unitPriceMicros: p.unitPriceMicros,
      at: v.validFrom,
      origin: p.origin,
    };
    this.snapshots.set(snap.id, snap);
    let l = this.snapshotsByProduct.get(snap.productId);
    if (!l) this.snapshotsByProduct.set(snap.productId, (l = []));
    l.push(snap);
    l.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }

  /** Snapshot in force at `at`: latest one starting at or before it (null if all start later). */
  currentSnapshot(productId: Id, at: string): PriceSnapshot | null {
    const l = this.snapshotsByProduct.get(productId);
    if (!l || l.length === 0) return null;
    let best: PriceSnapshot | null = null;
    for (const s of l) if (s.at <= at) best = s;
    return best;
  }

  /** Canonical plain-object form (sorted keys), used to compare projections. */
  toJSON(): unknown {
    const sorted = <V>(m: Map<string, V>): [string, V][] =>
      [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return {
      eventCount: this.position,
      suppliers: sorted(this.suppliers),
      products: sorted(this.products),
      supplierProducts: sorted(this.supplierProducts),
      codeAliases: sorted(new Map([...this.codeAliases, ...this.shadowedAliases])),
      codeReassignments: sorted(this.codeReassignments),
      deliveries: sorted(this.deliveries).map(([k, d]) => [
        k,
        { ...d, replaced: [...d.replaced].sort() },
      ]),
      cancelledLines: sorted(this.cancelledLines).map(([k, ids]) => [k, [...ids].sort()]),
      lots: sorted(this.lots),
      lotClosedAt: sorted(this.lotClosedAt),
      containers: sorted(this.containers),
      users: sorted(this.users),
      settings: sorted(this.settings),
      printJobs: sorted(this.printJobs),
      labelBindings: sorted(this.labelBindings),
      printRecords: sorted(this.printRecords),
      labelTemplates: [...this.labelTemplates.entries()].sort(),
      priceRules: sorted(this.priceRules),
      proposals: sorted(this.proposals),
      rejections: sorted(this.rejections),
      stockByLot: sorted(this.stockByLot),
      stockByProduct: sorted(this.stockByProduct),
      receivedByLot: sorted(this.receivedByLot),
      externalRefs: sorted(this.externalRefs),
      openingStock: [...this.openingStock].sort(),
      openingPending: sorted(this.openingPending),
      openingResolved: [...this.openingResolved].sort(),
      latestSnapshotByProduct: sorted(this.latestSnapshotByProduct),
      lotIndex: sorted(this.lotIndex),
      salesByProductDay: sorted(this.salesByProductDay),
      kiloSaleDays: [...this.kiloSaleDays].sort(),
      salesHistory: sorted(this.salesHistory),
      grid: this.gridState.current,
      storefront: this.storefront,
      orders: projectOrders(this.orders),
    };
  }
}

/** A reassignment carries the key only; its code type is read from the key's form. */
function codeTypeOfKey(key: string): CodeType {
  if (/^\d{13,14}$/.test(key)) return 'EAN-13';
  return key.startsWith('(') ? 'GS1-128' : 'QR';
}

/** Grand totals after a Z written before they were stored: fold its totals into the running ones. */
function grandAfterLegacyZ(
  prev: GrandTotals | undefined,
  z: ZTotals | undefined,
  salesCount: number,
  totalMicros: number,
): GrandTotals | undefined {
  try {
    return addToGrandTotals(prev, {
      salesCount: z?.salesCount ?? salesCount,
      refundsCount: z?.refundsCount ?? 0,
      salesTotalMicros: z?.salesTotalMicros ?? totalMicros,
      refundsTotalMicros: z?.refundsTotalMicros ?? 0,
    });
  } catch {
    return prev;
  }
}

/** Identifies the projection layout: code version plus the names of the state fields. */
export function projectionVersion(): string {
  return `${KiloState.PROJECTION_VERSION}:${Object.keys(new KiloState()).sort().join(',')}`;
}
