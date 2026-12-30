// Catalogue import (K-PLT-151): what an import would do, as items for the report and as the
// event drafts that do it. Pure over a `KiloState`: nothing is written here.
//
// Matching: `externalRef`, then GTIN, then item code. A name alone is only ever a proposed
// conflict. Lookups go through indexes built once, so the cost is linear in catalogue and file.
import {
  aliasKey,
  bps,
  codeIdentity,
  decodeScan,
  internalLotId,
  micros,
  normalizeText,
  type DlcKind,
  type EventDraft,
  type ExternalRef,
  type Id,
  type ImportInput,
  type ImportIssue,
  type Product,
  type ProductKind,
  type ProductRow,
  type ReferenceRow,
  type SaleUnit,
  type StockRow,
  type Supplier,
  type SupplierLink,
  type SupplierProduct,
  type SupplierRow,
  isCalendarDate,
} from '@kilo/core';
import { KiloError } from './errors.js';
import { codeClaims } from './codes.js';
import { labelDraftsForPrice } from './label-queue.js';
import { floorMinimum, referenceCost } from './pricing.js';
import { externalKey, openingKey, type ExternalEntity, type KiloState } from './state.js';

export type ImportEntity = 'supplier' | 'product' | 'reference' | 'stock';
export type ImportAction = 'create' | 'update' | 'unchanged' | 'conflict' | 'rejected';

export type ImportReason =
  | 'new'
  | 'changed'
  | 'linked'
  | 'identical'
  | 'name_match'
  | 'duplicate_in_file'
  | 'ambiguous_match'
  | 'external_ref_mismatch'
  | 'code_taken'
  | 'item_code_taken'
  | 'product_has_stock'
  | 'already_opened'
  | 'to_complete'
  | 'invalid_row'
  | 'missing_identifier'
  | 'missing_name'
  | 'missing_kind'
  | 'missing_supplier'
  | 'product_not_found'
  | 'dependency'
  | 'negative_stock'
  | 'zero_stock'
  | 'unit_mismatch'
  | 'skipped'
  /** Notes only: a value of the row that is not applied. */
  | 'unit_locked'
  | 'below_floor'
  | 'not_updatable';

export interface ImportItem {
  /** Stable for a given input: the key of `resolutions`. */
  key: string;
  entity: ImportEntity;
  action: ImportAction;
  reason: ImportReason;
  /** Null for an entity no row describes (a supplier only named by a product row). */
  file: string | null;
  line: number | null;
  label: string;
  /** Existing entity updated or unchanged. */
  targetId?: Id;
  /** Existing entities a conflict may be linked to. */
  candidates?: Id[];
  /** Fields an update writes. */
  changes?: string[];
  /** Values of the row that are not applied. */
  notes: ImportReason[];
  issues: ImportIssue[];
}

export type ImportResolution =
  { action: 'link'; targetId: Id } | { action: 'create' } | { action: 'skip' };

export interface ImportOptions {
  /** The user's choice per conflicting item key. `link` applies to suppliers and products. */
  resolutions?: Record<string, ImportResolution>;
  /** Used for new products only, when the file does not say. */
  defaults?: {
    category?: string;
    kind?: ProductKind;
    saleUnit?: SaleUnit;
    vatBps?: number;
  };
  /** Queue shelf labels for the recorded prices. Default false. */
  queueLabels?: boolean;
  /** Name of the supplier holding codes and stock whose supplier is unknown. */
  unknownSupplierName?: string;
}

export type ImportCounts = Record<ImportEntity, Record<ImportAction, number>>;

export interface ImportPlan {
  /** Catalogue revision the plan was computed on. */
  revision: number;
  input: ImportInput;
  options: ImportOptions;
  items: ImportItem[];
  counts: ImportCounts;
}

/** Drafts written together: an interruption never leaves one of these half done. */
export interface ImportOp {
  drafts: EventDraft[];
}

export interface PlanContext {
  actor: string;
  at: string;
  makeId: () => Id;
}

export const UNKNOWN_SUPPLIER_REF: ExternalRef = { source: 'kilo', id: 'unknown-supplier' };
const DEFAULT_UNKNOWN_SUPPLIER = 'Fournisseur non renseigné';
const DEFAULT_CATEGORY = 'À classer';
const DEFAULT_VAT_BPS = 550;
const DEFAULT_TEMPLATE_ID = 'shelf-default';

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** The catalogue of the state plus what the plan adds to it, indexed. */
export class CatalogueView {
  private readonly newSuppliers = new Map<Id, Supplier>();
  private readonly newProducts = new Map<Id, Product>();
  private readonly newReferences = new Map<Id, SupplierProduct>();
  private readonly newRefs = new Map<string, Id>();
  readonly suppliersByName = new Map<string, Id[]>();
  readonly productsByName = new Map<string, Id[]>();
  readonly referencesByProduct = new Map<Id, SupplierProduct[]>();
  private readonly productsByCode = new Map<string, Set<Id>>();
  private readonly referenceByCode = new Map<string, { productId: Id; supplierProductId: Id }>();
  private readonly itemCodes = new Map<string, Id>();

