import type {
  CodeAlias,
  Container,
  ContainerFill,
  Delivery,
  DeliveryLine,
  Id,
  KiloEvent,
  Lot,
  PrintJob,
  Product,
  Supplier,
  SupplierProduct,
  User,
} from '@kilo/core';
import { validateEventPayload } from '@kilo/core';
import { parisDay } from './dates.js';

export interface DeliveryState {
  delivery: Delivery;
  /** Every line event, in order, including replaced drafts (history). */
  lineHistory: DeliveryLine[];
  /** Ids of lines replaced by a later line. */
  replaced: Set<Id>;
  validatedAt: string | null;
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

/**
 * The single read model. Derived only from events; `apply` is deterministic and
 * idempotent by event id. `KiloState.rebuild(events)` equals incremental application.
 */
export class KiloState {
  readonly suppliers = new Map<Id, Supplier>();
  readonly products = new Map<Id, Product>();
  readonly supplierProducts = new Map<Id, SupplierProduct>();
  readonly codeAliases = new Map<Id, CodeAlias>();
  readonly deliveries = new Map<Id, DeliveryState>();
  readonly lots = new Map<Id, Lot>();
  readonly lotClosedAt = new Map<Id, string>();
  readonly containers = new Map<Id, ContainerState>();
  readonly users = new Map<Id, User>();
  readonly printJobs = new Map<Id, PrintJob>();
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
  /** Events skipped because their payload is invalid (never thrown, kept for diagnosis). */
  readonly invalidEvents: { id: Id; type: string; reason: string }[] = [];
  private readonly seen = new Set<Id>();
  private position = 0;

  get eventCount(): number {
    return this.position;
  }

  static rebuild(events: Iterable<KiloEvent>): KiloState {
    const s = new KiloState();
    for (const e of events) s.apply(e);
    return s;
  }

  activeLines(deliveryId: Id): DeliveryLine[] {
    const d = this.deliveries.get(deliveryId);
    if (!d) return [];
    return d.lineHistory.filter((l) => !d.replaced.has(l.id));
  }

  /** Supplier product ids with their raw alias codes, as the matching cascade expects. */
  aliasContext(): { code: string; supplierProductId: Id; supplierId: Id }[] {
    const out: { code: string; supplierProductId: Id; supplierId: Id }[] = [];
    for (const a of this.codeAliases.values()) {
      const sp = this.supplierProducts.get(a.supplierProductId);
      if (sp) out.push({ code: a.rawCode, supplierProductId: sp.id, supplierId: sp.supplierId });
    }
    return out;
  }

  private entries(lotId: Id): LotEntry[] {
    let l = this.lotIndex.get(lotId);
    if (!l) {
      l = [];
      this.lotIndex.set(lotId, l);
    }
    return l;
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
    switch (event.type) {
      case 'supplier.created':
        this.suppliers.set(event.payload.supplier.id, event.payload.supplier);
        break;
      case 'product.created':
        this.products.set(event.payload.product.id, event.payload.product);
        break;
      case 'product.updated': {
        const p = this.products.get(event.payload.productId);
        if (p) this.products.set(p.id, { ...p, ...event.payload.changes });
        break;
      }
      case 'supplier_product.created':
        this.supplierProducts.set(event.payload.supplierProduct.id, event.payload.supplierProduct);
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
        break;
      case 'delivery.opened':
        this.deliveries.set(event.payload.delivery.id, {
          delivery: event.payload.delivery,
          lineHistory: [],
          replaced: new Set(),
          validatedAt: null,
        });
        break;
      case 'delivery.line_added': {
        const d = this.deliveries.get(event.payload.line.deliveryId);
        if (d) {
          d.lineHistory.push(event.payload.line);
          if (event.payload.line.replaces) d.replaced.add(event.payload.line.replaces);
        }
        break;
      }
      case 'delivery.validated': {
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
        if (lot.origin) this.lastOriginByProduct.set(lot.productId, lot.origin);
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
        const c = this.containers.get(fill.containerId);
        if (c) {
          if (c.currentLotId && c.currentLotId !== fill.lotId) {
            this.lotClosedAt.set(c.currentLotId, fill.filledAt);
          }
          c.currentLotId = fill.lotId;
          c.currentFill = fill;
          c.fillCount++;
        }
        this.entries(fill.lotId).push({ kind: 'fill', pos, at: fill.filledAt, fill });
        break;
      }
      case 'stock.moved': {
        const { lotId, productId, quantity, reason, refId } = event.payload;
        this.stockByLot.set(lotId, (this.stockByLot.get(lotId) ?? 0) + quantity);
        this.stockByProduct.set(productId, (this.stockByProduct.get(productId) ?? 0) + quantity);
        if (reason === 'reception') {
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
      case 'price.validated':
        this.latestSnapshotByProduct.set(event.payload.productId, event.payload.snapshotId);
        break;
      case 'sale.completed': {
        const sale = event.payload.sale;
        const day = parisDay(sale.at);
        for (const line of sale.lines) {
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
      case 'label.queued':
        this.printJobs.set(event.payload.job.id, event.payload.job);
        break;
      case 'label.printed': {
        const j = this.printJobs.get(event.payload.jobId);
        if (j) this.printJobs.set(j.id, { ...j, status: 'printed' });
        break;
      }
      case 'user.created':
        this.users.set(event.payload.user.id, event.payload.user);
        break;
      default:
        break;
    }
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
      codeAliases: sorted(this.codeAliases),
      deliveries: sorted(this.deliveries).map(([k, d]) => [
        k,
        { ...d, replaced: [...d.replaced].sort() },
      ]),
      lots: sorted(this.lots),
      lotClosedAt: sorted(this.lotClosedAt),
      containers: sorted(this.containers),
      users: sorted(this.users),
      printJobs: sorted(this.printJobs),
      stockByLot: sorted(this.stockByLot),
      stockByProduct: sorted(this.stockByProduct),
      receivedByLot: sorted(this.receivedByLot),
      latestSnapshotByProduct: sorted(this.latestSnapshotByProduct),
      lotIndex: sorted(this.lotIndex),
      salesByProductDay: sorted(this.salesByProductDay),
    };
  }
}