  constructor(readonly state: KiloState) {
    for (const s of state.suppliers.values())
      push(this.suppliersByName, normalizeText(s.name), s.id);
    for (const p of state.products.values()) push(this.productsByName, normalizeText(p.name), p.id);
    for (const sp of state.supplierProducts.values())
      push(this.referencesByProduct, sp.productId, sp);
    // Earliest claim first: the first one seen owns the code at its supplier.
    for (const c of codeClaims(state))
      this.claimCode(c.supplierId, c.identity, c.productId, c.supplierProductId);
  }

  supplier(id: Id): Supplier | undefined {
    return this.newSuppliers.get(id) ?? this.state.suppliers.get(id);
  }
  product(id: Id): Product | undefined {
    return this.newProducts.get(id) ?? this.state.products.get(id);
  }
  reference(id: Id): SupplierProduct | undefined {
    return this.newReferences.get(id) ?? this.state.supplierProducts.get(id);
  }
  external(entity: ExternalEntity, source: string, id: string): Id | undefined {
    const key = externalKey(entity, source, id);
    return this.newRefs.get(key) ?? this.state.externalRefs.get(key)?.entityId;
  }
  link(entity: ExternalEntity, ref: ExternalRef, id: Id): void {
    this.newRefs.set(externalKey(entity, ref.source, ref.id), id);
  }
  codeHolders(gtin: string): Id[] {
    return [...(this.productsByCode.get(codeIdentity(gtin)) ?? [])];
  }
  codeAt(supplierId: Id, identity: string) {
    return this.referenceByCode.get(`${supplierId}\u0000${identity}`);
  }
  claimCode(supplierId: Id, identity: string, productId: Id, supplierProductId: Id): void {
    let holders = this.productsByCode.get(identity);
    if (!holders) this.productsByCode.set(identity, (holders = new Set()));
    holders.add(productId);
    const key = `${supplierId}\u0000${identity}`;
    if (!this.referenceByCode.has(key))
      this.referenceByCode.set(key, { productId, supplierProductId });
  }
  itemCodeOwner(code: string): Id | undefined {
    return this.itemCodes.get(code) ?? this.state.productByItemCode.get(code);
  }
  claimItem(code: string, id: Id): void {
    this.itemCodes.set(code, id);
  }

  addSupplier(s: Supplier): void {
    this.newSuppliers.set(s.id, s);
    push(this.suppliersByName, normalizeText(s.name), s.id);
    if (s.externalRef) this.link('supplier', s.externalRef, s.id);
  }
  addProduct(p: Product): void {
    this.newProducts.set(p.id, p);
    push(this.productsByName, normalizeText(p.name), p.id);
    if (p.externalRef) this.link('product', p.externalRef, p.id);
    if (p.itemCode !== undefined) this.claimItem(p.itemCode, p.id);
  }
  addReference(sp: SupplierProduct): void {
    this.newReferences.set(sp.id, sp);
    push(this.referencesByProduct, sp.productId, sp);
    if (sp.externalRef) this.link('supplier_product', sp.externalRef, sp.id);
    if (sp.gtin) this.claimCode(sp.supplierId, codeIdentity(sp.gtin), sp.productId, sp.id);
  }

  /** The supplier that holds what has no known supplier, created on first need. */
  unknownSupplier(name: string | undefined, ctx: PlanContext, drafts: EventDraft[]): Supplier {
    const { source, id } = UNKNOWN_SUPPLIER_REF;
    const found = this.external('supplier', source, id);
    if (found) return this.supplier(found)!;
    const supplier: Supplier = {
      id: ctx.makeId(),
      name: name?.trim() || DEFAULT_UNKNOWN_SUPPLIER,
      siret: null,
      leadTimeDays: null,
      externalRef: UNKNOWN_SUPPLIER_REF,
    };
    this.addSupplier(supplier);
    drafts.push({ type: 'supplier.created', actor: ctx.actor, payload: { supplier } });
    return supplier;
  }
}

export interface OpeningLot {
  /** Grams or milli-units, > 0. */
  quantity: number;
  lotNumber?: string | null | undefined;
  /** YYYY-MM-DD. */
  expiry?: string | null | undefined;
  expiryKind?: DlcKind | null | undefined;
}

/** Invariant 9: a packaged product needs its lot and DLC or DDM to be in stock. */
export function openingLotComplete(product: Product, lot: OpeningLot): boolean {
  if (product.kind !== 'packaged') return true;
  const kind = lot.expiryKind ?? product.dlcKind;
  return !!lot.lotNumber?.trim() && !!lot.expiry && kind !== 'none';
}

/**
 * Drafts of the opening stock of one product: `lot.created` + `stock.moved` per complete lot, a
 * pending entry otherwise. No label, no price proposal, nothing fiscal.
 */
export function openingDrafts(
  view: CatalogueView,
  product: Product,
  source: string,
  lots: OpeningLot[],
  ctx: PlanContext,
  unknownSupplierName?: string,
  pendingId?: Id,
): EventDraft[] {
  const drafts: EventDraft[] = [];
  const { actor, at, makeId } = ctx;
  for (const lot of lots) {
    if (!openingLotComplete(product, lot)) {
      drafts.push({
        type: 'stock.opening_pending',
        actor,
        payload: {
          pendingId: makeId(),
          productId: product.id,
          source,
          quantity: lot.quantity as never,
          lotNumber: lot.lotNumber?.trim() || null,
          expiry: lot.expiry ?? null,
          expiryKind: lot.expiryKind ?? null,
        },
      });
      continue;
    }
    let sp = view.referencesByProduct.get(product.id)?.[0];
    if (!sp) {
      const supplier = view.unknownSupplier(unknownSupplierName, ctx, drafts);
      sp = {
        id: makeId(),
        supplierId: supplier.id,
        productId: product.id,
        supplierCode: null,
        gtin: null,
        packSizeGrams: null,
        packSizeUnits: null,
        purchasePriceHtMicros: micros(0),
      };
      view.addReference(sp);
      drafts.push({
        type: 'supplier_product.created',
        actor,
        payload: { supplierProduct: sp },
      });
    }
    const lotId = makeId();
    const given = lot.lotNumber?.trim() ?? '';
    drafts.push({
      type: 'lot.created',
      actor,
      payload: {
        lot: {
          id: lotId,
          productId: product.id,
          supplierProductId: sp.id,
          lotNumber:
            given ||
            internalLotId({
              date: at,
              supplierCode: view.supplier(sp.supplierId)?.name ?? 'NA',
              productCode: product.name,
            }),
          internal: given === '',
          expiry: lot.expiry ?? null,
          expiryKind: lot.expiryKind ?? product.dlcKind,
          origin: product.defaultOrigin,
          receivedAt: at,
          deliveryId: null,
        },
      },
    });
    drafts.push({
      type: 'stock.moved',
      actor,
      payload: {
        lotId,
        productId: product.id,
        quantity: lot.quantity as never,
        reason: 'opening',
        refId: `opening:${source}`,
        ...(pendingId ? { pendingId } : {}),
      },
    });
  }
  return drafts;
}

type ItemInit = Pick<ImportItem, 'key' | 'entity' | 'file' | 'line' | 'label' | 'issues'>;
/** Outcome of a supplier or product identity within the file. */
type Resolved = { id: Id } | { blocked: true };

class Planner {
  readonly items: ImportItem[] = [];
  readonly ops: ImportOp[] = [];
  private readonly view: CatalogueView;
  private readonly source: string;
  private readonly supplierKeys = new Map<string, Resolved>();
  private readonly productKeys = new Map<string, Resolved>();
  /** Products already taken by a row of this input. */
  private readonly takenProducts = new Set<Id>();
  private readonly seenInFile = new Map<string, number>();
  private readonly productExt = new Map<Id, Set<string>>();
  private readonly productsWithJobs = new Set<Id>();

  constructor(
    state: KiloState,
    private readonly input: ImportInput,
    private readonly options: ImportOptions,
    private readonly ctx: PlanContext,
  ) {
    this.view = new CatalogueView(state);
    this.source = input.source;
    const prefix = externalKey('product', this.source, '');
    for (const [key, ref] of state.externalRefs) {
      if (!key.startsWith(prefix)) continue;
      this.noteProductExt(ref.entityId, key.slice(prefix.length));
    }
    for (const job of state.printJobs.values()) this.productsWithJobs.add(job.productId);
  }

  run(): void {
    for (const row of this.input.suppliers ?? []) this.supplierRow(row);
    for (const row of this.input.products ?? []) this.productRow(row);
    for (const row of this.input.references ?? []) this.referenceRow(row);
    this.stockRows(this.input.stock ?? []);
  }

  private noteProductExt(productId: Id, ext: string): void {
    let set = this.productExt.get(productId);
    if (!set) this.productExt.set(productId, (set = new Set()));
    set.add(ext);
  }

  private add(
    init: ItemInit,
    action: ImportAction,
    reason: ImportReason,
    extra: Partial<ImportItem> = {},
  ): ImportItem {
    const item: ImportItem = { ...init, action, reason, notes: [], ...extra };
    this.items.push(item);
    return item;
  }

  private emit(drafts: EventDraft[]): void {
    if (drafts.length > 0) this.ops.push({ drafts });
  }

  private rowInit(
    entity: ImportEntity,
    row: { file: string; line: number; issues: ImportIssue[] },
    label: string,
  ): ItemInit {
    return {
      key: `${entity}:${row.file}:${row.line}`,
      entity,
      file: row.file,
      line: row.line,
      label,
      issues: row.issues,
    };
  }

  /** Rejects a row with errors or skipped by the user. */
  private refused(init: ItemInit): boolean {
    if (init.issues.some((i) => i.severity === 'error')) this.add(init, 'rejected', 'invalid_row');
    else if (this.options.resolutions?.[init.key]?.action === 'skip')
      this.add(init, 'rejected', 'skipped');
    else return false;
    return true;
  }

  // ---- suppliers ----

  private supplierRow(row: SupplierRow): void {
    const init = this.rowInit('supplier', row, row.name ?? row.externalId ?? '');
    const keys = [
      ...(row.externalId ? [`ext:${row.externalId}`] : []),
      ...(row.name ? [`name:${normalizeText(row.name)}`] : []),
    ];
    const primary = keys[0];
    if (primary && this.supplierKeys.has(primary)) {
      this.add(init, 'conflict', 'duplicate_in_file');
      return;
    }
    const outcome = this.refused(init) ? { blocked: true as const } : this.supplier(row, init);
    for (const k of keys) if (!this.supplierKeys.has(k)) this.supplierKeys.set(k, outcome);
  }

  private supplier(
    row: Pick<SupplierRow, 'externalId' | 'name' | 'siret' | 'leadTimeDays'>,
    init: ItemInit,
  ): Resolved {
    const name = row.name;
    const ext = row.externalId ?? (name ? `name:${normalizeText(name)}` : null);
    if (ext === null) {
      this.add(init, 'rejected', 'missing_identifier');
      return { blocked: true };
    }
    const found = this.view.external('supplier', this.source, ext);
    if (found) {
      const cur = this.view.supplier(found);
      const item = this.add(init, 'unchanged', 'identical', { targetId: found });
      if (
        cur &&
        ((name !== undefined && name !== cur.name) ||
          (row.siret !== undefined && row.siret !== cur.siret) ||
          (row.leadTimeDays !== undefined && row.leadTimeDays !== cur.leadTimeDays))
      )
        item.notes.push('not_updatable');
      return { id: found };
    }
    const resolution = this.options.resolutions?.[init.key];
    const externalRef = { source: this.source, id: ext };
    if (resolution?.action === 'link' && this.view.supplier(resolution.targetId)) {
      const id = resolution.targetId;
      this.view.link('supplier', externalRef, id);
      this.emit([
        {
          type: 'external_ref.linked',
          actor: this.ctx.actor,
          payload: { entity: 'supplier', entityId: id, externalRef },
        },
      ]);
      this.add(init, 'update', 'linked', { targetId: id, changes: ['externalRef'] });
      return { id };
    }
    if (name === undefined) {
      this.add(init, 'rejected', 'missing_name');
      return { blocked: true };
    }
    const same = this.view.suppliersByName.get(normalizeText(name));
    if (same && resolution?.action !== 'create') {
      this.add(init, 'conflict', 'name_match', { candidates: same });
      return { blocked: true };
    }
    const supplier: Supplier = {
      id: this.ctx.makeId(),
      name,
      siret: row.siret ?? null,
      leadTimeDays: row.leadTimeDays ?? null,
      externalRef,
    };
    this.view.addSupplier(supplier);
    this.emit([{ type: 'supplier.created', actor: this.ctx.actor, payload: { supplier } }]);
    this.add(init, 'create', 'new');
    return { id: supplier.id };
  }

  /** The supplier named by a product or reference row; null when the row names none. */
  private supplierOf(link: SupplierLink): Resolved | null {
    const { supplierExternalId: ext, supplierName: name } = link;
    if (ext === undefined && name === undefined) return null;
    const keys = [
      ...(ext !== undefined ? [`ext:${ext}`] : []),
      ...(name !== undefined ? [`name:${normalizeText(name)}`] : []),
    ];
    for (const k of keys) {
      const hit = this.supplierKeys.get(k);
      if (hit) return hit;
    }
    const outcome = this.supplier(
      {
        ...(ext !== undefined ? { externalId: ext } : {}),
        ...(name !== undefined ? { name } : {}),
      },
      {
        key: `supplier:${keys[0]}`,
        entity: 'supplier',
        file: null,
        line: null,
        label: name ?? ext ?? '',
        issues: [],
      },
    );
    for (const k of keys) this.supplierKeys.set(k, outcome);
    return outcome;
  }

  // ---- products ----

  private productRow(row: ProductRow): void {
    const init = this.rowInit('product', row, row.name ?? row.externalId ?? row.gtin ?? '');
    const nameKey = row.name ? normalizeText(row.name) : null;
    // Identities of the row, strongest first. The name is one only when there is no other.
    let ids: string[] = row.externalId
      ? [row.externalId]
      : [
          ...(row.gtin ? [`gtin:${codeIdentity(row.gtin)}`] : []),
          ...(row.itemCode ? [`item:${row.itemCode}`] : []),
        ];
    if (ids.length === 0 && nameKey) ids = [`name:${nameKey}`];
    const nth = ids.length > 0 ? (this.seenInFile.get(ids[0]!) ?? 0) + 1 : 1;
    if (ids.length > 0) this.seenInFile.set(ids[0]!, nth);
    // A repeated identity gets its own id, so that a « create » choice stays idempotent.
    if (nth > 1) ids = [`${ids[0]}#${nth}`];
    const ext = ids[0];
    const block = () => {
      if (ext !== undefined && nth === 1) this.productKeys.set(ext, { blocked: true });
    };
    if (this.refused(init)) return block();
    if (ext === undefined) {
      this.add(init, 'rejected', 'missing_identifier');
      return;
    }

    const resolution = this.options.resolutions?.[init.key];
    let target: Id | undefined;
    for (const id of ids) target ??= this.view.external('product', this.source, id);
    const byExternalRef = target !== undefined;
    let conflict: { reason: ImportReason; candidates: Id[] } | null = null;
    // Ids of this source already held by a product that came from the file, not derived by us.
    const owned = (id: Id) =>
      [...(this.productExt.get(id) ?? [])].some((e) => !/^(gtin|item|name):/.test(e));
    if (target === undefined) {
      const holders = row.gtin ? this.view.codeHolders(row.gtin) : [];
      const itemOwner = row.itemCode ? this.view.itemCodeOwner(row.itemCode) : undefined;
      const sameName = nameKey ? this.view.productsByName.get(nameKey) : undefined;
      if (nth > 1) conflict = { reason: 'duplicate_in_file', candidates: [...holders] };
      else if (holders.length > 1) conflict = { reason: 'ambiguous_match', candidates: holders };
      else {
        target = holders[0] ?? itemOwner;
        if (target !== undefined) {
          if (this.takenProducts.has(target))
            conflict = { reason: 'duplicate_in_file', candidates: [target] };
          else if (row.externalId !== undefined && owned(target))
            conflict = { reason: 'external_ref_mismatch', candidates: [target] };
        } else if (sameName) conflict = { reason: 'name_match', candidates: [...sameName] };
      }
    }
    if (resolution?.action === 'link' && !byExternalRef && this.view.product(resolution.targetId)) {
      target = resolution.targetId;
      conflict = null;
    } else if (resolution?.action === 'create' && conflict) {
      target = undefined;
      conflict = null;
    }
    if (conflict) {
      this.add(init, 'conflict', conflict.reason, { candidates: conflict.candidates });
      return block();
    }
    if (target !== undefined) this.updateProduct(row, init, ext, target, byExternalRef);
    else this.createProduct(row, init, ext);
  }

  private createProduct(row: ProductRow, init: ItemInit, ext: string): void {
    const d = this.options.defaults ?? {};
    const given = row.kind ?? d.kind;
    const unit: SaleUnit | undefined =
      row.saleUnit ?? d.saleUnit ?? (given ? (given === 'packaged' ? 'piece' : 'kg') : undefined);
    const kind: ProductKind | undefined =
      given ?? (unit ? (unit === 'kg' ? 'bulk' : 'packaged') : undefined);
    if (row.name === undefined || !kind || !unit) {
      this.add(init, 'rejected', row.name === undefined ? 'missing_name' : 'missing_kind');
      this.productKeys.set(ext, { blocked: true });
      return;
    }
    const notes: ImportReason[] = [];
    let itemCode = row.itemCode;
    if (itemCode !== undefined && this.view.itemCodeOwner(itemCode) !== undefined) {
      notes.push('item_code_taken');
      itemCode = undefined;
    }
    const product: Product = {
      id: this.ctx.makeId(),
      name: row.name,
      category: row.category ?? d.category ?? DEFAULT_CATEGORY,
      kind,
      saleUnit: unit,
      vatBps: row.vatBps ?? bps(d.vatBps ?? DEFAULT_VAT_BPS),
      allergens: row.allergens ?? [],
      defaultOrigin: row.origin ?? null,
      dlcKind: row.dlcKind ?? (kind === 'packaged' ? 'DLC' : 'none'),
      externalRef: { source: this.source, id: ext },
      ...(row.allergens === undefined ? { allergensUnknown: true } : {}),
      ...(itemCode !== undefined ? { itemCode } : {}),
    };
    this.view.addProduct(product);
    this.noteProductExt(product.id, ext);
    this.takenProducts.add(product.id);
    this.productKeys.set(ext, { id: product.id });
    const drafts: EventDraft[] = [
      { type: 'product.created', actor: this.ctx.actor, payload: { product } },
    ];
    const item = this.add(init, 'create', 'new');
    item.notes.push(...notes);
    if (row.sellingPriceTtcMicros !== undefined)
      this.price(product, true, row.sellingPriceTtcMicros, item, drafts);
    this.rowReference(row, product.id, ext, drafts);
    this.emit(drafts);
  }

  private updateProduct(
    row: ProductRow,
    init: ItemInit,
    ext: string,
    id: Id,
    byExternalRef: boolean,
  ): void {
    const cur = this.view.product(id)!;
    const notes: ImportReason[] = [];
    const changes: Record<string, unknown> = {};
    const set = <K extends keyof Product>(k: K, v: Product[K] | undefined) => {
      if (v !== undefined && v !== cur[k]) changes[k] = v;
    };
    set('name', row.name);
    set('category', row.category);
    set('vatBps', row.vatBps);
    set('defaultOrigin', row.origin);
    set('dlcKind', row.dlcKind);
    // Stored quantities are in the sale unit: it cannot change once there is stock or a sale.
    const used =
      (row.saleUnit !== undefined && row.saleUnit !== cur.saleUnit) ||
      (row.kind !== undefined && row.kind !== cur.kind)
        ? (this.view.state.lotsByProduct.get(id)?.length ?? 0) > 0 || this.sold(id)
        : false;
    if (used && row.saleUnit !== undefined && row.saleUnit !== cur.saleUnit)
      notes.push('unit_locked');
    else {
      set('saleUnit', row.saleUnit);
      set('kind', row.kind);
    }
    if (
      row.allergens !== undefined &&
      (cur.allergensUnknown || JSON.stringify(row.allergens) !== JSON.stringify(cur.allergens))
    ) {
      changes.allergens = row.allergens;
      if (cur.allergensUnknown) changes.allergensUnknown = false;
    }
    if (row.itemCode !== undefined && row.itemCode !== cur.itemCode) {
      const owner = this.view.itemCodeOwner(row.itemCode);
      if (owner !== undefined && owner !== id) notes.push('item_code_taken');
      else {
        changes.itemCode = row.itemCode;
        this.view.claimItem(row.itemCode, id);
      }
    }
    this.takenProducts.add(id);
    this.productKeys.set(ext, { id });
    const drafts: EventDraft[] = [];
    const written = Object.keys(changes);
    if (written.length > 0)
      drafts.push({
        type: 'product.updated',
        actor: this.ctx.actor,
        payload: { productId: id, changes: changes as never },
      });
    // A row without its own id adds nothing to a product this source already identifies.
    const linked = !byExternalRef && (row.externalId !== undefined || !this.productExt.has(id));
    if (linked) {
      const externalRef = { source: this.source, id: ext };
      this.view.link('product', externalRef, id);
      this.noteProductExt(id, ext);
      drafts.push({
        type: 'external_ref.linked',
        actor: this.ctx.actor,
        payload: { entity: 'product', entityId: id, externalRef },
      });
    }
    const item = this.add(init, 'unchanged', 'identical', { targetId: id });
    item.notes.push(...notes);
    if (row.sellingPriceTtcMicros !== undefined)
      this.price(cur, false, row.sellingPriceTtcMicros, item, drafts, written);
    if (linked) written.push('externalRef');
    if (written.length > 0) {
      item.action = 'update';
      item.reason = linked && written.length === 1 ? 'linked' : 'changed';
      item.changes = written;
    }
    this.rowReference(row, id, ext, drafts);
    this.emit(drafts);
  }

  private soldProducts: Set<Id> | undefined;
  private sold(id: Id): boolean {
    this.soldProducts ??= new Set(
      [...this.view.state.salesByProductDay.keys()].map((k) => k.slice(0, k.lastIndexOf('|'))),
    );
    return this.soldProducts.has(id);
  }

  /** The current selling price of the former system, recorded as a manual price. */
  private price(
    product: Product,
    isNew: boolean,
    priceTtc: number,
    item: ImportItem,
    drafts: EventDraft[],
    written?: string[],
  ): void {
    const { state } = this.view;
    const { actor, at, makeId } = this.ctx;
    const id = product.id;
    let cost = 0;
    if (!isNew) {
      const latest = state.latestSnapshotByProduct.get(id);
      if (latest && state.snapshots.get(latest)?.priceTtcMicros === priceTtc) return;
      cost = referenceCost(state, id) ?? 0;
      const min = floorMinimum(state, id, cost);
      if (min !== null && priceTtc < min) {
        item.notes.push('below_floor');
        return;
      }
    }
    written?.push('sellingPriceTtc');
    const proposalId = makeId();
    const snapshotId = makeId();
    drafts.push(
      {
        type: 'price.proposed',
        actor,
        payload: {
          proposalId,
          productId: id,
          costMicros: micros(cost),
          priceTtcMicros: micros(priceTtc),
          unitPriceMicros: micros(priceTtc),
          origin: 'manual',
        },
      },
      {
        type: 'price.validated',
        actor,
        payload: { proposalId, snapshotId, productId: id, validFrom: at },
      },
    );
    if (this.productsWithJobs.has(id)) {
      // Waiting labels must follow the new price, asked or not.
      const labels = labelDraftsForPrice(state, id, snapshotId, actor, makeId);
      drafts.push(...labels.filter((d) => this.options.queueLabels || d.type === 'label.bound'));
    } else if (this.options.queueLabels) {
      drafts.push({
        type: 'label.queued',
        actor,
        payload: {
          job: {
            id: makeId(),
            templateId: DEFAULT_TEMPLATE_ID,
            productId: id,
            priceSnapshotId: snapshotId,
            lotId: null,
            status: 'queued',
            kind: 'shelf',
            copies: 1,
          },
        },
      });
    }
  }

  // ---- supplier references ----

  /** The reference a product row describes: named supplier, or a barcode with no supplier. */
  private rowReference(row: ProductRow, productId: Id, ext: string, drafts: EventDraft[]): void {
    const named = row.supplierExternalId !== undefined || row.supplierName !== undefined;
    if (!named) {
      if (row.gtin === undefined || this.view.codeHolders(row.gtin).includes(productId)) return;
    }
    const init: ItemInit = {
      ...this.rowInit('reference', row, row.name ?? ext),
      issues: [],
    };
    this.reference(row, init, productId, ext, drafts);
  }

  private referenceRow(row: ReferenceRow): void {
    const init = this.rowInit(
      'reference',
      row,
      row.supplierCode ?? row.gtin ?? row.productExternalId ?? '',
    );
    if (this.refused(init)) return;
    let productId: Id | undefined;
    if (row.productExternalId !== undefined) {
      const inFile = this.productKeys.get(row.productExternalId);
      if (inFile && 'blocked' in inFile) {
        this.add(init, 'conflict', 'dependency');
        return;
      }
      productId = this.view.external('product', this.source, row.productExternalId);
    }
    if (productId === undefined && row.gtin !== undefined) {
      const holders = this.view.codeHolders(row.gtin);
      if (holders.length === 1) productId = holders[0];
    }
    if (productId === undefined && row.itemCode !== undefined)
      productId = this.view.itemCodeOwner(row.itemCode);
    if (productId === undefined) {
      this.add(init, 'rejected', 'product_not_found');
      return;
    }
    const drafts: EventDraft[] = [];
    this.reference(row, init, productId, row.productExternalId ?? productId, drafts);
    this.emit(drafts);
  }

  private reference(
    row: ProductRow | ReferenceRow,
    init: ItemInit,
    productId: Id,
    productExt: string,
    drafts: EventDraft[],
  ): void {
    const { actor, makeId } = this.ctx;
    const named = this.supplierOf(row);
    if (named && 'blocked' in named) {
      this.add(init, 'conflict', 'dependency');
      return;
    }
    if (!named && row.gtin === undefined) {
      this.add(init, 'rejected', 'missing_supplier');
      return;
    }
    const supplierId = named
      ? named.id
      : this.view.unknownSupplier(this.options.unknownSupplierName, this.ctx, drafts).id;
    let gtin = row.gtin;
    let identity = gtin !== undefined ? codeIdentity(gtin) : undefined;
    const notes: ImportReason[] = [];
    const rowExt = 'productExternalId' in row ? row.externalId : undefined;
    const ext =
      rowExt ??
      [
        row.supplierExternalId ?? row.supplierName ?? '',
        productExt,
        row.packSizeGrams ?? '',
        row.packSizeUnits ?? '',
        row.supplierCode ?? '',
      ].join('|');

    const linkedId = this.view.external('supplier_product', this.source, ext);
    let found = linkedId ? this.view.reference(linkedId) : undefined;
    if (found && (found.productId !== productId || found.supplierId !== supplierId))
      found = undefined;
    const holder = identity !== undefined ? this.view.codeAt(supplierId, identity) : undefined;
    if (holder && holder.productId !== productId) {
      if (this.options.resolutions?.[init.key]?.action !== 'create') {
        this.add(init, 'conflict', 'code_taken', { candidates: [holder.productId] });
        return;
      }
      notes.push('code_taken');
      gtin = undefined;
      identity = undefined;
    } else if (holder) found ??= this.view.reference(holder.supplierProductId);
    found ??= this.view.referencesByProduct
      .get(productId)
      ?.find(
        (sp) =>
          sp.supplierId === supplierId &&
          (row.supplierCode === undefined || sp.supplierCode === row.supplierCode) &&
          (row.packSizeGrams === undefined || sp.packSizeGrams === row.packSizeGrams) &&
          (row.packSizeUnits === undefined || sp.packSizeUnits === row.packSizeUnits) &&
          (identity === undefined || !sp.gtin || codeIdentity(sp.gtin) === identity),
      );

    const externalRef = { source: this.source, id: ext };
    if (!found) {
      const sp: SupplierProduct = {
        id: makeId(),
        supplierId,
        productId,
        supplierCode: row.supplierCode ?? null,
        gtin: gtin ?? null,
        packSizeGrams: (row.packSizeGrams ?? null) as SupplierProduct['packSizeGrams'],
        packSizeUnits: (row.packSizeUnits ?? null) as SupplierProduct['packSizeUnits'],
        purchasePriceHtMicros: row.purchasePriceHtMicros ?? micros(0),
        externalRef,
      };
      this.view.addReference(sp);
      drafts.push({
        type: 'supplier_product.created',
        actor,
        payload: { supplierProduct: sp },
      });
      this.add(init, 'create', 'new').notes.push(...notes);
      return;
    }

    const changes: string[] = [];
    if (
      row.purchasePriceHtMicros !== undefined &&
      row.purchasePriceHtMicros !== found.purchasePriceHtMicros
    ) {
      changes.push('purchasePriceHt');
      drafts.push({
        type: 'supplier_product.price_updated',
        actor,
        payload: {
          supplierProductId: found.id,
          purchasePriceHtMicros: row.purchasePriceHtMicros,
          previousMicros: found.purchasePriceHtMicros,
          deliveryId: null,
        },
      });
    }
    if (gtin !== undefined && identity !== undefined && !this.view.codeAt(supplierId, identity)) {
      const key = aliasKey(decodeScan(gtin));
      if (key) {
        changes.push('gtin');
        this.view.claimCode(supplierId, key.key, productId, found.id);
        drafts.push({
          type: 'code_alias.created',
          actor,
          payload: {
            alias: {
              id: makeId(),
              rawCode: key.key,
              codeType: key.codeType,
              supplierProductId: found.id,
            },
          },
        });
      }
    }
    // Only an id the file carries is worth remembering: a derived one is matched again anyway.
    if (rowExt !== undefined && linkedId === undefined) {
      changes.push('externalRef');
      this.view.link('supplier_product', externalRef, found.id);
      drafts.push({
        type: 'external_ref.linked',
        actor,
        payload: { entity: 'supplier_product', entityId: found.id, externalRef },
      });
    }
    if (
      (row.supplierCode !== undefined && row.supplierCode !== found.supplierCode) ||
      (row.packSizeGrams !== undefined && row.packSizeGrams !== found.packSizeGrams) ||
      (row.packSizeUnits !== undefined && row.packSizeUnits !== found.packSizeUnits)
    )
      notes.push('not_updatable');
    const item = this.add(
      init,
      changes.length > 0 ? 'update' : 'unchanged',
      changes.length > 0 ? 'changed' : 'identical',
      { targetId: found.id, ...(changes.length > 0 ? { changes } : {}) },
    );
    item.notes.push(...notes);
  }

  // ---- opening stock ----

  private stockProduct(row: StockRow): Resolved | null {
    const ids = row.externalId
      ? [row.externalId]
      : [
          ...(row.gtin ? [`gtin:${codeIdentity(row.gtin)}`] : []),
          ...(row.itemCode ? [`item:${row.itemCode}`] : []),
          // Matches what this import named from the same cell, never a product by its name.
          ...(!row.gtin && !row.itemCode && row.name ? [`name:${normalizeText(row.name)}`] : []),
        ];
    for (const id of ids) {
      const inFile = this.productKeys.get(id);
      if (inFile) return inFile;
      const found = this.view.external('product', this.source, id);
      if (found) return { id: found };
    }
    const holders = row.gtin ? this.view.codeHolders(row.gtin) : [];
    if (holders.length === 1) return { id: holders[0]! };
    const owner = row.itemCode ? this.view.itemCodeOwner(row.itemCode) : undefined;
    return owner ? { id: owner } : null;
  }

  /**
   * A row identical to an earlier one of its product (quantity, lot, date) is a repeat of the
   * file: a conflict, recorded only when the user resolves it with `create`. The unit is already
   * the product's. A date that was not read is compared as written.
   */
  private withoutRepeats<T extends { row: StockRow; init: ItemInit }>(
    productId: Id,
    group: T[],
  ): T[] {
    const seen = new Set<string>();
    return group.filter(({ row, init }) => {
      const identity = JSON.stringify([
        row.quantity,
        row.lotNumber ?? null,
        row.expiry ?? null,
        row.expiryText ?? null,
      ]);
      const repeat = seen.has(identity);
      seen.add(identity);
      if (!repeat || this.options.resolutions?.[init.key]?.action === 'create') return true;
      this.add(init, 'conflict', 'duplicate_in_file', { targetId: productId });
      return false;
    });
  }

  private stockRows(rows: StockRow[]): void {
    const { state } = this.view;
    const pending = new Set<string>();
    for (const p of state.openingPending.values()) pending.add(openingKey(p.productId, p.source));
    const byProduct = new Map<Id, { row: StockRow; init: ItemInit }[]>();
    for (const row of rows) {
      const init = this.rowInit('stock', row, row.name ?? row.externalId ?? row.gtin ?? '');
      if (this.refused(init)) continue;
      const hit = this.stockProduct(row);
      if (!hit || 'blocked' in hit) {
        this.add(init, hit ? 'conflict' : 'rejected', hit ? 'dependency' : 'product_not_found');
        continue;
      }
      const product = this.view.product(hit.id)!;
      init.label = product.name;
      const q = row.quantity ?? 0;
      if (row.saleUnit !== undefined && row.saleUnit !== product.saleUnit)
        this.add(init, 'rejected', 'unit_mismatch', { targetId: product.id });
      else if (q <= 0)
        this.add(init, 'rejected', q < 0 ? 'negative_stock' : 'zero_stock', {
          targetId: product.id,
        });
      else push(byProduct, product.id, { row, init });
    }
    for (const [productId, group] of byProduct) {
      const key = openingKey(productId, this.source);
      if (state.openingStock.has(key) || pending.has(key)) {
        for (const g of group)
          this.add(g.init, 'unchanged', 'already_opened', { targetId: productId });
        continue;
      }
      const has = (state.lotsByProduct.get(productId)?.length ?? 0) > 0;
      if (has && this.options.resolutions?.[group[0]!.init.key]?.action !== 'create') {
        for (const g of group)
          this.add(g.init, 'conflict', 'product_has_stock', { targetId: productId });
        continue;
      }
      const product = this.view.product(productId)!;
      const kept = this.withoutRepeats(productId, group);
      const lots: OpeningLot[] = kept.map(({ row }) => ({
        quantity: row.quantity!,
        lotNumber: row.lotNumber,
        expiry: row.expiry,
        expiryKind: row.expiryKind,
      }));
      this.emit(
        openingDrafts(
          this.view,
          product,
          this.source,
          lots,
          this.ctx,
          this.options.unknownSupplierName,
        ),
      );
      kept.forEach((g, i) =>
        this.add(g.init, 'create', openingLotComplete(product, lots[i]!) ? 'new' : 'to_complete', {
          targetId: productId,
        }),
      );
    }
  }
}

export function countItems(items: ImportItem[]): ImportCounts {
  const zero = () => ({ create: 0, update: 0, unchanged: 0, conflict: 0, rejected: 0 });
  const out: ImportCounts = {
    supplier: zero(),
    product: zero(),
    reference: zero(),
    stock: zero(),
  };
  for (const i of items) out[i.entity][i.action]++;
  return out;
}

export function computeImport(
  state: KiloState,
  input: ImportInput,
  options: ImportOptions,
  ctx: PlanContext,
): { items: ImportItem[]; ops: ImportOp[] } {
  // The file reader never gives an impossible date; a caller that builds the input might.
  for (const row of input.stock ?? [])
    if (row.expiry !== undefined && !isCalendarDate(row.expiry))
      throw new KiloError('bad_expiry_date', `${row.file}:${row.line}: ${row.expiry}`);
  const planner = new Planner(state, input, options, ctx);
  planner.run();
  return { items: planner.items, ops: planner.ops };
}
