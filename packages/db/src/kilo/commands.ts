import {
  type AuditOptions,
  computePrice,
  costChangeProposesRounded,
  decodeScan,
  isItemCode,
  type SettingValue,
  bps,
  gtinCheckDigitValid,
  internalLotId,
  lineFromScan,
  matchScan,
  aliasKey,
  codeIdentity,
  MAX_SCAN_LENGTH,
  micros,
  newId,
  signatureFingerprint,
  validateLine,
  type CodeAlias,
  type CodeType,
  type Container,
  type Signer,
  type DecodedScan,
  type Delivery,
  type DeliveryLine,
  type DlcKind,
  type EventDraft,
  type Id,
  type KiloEvent,
  type LineIssue,
  type MatchResult,
  type Product,
  type ProductKind,
  type SaleUnit,
  type UserRole,
  type Supplier,
  type SupplierProduct,
  STORE_SETTING_KEYS,
  POS_DYNAMIC_PARAMS_KEY,
  BAG_TARE_KEYS,
  TARE_BAG_KRAFT_KEY,
  TARE_BAG_PLASTIC_KEY,
  MAX_BAG_TARE_GRAMS,
  isBagTareGrams,
  type BagTares,
  POS_DISCOUNT_PRESETS_KEY,
  discountPresetProblems,
  encodeDiscountPresets,
  type DiscountPreset,
  validateDynamicParams,
  type DynamicParams,
  type EventOf,
  type TechEventKind,
} from '@kilo/core';
import type { EventStore } from '../event-store.js';
import { can, settingAction, type Action } from '../users/roles.js';
import { allClaims, codeClaims, codeOwner, duplicateCodes } from './codes.js';
import { deliveryIssues, openingConflicts } from './issues.js';
import { lineQuantity } from './quantity.js';
import { KiloError } from './errors.js';
import { GRID_TRIGGERS, gridDraft, type GridTrigger } from './grid.js';
import { labelDraftForRefill, NO_SNAPSHOT } from './label-queue.js';
import { createLabelCommands } from './label-commands.js';
import { createClosureCommands } from './closure-commands.js';
import { createFiscalCommands } from './fiscal-commands.js';
import { KILO_SOFTWARE_VERSION } from './version.js';
import { createPosCommands } from './pos-commands.js';
import { createPriceCommands } from './price-commands.js';
import { createStorefrontCommands } from './storefront-commands.js';
import { createOrderCommands } from './order-commands.js';
import { createImportCommands } from './import-commands.js';
import { createSalesCommands } from './sales-commands.js';
import { approachBps, effectiveRule, referenceCost } from './pricing.js';
import { createQueries, type KiloQueries } from './queries.js';
import { KiloState, projectionVersion } from './state.js';

export { NO_SNAPSHOT } from './label-queue.js';
export const DEFAULT_SHELF_TEMPLATE = 'shelf-default';

export { KiloError, type KiloErrorCode } from './errors.js';

export type DeliveryIssueCode = LineIssue['code'] | 'no_lines' | 'bin_unknown' | 'quantity_unknown';

export interface DeliveryIssue {
  /** null for delivery-level issues. */
  lineId: Id | null;
  code: DeliveryIssueCode;
  field: LineIssue['field'] | 'lines' | null;
}

export type ValidateDeliveryResult =
  | {
      ok: true;
      events: KiloEvent[];
      warnings: DeliveryIssue[];
      /** Scanned codes not remembered because another product of the supplier owns them. */
      codesNotRemembered: { lineId: Id; code: string; ownerProductId: Id }[];
    }
  | { ok: false; errors: DeliveryIssue[]; warnings: DeliveryIssue[] };

export interface KiloConfig {
  store: EventStore;
  /** Current time, UTC ISO 8601. Used for domain dates (fills, receptions defaults). */
  clock: () => string;
  /** User id recorded on every event. */
  actor: string;
  /**
   * Role of the actor, for the checks of the POS commands. When absent it is read from the
   * `user.created` event of `actor`; with neither, POS commands are refused (`forbidden`).
   */
  role?: UserRole;
  /** Chain id of this device. Defaults to `store.deviceId`, then 'local'. */
  deviceId?: string;
  newId?: () => Id;
  /**
   * FISCAL: register signing key (injected; `SimulatedSigner` in tests). With it, the public key
   * is registered by `device.key_registered` at the first command and every Z, month and year
   * closure is signed. Without it, Zs stay unsigned and month and year closures are refused.
   */
  signer?: Signer;
  /** Verifier factory for `auditChain()` (default: WebCrypto ECDSA P-256; tests inject a simulator). */
  auditVerifier?: AuditOptions['makeVerifier'];
  /**
   * Software version printed on receipts and recorded in the technical events journal by
   * `recordStart()` (a change since the last recorded one writes a `software_version` event).
   * Default: `KILO_SOFTWARE_VERSION` (the package version).
   */
  softwareVersion?: string;
}

export type AllergenChoice = { none: true } | { allergens: string[] };

export interface CreateSupplierInput {
  name: string;
  siret?: string | null;
  leadTimeDays?: number | null;
}
export type CreateProductInput = Omit<
  Product,
  'id' | 'defaultOrigin' | 'dlcKind' | 'vatBps' | 'lossBps' | 'externalRef' | 'allergensUnknown'
> & {
  /** Expected loss in bps, [0, 10000). Default 0. */
  lossBps?: number;
  /** Basis points, e.g. 550. */
  vatBps: number;
  defaultOrigin?: string | null;
  dlcKind?: DlcKind;
};
export interface CreateSupplierProductInput {
  supplierId: Id;
  productId: Id;
  supplierCode?: string | null;
  gtin?: string | null;
  packSizeGrams?: number | null;
  packSizeUnits?: number | null;
  purchasePriceHtMicros: number;
}
export interface AddCodeAliasInput {
  rawCode: string;
  codeType: CodeType;
  supplierProductId: Id;
}
export interface LinkCodeInput {
  /** The scanned text, as read. */
  raw: string;
  supplierId: Id;
  productId: Id;
  /** Reference of this supplier and product to attach the code to. */
  supplierProductId?: Id;
  /** Or a reference created in the same write. Its `gtin` defaults to the scanned GTIN. */
  newReference?: Omit<CreateSupplierProductInput, 'supplierId' | 'productId'>;
}
export interface LinkCodeResult {
  supplierProduct: SupplierProduct;
  /** Null when nothing had to be written for the code to be recognised, or it cannot be. */
  alias: CodeAlias | null;
  /** False: the code has no stable identity, the product must be asked for again next time. */
  rememberable: boolean;
}
export interface ReassignCodeInput {
  /** The scanned text, as read. */
  raw: string;
  supplierId: Id;
  /** The product the code must belong to. */
  productId: Id;
  /** Reference of this supplier and product to move the code to. */
  supplierProductId?: Id;
  /** Or a reference created in the same write. */
  newReference?: Omit<CreateSupplierProductInput, 'supplierId' | 'productId'>;
  reason?: string | null;
}
export interface ReassignCodeResult {
  /** Reference that now holds the code. */
  supplierProduct: SupplierProduct;
  key: string;
  fromSupplierProductId: Id;
  fromProductId: Id;
}
export interface CloseIssueInput {
  issueId: string;
  /** What was done, for the record. 1 to 500 characters. */
  note: string;
}
export interface CreateFromScanInput {
  raw: string;
  supplierId: Id;
  product: CreateProductInput;
  reference: Omit<CreateSupplierProductInput, 'supplierId' | 'productId'>;
}
export type CreateFromScanResult = LinkCodeResult & { product: Product };
export interface OpenDeliveryInput {
  supplierId: Id;
  number: string;
  /** YYYY-MM-DD. */
  date: string;
}
/**
 * Quantities are line totals: `netWeightGrams` (kg products) or `netUnits` milli-units (piece
 * products). When absent, the supplier product pack size times `packCount` is used at validation.
 * `priceMicros` is the purchase price HT of the supplier product unit (same basis as its price).
 */
export interface LineInput {
  supplierProductId: Id;
  packCount: number;
  netWeightGrams?: number | null;
  netUnits?: number | null;
  priceMicros: number;
  lotNumber?: string | null;
  expiry?: string | null;
  expiryKind?: DlcKind | null;
  origin?: string | null;
  scannedCode?: string | null;
  toBin?: boolean;
  binId?: Id | null;
}
export interface CreateContainerInput {
  code: string;
  label?: string | null;
  tareGrams?: number | null;
}
export interface RecordLossInput {
  lotId: Id;
  qty: number;
  reason: string;
}
export interface RecordInventoryInput {
  productId: Id;
  lotId?: Id;
  countedQty: number;
}

export type ScanMissingField =
  'product' | 'lotNumber' | 'expiry' | 'expiryKind' | 'quantity' | 'priceMicros' | 'origin';

export interface RemoveLineInput {
  deliveryId: Id;
  lineId: Id;
  reason?: string | null;
}
export interface RemoveLineResult {
  /** False when the line was already removed: nothing was written. */
  removed: boolean;
}

export interface ScanProposal {
  supplierProductId: Id | null;
  productId: Id | null;
  packCount: number;
  lotNumber: string | null;
  expiry: string | null;
  expiryKind: DlcKind | null;
  netWeightGrams: number | null;
  priceMicros: number | null;
  /** True when the price comes from an earlier validated receipt of this reference. */
  priceFromLastReceipt: boolean;
  scannedCode: string;
}
export interface ScanResult {
  decoded: DecodedScan;
  match: MatchResult;
  /** Null when the scan did not identify a supplier product (create or confirm first). */
  proposal: ScanProposal | null;
  /** False: the code has no stable identity, the product is asked for at each receipt. */
  rememberable: boolean;
  /** True only when the match is certain and nothing in `missing` is left to enter. */
  complete: boolean;
  missing: ScanMissingField[];
}

type AsyncOf<T> = {
  [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<R> : never;
};

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_ANY = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
const PRODUCT_KINDS: ProductKind[] = ['packaged', 'produce', 'bulk'];
const SALE_UNITS: SaleUnit[] = ['kg', 'piece'];
const DLC_KINDS: DlcKind[] = ['DLC', 'DDM', 'none'];

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}
/** Parameters of the dynamic grid, or `invalid_input` carrying every error as `data.problems`. */
function checkedDynamicParams(v: unknown): DynamicParams {
  if (typeof v !== 'object' || v === null) bad('dynamic params must be an object');
  const errors = validateDynamicParams(v as DynamicParams);
  if (errors.length > 0)
    throw new KiloError(
      'invalid_input',
      `invalid dynamic params: ${errors.map((e) => e.field).join(', ')}`,
      undefined,
      { problems: errors.map((e) => `${e.field}: ${e.message}`) },
    );
  return v as DynamicParams;
}
function nonEmpty(v: unknown, name: string): string {
  if (typeof v !== 'string' || v.trim() === '') bad(`${name} is required`);
  return v.trim();
}
function posInt(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0)
    bad(`${name} must be a positive integer`);
  return v;
}
function optInt(v: unknown, name: string): number | null {
  if (v == null) return null;
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0)
    bad(`${name} must be a positive integer`);
  return v;
}

function lossRate(v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v >= 10_000)
    bad('lossBps must be an integer in [0, 10000)');
  return v;
}

function itemCodeFree(s: KiloState, code: string, self: Id | null): void {
  const owner = s.productByItemCode.get(code);
  if (owner !== undefined && owner !== self)
    throw new KiloError('item_code_taken', `item code ${code} already used`);
}

export function createKilo(config: KiloConfig) {
  const { store, clock, actor } = config;
  const makeId = config.newId ?? newId;
  let state = new KiloState();
  let chain: Promise<unknown> = Promise.resolve();

  let cursor = 0;
  /** Events applied since the projection was last persisted. */
  let unsaved = 0;
  let warmed: Promise<void> | undefined;
  /** A warm projection is cached again after this many new events (and after a cold build). */
  const SNAPSHOT_EVERY = 5_000;

  /** Start from the cached projection when it matches this code, else from an empty state. */
  function warmStart(): Promise<void> {
    return (warmed ??= (async () => {
      try {
        const snap = await store.loadProjection?.();
        if (!snap || snap.version !== projectionVersion() || !(snap.cursor >= 0)) return;
        const restored = KiloState.fromSnapshot(snap.data);
        if (!restored) return;
        state = restored;
        cursor = snap.cursor;
      } catch {
        // an unreadable cache is ignored: the log is the source of truth
      }
    })());
  }

  /** Cache the projection with its cursor (a no-op on stores without a cache). Fire and forget. */
  async function persist(): Promise<void> {
    if (!store.saveProjection) return;
    try {
      // The snapshot is cloned when saveProjection starts, before any other command can run.
      await store.saveProjection({
        version: projectionVersion(),
        cursor,
        data: state.toSnapshot(),
      });
      unsaved = 0;
    } catch {
      // the cache is optional
    }
  }

  async function sync(): Promise<KiloState> {
    // Apply only the events stored since the last sync: local appends, and remote events
    // imported at any time (also while a command was running). The store log is insertion
    // ordered and add-only, so `since(cursor)` misses nothing. Apply is idempotent by id
    // (events applied by `emit` come back once more here).
    await warmStart();
    const next = await store.since(cursor);
    const cold = cursor === 0 && next.events.length > 0;
    for (const e of next.events) if (!state.has(e.id)) state.apply(e);
    state.settle();
    cursor = next.cursor;
    unsaved += next.events.length;
    if (cold || unsaved >= SNAPSHOT_EVERY) void persist();
    return state;
  }

  /** Commands run one at a time so check-then-append is never interleaved. */
  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task);
    chain = run.catch(() => undefined);
    return run;
  }

  const softwareVersion = config.softwareVersion ?? KILO_SOFTWARE_VERSION;

  /**
   * FISCAL: technical events journal entries caused by a draft, appended in the same write:
   * one per `settings.changed` and per Z, month or year closure. Remote events imported by
   * sync are never passed through here, so they are not journaled twice.
   */
  function techFor(d: EventDraft): EventDraft[] {
    const t = (kind: TechEventKind, detail: string): EventDraft => ({
      type: 'tech.event',
      actor,
      payload: { kind, detail },
    });
    switch (d.type) {
      case 'settings.changed':
        return [t('settings_changed', (d.payload as { key: string }).key)];
      case 'day.closed':
        return [t('closure', `day ${(d.payload as { day: string }).day}`)];
      case 'month.closed':
        return [t('closure', `month ${(d.payload as { month: string }).month}`)];
      case 'year.closed':
        return [t('closure', `year ${(d.payload as { year: string }).year}`)];
      default:
        return [];
    }
  }

  /** Appends the drafts (and their journal entries, last); returns the events of the drafts. */
  async function emit(drafts: EventDraft[]): Promise<KiloEvent[]> {
    const all = [...drafts, ...drafts.flatMap(techFor)];
    const out = all.length === 1 ? [await store.append(all[0]!)] : await store.appendMany(all);
    for (const e of out) state.apply(e);
    state.settle();
    await dropOutOfStockTiles(drafts);
    return out.slice(0, drafts.length);
  }

  /**
   * Invariant 8: a product of the current grid whose stock fell to zero (sale, inventory, loss,
   * correction) leaves the grid at once. The grid is recomputed with the `stock` trigger, which
   * excludes out-of-stock products. A product outside the grid causes no event. The business event
   * is final: a grid failure never undoes it (the nightly recompute catches up).
   */
  async function dropOutOfStockTiles(drafts: EventDraft[]): Promise<void> {
    const current = state.gridState.current;
    if (!current) return;
    const inGrid = new Set(current.payload.tiles.map((t) => t.productId));
    let gone = false;
    for (const d of drafts) {
      if (d.type !== 'stock.moved') continue;
      const id = (d.payload as { productId: Id }).productId;
      if (inGrid.has(id) && (state.stockByProduct.get(id) ?? 0) <= 0) gone = true;
    }
    if (!gone) return;
    try {
      const g = gridDraft(state, clock(), 'stock', actor);
      const ev = await store.append(g);
      state.apply(ev);
    } catch (err) {
      // The sale stays final, but the failure leaves a trace in the JET (R2-F5).
      try {
        const msg = err instanceof Error ? err.message : String(err);
        const ev = await store.append({
          type: 'tech.event',
          actor,
          payload: { kind: 'error', detail: `grid stock recompute failed: ${msg}`.slice(0, 200) },
        });
        state.apply(ev);
      } catch {
        // the journal write failed too: nothing more can be done here
      }
    }
  }

  /** FISCAL: register the signer's public key when the device has none or a different one. */
  async function ensureKey(s: KiloState): Promise<void> {
    const signer = config.signer;
    if (!signer) return;
    const id = config.deviceId ?? store.deviceId ?? 'local';
    const keys = s.deviceKeys.get(id);
    const last = keys?.[keys.length - 1]?.publicKeyJwk;
    const jwk = signer.publicKeyJwk;
    if (
      last &&
      last.kty === jwk.kty &&
      last.crv === jwk.crv &&
      last.x === jwk.x &&
      last.y === jwk.y
    )
      return;
    const drafts: EventDraft[] = [
      {
        type: 'device.key_registered',
        actor,
        payload: {
          deviceId: id,
          publicKeyJwk: { ...jwk } as Record<string, unknown>,
          algorithm: signer.algorithm,
        },
      },
    ];
    // FISCAL: a replaced key is journaled (JET), in the same write as the registration.
    if (last) {
      const keyPrint = (k: { kty?: unknown; crv?: unknown; x?: unknown; y?: unknown }) =>
        signatureFingerprint(JSON.stringify({ crv: k.crv, kty: k.kty, x: k.x, y: k.y }));
      drafts.push({
        type: 'tech.event',
        actor,
        payload: {
          kind: 'settings_changed',
          detail: `device key replaced ${await keyPrint(last)} -> ${await keyPrint(jwk)}`,
        },
      });
    }
    await emit(drafts);
  }

  async function command<T>(fn: (s: KiloState) => Promise<T>): Promise<T> {
    return exclusive(async () => {
      const s = await sync();
      await ensureKey(s);
      return fn(s);
    });
  }

  function needSettings(s: KiloState, action: Action): void {
    const role = config.role ?? s.users.get(actor)?.role ?? null;
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  /**
   * Price proposal of one delivery line (never a validation): when the product has no validated
   * price, or its unit cost moved by more than 3 % from the reference cost.
   */
  function proposeFor(
    s: KiloState,
    supplierId: Id,
    deliveryId: Id,
    product: Product,
    line: DeliveryLine,
    quantity: number,
    proposedNow: Map<Id, number>,
  ): EventDraft | null {
    const rule = effectiveRule(s, product.id);
    if (!rule) return null;
    const parcelPriceHt = line.priceMicros * line.packCount;
    if (!Number.isSafeInteger(parcelPriceHt)) return null;
    const priced = computePrice({
      parcelPriceHt: micros(parcelPriceHt),
      approachBps: bps(approachBps(s, supplierId)),
      netQty: quantity,
      lossBps: bps(product.lossBps ?? 0),
      targetMarginBps: bps(rule.targetMarginBps),
      vatBps: product.vatBps,
      stepMicros: micros(rule.stepMicros),
    });
    // Overflow or invalid values: no proposal for this line, the delivery validation goes on.
    if (!priced.ok) return null;
    const { cost, roundedTtc } = priced.value;
    const already = proposedNow.get(product.id);
    const reference = already ?? referenceCost(s, product.id);
    const hasPrice = s.latestSnapshotByProduct.has(product.id);
    let propose: boolean;
    if (already === undefined && !hasPrice) propose = true;
    else if (reference === null) propose = true;
    else {
      // Both costs are rounded to 1 micro: the rounded rule keeps an exact 3 % from proposing.
      const change = costChangeProposesRounded(micros(reference), cost);
      propose = change.ok ? change.value : true;
    }
    if (!propose) return null;
    proposedNow.set(product.id, cost);
    return {
      type: 'price.proposed',
      actor,
      payload: {
        proposalId: makeId(),
        productId: product.id,
        costMicros: cost,
        priceTtcMicros: roundedTtc,
        unitPriceMicros: roundedTtc,
        origin: 'delivery',
        deliveryId,
      },
    };
  }

  function openDeliveryOf(s: KiloState, id: Id) {
    const d = s.deliveries.get(id);
    if (!d) throw new KiloError('not_found', `delivery ${id}`);
    if (d.delivery.status !== 'open')
      throw new KiloError('delivery_not_open', `delivery ${id} is validated`);
    return d;
  }

  function checkLineInput(s: KiloState, supplierId: Id, input: LineInput): void {
    const sp = s.supplierProducts.get(input.supplierProductId);
    if (!sp) throw new KiloError('not_found', `supplier product ${input.supplierProductId}`);
    if (sp.supplierId !== supplierId)
      throw new KiloError('wrong_supplier', 'supplier product belongs to another supplier');
    posInt(input.packCount, 'packCount');
    optInt(input.netWeightGrams, 'netWeightGrams');
    optInt(input.netUnits, 'netUnits');
    if (!Number.isSafeInteger(input.priceMicros) || input.priceMicros < 0)
      bad('priceMicros must be a non-negative integer');
    if (input.expiry != null && input.expiry !== '' && !ISO_DAY.test(input.expiry))
      bad('expiry must be YYYY-MM-DD');
    if (input.expiryKind != null && !DLC_KINDS.includes(input.expiryKind))
      bad('invalid expiryKind');
    if (input.scannedCode != null && input.scannedCode.length > MAX_SCAN_LENGTH)
      bad('scannedCode too long');
  }

  function lineFrom(deliveryId: Id, id: Id, input: LineInput, replaces: Id | null): DeliveryLine {
    const line: DeliveryLine = {
      id,
      deliveryId,
      supplierProductId: input.supplierProductId,
      packCount: input.packCount,
      netWeightGrams: (input.netWeightGrams ?? null) as DeliveryLine['netWeightGrams'],
      netUnits: (input.netUnits ?? null) as DeliveryLine['netUnits'],
      priceMicros: micros(input.priceMicros),
      lotNumber: input.lotNumber?.trim() || null,
      expiry: input.expiry || null,
      origin: input.origin?.trim() || null,
      expiryKind: input.expiryKind ?? null,
      scannedCode: input.scannedCode ?? null,
      toBin: input.toBin ?? false,
      binId: input.binId ?? null,
    };
    if (replaces) line.replaces = replaces;
    return line;
  }

  /** Validates the input of a new product; writes nothing. */
  function buildProduct(s: KiloState, input: CreateProductInput): Product {
    if (
      !Array.isArray(input.allergens) ||
      input.allergens.some((a) => typeof a !== 'string' || a.trim() === '')
    ) {
      bad('allergens is required (use an explicit empty list when none)');
    }
    if (!PRODUCT_KINDS.includes(input.kind)) bad('invalid kind');
    if (!SALE_UNITS.includes(input.saleUnit)) bad('invalid saleUnit');
    if (!Number.isInteger(input.vatBps) || input.vatBps < 0 || input.vatBps > 10_000)
      bad('invalid vatBps');
    const dlcKind = input.dlcKind ?? (input.kind === 'packaged' ? 'DLC' : 'none');
    if (!DLC_KINDS.includes(dlcKind)) bad('invalid dlcKind');
    if (input.itemCode !== undefined) {
      if (!isItemCode(input.itemCode)) bad('itemCode must be 1 to 13 digits');
      itemCodeFree(s, input.itemCode, null);
    }
    if (input.lossBps !== undefined) lossRate(input.lossBps);
    return {
      id: makeId(),
      name: nonEmpty(input.name, 'name'),
      category: nonEmpty(input.category, 'category'),
      kind: input.kind,
      saleUnit: input.saleUnit,
      vatBps: bps(input.vatBps),
      allergens: input.allergens.map((a) => a.trim()),
      defaultOrigin: input.defaultOrigin ?? null,
      dlcKind,
      ...(input.itemCode !== undefined ? { itemCode: input.itemCode } : {}),
      ...(input.lossBps !== undefined ? { lossBps: bps(input.lossBps) } : {}),
    };
  }

  /** Validates the input of a new supplier reference; writes nothing. */
  function buildReference(
    input: CreateSupplierProductInput,
    scannedGtin?: string,
  ): SupplierProduct {
    const gtin = (input.gtin === undefined ? scannedGtin : input.gtin)?.trim() || null;
    if (gtin !== null && !(/^\d{8,14}$/.test(gtin) && gtinCheckDigitValid(gtin)))
      bad('invalid gtin');
    if (!Number.isSafeInteger(input.purchasePriceHtMicros) || input.purchasePriceHtMicros < 0) {
      bad('purchasePriceHtMicros must be a non-negative integer');
    }
    return {
      id: makeId(),
      supplierId: input.supplierId,
      productId: input.productId,
      supplierCode: input.supplierCode?.trim() || null,
      gtin,
      packSizeGrams: optInt(
        input.packSizeGrams,
        'packSizeGrams',
      ) as SupplierProduct['packSizeGrams'],
      packSizeUnits: optInt(
        input.packSizeUnits,
        'packSizeUnits',
      ) as SupplierProduct['packSizeUnits'],
      purchasePriceHtMicros: micros(input.purchasePriceHtMicros),
    };
  }

  /** A code belongs to one product per supplier. `productId` null: it must be free. */
  function codeFree(s: KiloState, supplierId: Id, identity: string, productId: Id | null): void {
    const owner = codeOwner(s, supplierId, identity);
    if (!owner || owner.productId === productId) return;
    const name = s.products.get(owner.productId)?.name ?? owner.productId;
    throw new KiloError('code_taken', `code ${identity} belongs to ${name}`, undefined, {
      ownerProductId: owner.productId,
      ownerProductName: name,
      ownerSupplierProductId: owner.supplierProductId,
    });
  }

  /** A scan that a code can be attached to: a bin, a ticket or a misread code is refused. */
  function scanned(raw: string) {
    if (typeof raw !== 'string') bad('raw is required');
    const decoded = decodeScan(raw);
    const key = aliasKey(decoded);
    if (!key && decoded.kind !== 'gs1') bad('not a product code');
    return { decoded, key };
  }

  function aliasFor(key: { key: string; codeType: CodeType }, supplierProductId: Id): CodeAlias {
    return { id: makeId(), rawCode: key.key, codeType: key.codeType, supplierProductId };
  }

  /**
   * The reference a code is attached to: the one named, a new one (not yet written), or the only
   * one of the product at this supplier. `sp` is null when there are none or several (`count`).
   */
  function referenceFor(
    s: KiloState,
    input: Omit<LinkCodeInput, 'raw'>,
    scannedGtin: string | undefined,
  ): { sp: SupplierProduct | null; isNew: boolean; count: number } {
    const found = (sp: SupplierProduct) => ({ sp, isNew: false, count: 1 });
    if (input.supplierProductId !== undefined) {
      if (input.newReference) bad('give supplierProductId or newReference, not both');
      const sp = s.supplierProducts.get(input.supplierProductId);
      if (!sp) throw new KiloError('not_found', `supplier product ${input.supplierProductId}`);
      if (sp.supplierId !== input.supplierId)
        throw new KiloError('wrong_supplier', 'supplier product belongs to another supplier');
      if (sp.productId !== input.productId) bad('supplier product is of another product');
      return found(sp);
    }
    if (input.newReference) {
      const sp = buildReference(
        { ...input.newReference, supplierId: input.supplierId, productId: input.productId },
        scannedGtin,
      );
      return { sp, isNew: true, count: 1 };
    }
    const own = [...s.supplierProducts.values()].filter(
      (x) => x.supplierId === input.supplierId && x.productId === input.productId,
    );
    return own.length === 1 ? found(own[0]!) : { sp: null, isNew: false, count: own.length };
  }

  /**
   * The origin already typed for these goods in the open delivery: that of the lines a scan adds a
   * pack to (same reference, lot and expiry). Null without such a line, or when one of them has no
   * origin or they disagree.
   */
  function openLineOrigin(s: KiloState, deliveryId: Id, p: ScanProposal): string | null {
    const lot = p.lotNumber?.trim() || null;
    const origins = new Set(
      s
        .activeLines(deliveryId)
        .filter(
          (l) =>
            l.supplierProductId === p.supplierProductId &&
            l.lotNumber === lot &&
            l.expiry === (p.expiry || null),
        )
        .map((l) => l.origin?.trim() || null),
    );
    const [only] = origins;
    return origins.size === 1 ? (only ?? null) : null;
  }

  /** What a certain match still lacks before the line can be added without asking. */
  function missingFields(
    s: KiloState,
    delivery: Delivery,
    sp: SupplierProduct,
    product: Product,
    p: ScanProposal,
  ): ScanMissingField[] {
    const byWeight = product.saleUnit === 'kg';
    const v = validateLine(
      {
        packCount: p.packCount,
        netWeightGrams: p.netWeightGrams,
        netUnits: null,
        priceMicros: p.priceMicros ?? 0,
        lotNumber: p.lotNumber,
        expiry: p.expiry,
        expiryKind: p.expiryKind ?? product.dlcKind,
        receptionDate: delivery.date.slice(0, 10),
      },
      { kind: product.kind },
    );
    const missing = new Set<ScanMissingField>();
    for (const issue of [...v.errors, ...v.warnings]) {
      if (issue.field === 'lotNumber') missing.add('lotNumber');
      else if (issue.field === 'expiry') missing.add('expiry');
      else if (issue.field === 'expiryKind') missing.add('expiryKind');
    }
    const quantity = byWeight ? (p.netWeightGrams ?? sp.packSizeGrams) : sp.packSizeUnits;
    if (!quantity) missing.add('quantity');
    // A zero price is one nobody entered.
    if (!p.priceMicros) missing.add('priceMicros');
    // Origin is mandatory information for fruit and vegetables: the one of the line a pack would
    // join, else the value validation would use.
    if (product.kind === 'produce') {
      const origin =
        openLineOrigin(s, delivery.id, p) ??
        s.lastOriginByProduct.get(product.id) ??
        product.defaultOrigin;
      if (!origin?.trim()) missing.add('origin');
    }
    return [...missing];
  }

  function receivedBefore(s: KiloState, supplierProductId: Id): boolean {
    for (const [id, d] of s.deliveries) {
      if (d.delivery.status !== 'validated') continue;
      if (s.activeLines(id).some((l) => l.supplierProductId === supplierProductId)) return true;
    }
    // A line withdrawn on one device after another had validated it: its lot stands.
    for (const l of s.lots.values()) {
      if (l.deliveryId && l.supplierProductId === supplierProductId) return true;
    }
    return false;
  }

  const commands = {
    // ---- catalogue ----
    createSupplier(input: CreateSupplierInput): Promise<Supplier> {
      return command(async () => {
        const supplier: Supplier = {
          id: makeId(),
          name: nonEmpty(input.name, 'name'),
          siret: input.siret ?? null,
          leadTimeDays: input.leadTimeDays ?? null,
        };
        if (supplier.siret !== null && !/^\d{14}$/.test(supplier.siret))
          bad('siret must be 14 digits');
        if (
          supplier.leadTimeDays !== null &&
          !(Number.isInteger(supplier.leadTimeDays) && supplier.leadTimeDays >= 0)
        ) {
          bad('leadTimeDays must be a non-negative integer');
        }
        await emit([{ type: 'supplier.created', actor, payload: { supplier } }]);
        return supplier;
      });
    },

    /** `allergens` is mandatory; pass an explicit empty list when the product has none. */
    createProduct(input: CreateProductInput): Promise<Product> {
      return command(async (s) => {
        const product = buildProduct(s, input);
        await emit([{ type: 'product.created', actor, payload: { product } }]);
        return product;
      });
    },

    /** Manager only. Expected loss (freinte) of a product in bps, [0, 10000), via `product.updated`. */
    saveProductLoss(productId: Id, lossBps: number): Promise<Product> {
      return command(async (s) => {
        needSettings(s, 'settings');
        const p = s.products.get(productId);
        if (!p) throw new KiloError('not_found', `product ${productId}`);
        lossRate(lossBps);
        if ((p.lossBps ?? 0) === lossBps) return p;
        await emit([
          {
            type: 'product.updated',
            actor,
            payload: { productId, changes: { lossBps: bps(lossBps) } },
          },
        ]);
        return s.products.get(productId)!;
      });
    },

    /**
     * Sets (or clears with null) the weighed-label item code of a product, through
     * `product.updated`. Manager only. A code used by another product is `item_code_taken`.
     */
    assignItemCode(productId: Id, itemCode: string | null): Promise<Product> {
      return command(async (s) => {
        needSettings(s, 'settings');
        const p = s.products.get(productId);
        if (!p) throw new KiloError('not_found', `product ${productId}`);
        if (itemCode !== null) {
          if (!isItemCode(itemCode)) bad('itemCode must be 1 to 13 digits');
          itemCodeFree(s, itemCode, productId);
        }
        if ((p.itemCode ?? null) === itemCode) return p;
        await emit([
          { type: 'product.updated', actor, payload: { productId, changes: { itemCode } } },
        ]);
        return s.products.get(productId)!;
      });
    },

    /**
     * Records the allergens of an existing product (legal information), through
     * `product.updated`, and clears « non renseigné ». « Aucun allergène » is its own choice: an
     * empty list is refused. Manager only.
     */
    saveProductAllergens(productId: Id, choice: AllergenChoice): Promise<Product> {
      return command(async (s) => {
        needSettings(s, 'settings');
        const p = s.products.get(productId);
        if (!p) throw new KiloError('not_found', `product ${productId}`);
        let allergens: string[] = [];
        if (!('none' in choice && choice.none === true)) {
          const list = 'allergens' in choice ? choice.allergens : undefined;
          if (!Array.isArray(list) || list.length === 0 || list.length > 50)
            bad('give the allergens, or choose « aucun allergène »');
          allergens = [...new Set(list.map((a) => nonEmpty(a, 'allergen')))];
          if (allergens.some((a) => a.length > 100)) bad('allergen name too long');
        }
        if (!p.allergensUnknown && JSON.stringify(p.allergens) === JSON.stringify(allergens))
          return p;
        await emit([
          {
            type: 'product.updated',
            actor,
            payload: { productId, changes: { allergens, allergensUnknown: false } },
          },
        ]);
        return s.products.get(productId)!;
      });
    },

    /**
     * Appends `settings.changed`. Manager only (`settings`). The value is a string, a safe
     * integer, a boolean or null; arrays are stored as JSON strings (see `encodePinned`).
     * A write equal to the current value is skipped.
     */
    setSetting(key: string, value: SettingValue): Promise<void> {
      return command(async (s) => {
        needSettings(s, settingAction(key));
        if (typeof key !== 'string' || key === '' || key.length > 200) bad('invalid setting key');
        if (!(
          value === null ||
          typeof value === 'string' ||
          typeof value === 'boolean' ||
          (typeof value === 'number' && Number.isSafeInteger(value))
        ))
          bad('setting value must be a string, an integer, a boolean or null');
        if (key === STORE_SETTING_KEYS.name && (typeof value !== 'string' || value.trim() === ''))
          bad('store name is required');
        if ((BAG_TARE_KEYS as readonly string[]).includes(key) && !isBagTareGrams(value))
          bad(`bag tare must be an integer between 0 and ${MAX_BAG_TARE_GRAMS} g`);
        if (key === POS_DYNAMIC_PARAMS_KEY) {
          let parsed: unknown;
          try {
            parsed = JSON.parse(typeof value === 'string' ? value : '');
          } catch {
            bad('dynamic params must be a JSON string');
          }
          checkedDynamicParams(parsed);
        }
        if (s.settings.has(key) && s.settings.get(key) === value) return;
        await emit([{ type: 'settings.changed', actor, payload: { key, value } }]);
      });
    },

    /**
     * Manager only. Sets the bag tares (grams, integers 0..200) through `settings.changed`
     * (`tare:bag_kraft`, `tare:bag_plastic`). A value equal to the one in force is skipped.
     */
    saveBagTares(tares: Partial<BagTares>): Promise<void> {
      return command(async (s) => {
        needSettings(s, settingAction(TARE_BAG_KRAFT_KEY));
        const entries: [string, number | undefined][] = [
          [TARE_BAG_KRAFT_KEY, tares.kraftGrams],
          [TARE_BAG_PLASTIC_KEY, tares.plasticGrams],
        ];
        const drafts: EventDraft[] = [];
        for (const [key, value] of entries) {
          if (value === undefined) continue;
          if (!isBagTareGrams(value))
            bad(`bag tare must be an integer between 0 and ${MAX_BAG_TARE_GRAMS} g`);
          if (s.settings.get(key) === value) continue;
          drafts.push({ type: 'settings.changed', actor, payload: { key, value } });
        }
        if (drafts.length > 0) await emit(drafts);
      });
    },

    /**
     * Manager only. Stores the dynamic grid parameters (`pos.dynamic.params`). Invalid parameters
     * are refused with `invalid_input` and the list of errors in `data.problems`.
     */
    saveDynamicParams(params: DynamicParams): Promise<void> {
      return command(async (s) => {
        needSettings(s, settingAction(POS_DYNAMIC_PARAMS_KEY));
        const value = JSON.stringify(checkedDynamicParams(params));
        if (s.settings.get(POS_DYNAMIC_PARAMS_KEY) === value) return;
        await emit([
          { type: 'settings.changed', actor, payload: { key: POS_DYNAMIC_PARAMS_KEY, value } },
        ]);
      });
    },

    /**
     * Manager only. Replaces the store's discount presets (`pos.discountPresets`, JSON string),
     * through `settings.changed` (append-only, journaled). Invalid lists are refused with
     * `invalid_input` and the problems in the message. An empty list removes every preset.
     */
    saveDiscountPresets(presets: DiscountPreset[]): Promise<void> {
      return command(async (s) => {
        needSettings(s, settingAction(POS_DISCOUNT_PRESETS_KEY));
        const problems = discountPresetProblems(presets);
        if (problems.length > 0) bad(`invalid discount presets: ${problems.join('; ')}`);
        const value = encodeDiscountPresets(presets);
        if (s.settings.get(POS_DISCOUNT_PRESETS_KEY) === value) return;
        await emit([
          { type: 'settings.changed', actor, payload: { key: POS_DISCOUNT_PRESETS_KEY, value } },
        ]);
      });
    },

    /**
     * Manager only. Low-stock threshold of a product (grams or milli-units), or null to clear it,
     * via `product.updated`.
     */
    saveLowStockThreshold(productId: Id, threshold: number | null): Promise<Product> {
      return command(async (s) => {
        needSettings(s, 'settings');
        const p = s.products.get(productId);
        if (!p) throw new KiloError('not_found', `product ${productId}`);
        if (threshold !== null && (!Number.isSafeInteger(threshold) || threshold < 0))
          bad('threshold must be a non-negative integer');
        const next = threshold === 0 ? null : threshold;
        if ((p.lowStockThreshold ?? null) === next) return p;
        await emit([
          {
            type: 'product.updated',
            actor,
            payload: { productId, changes: { lowStockThreshold: next } },
          },
          // FISCAL: every settings change is journaled (JET), the detail names the product
          {
            type: 'tech.event',
            actor,
            payload: {
              kind: 'settings_changed',
              detail: `lowStockThreshold ${p.name} (${productId}): ${p.lowStockThreshold ?? 'none'} -> ${next ?? 'none'}`,
            },
          },
        ]);
        return s.products.get(productId)!;
      });
    },

    /**
     * Recomputes the dynamic grid and appends `grid.computed`. Any role: the register opening and
     * the nightly recompute are not manager actions (the UI applies the result only when no ticket
     * is open, invariant 7).
     */
    recomputeGrid(trigger: GridTrigger): Promise<EventOf<'grid.computed'>> {
      return command(async (s) => {
        if (!GRID_TRIGGERS.includes(trigger))
          bad('trigger must be opening, delivery, nightly or stock');
        const [e] = await emit([gridDraft(s, clock(), trigger, actor)]);
        return e as EventOf<'grid.computed'>;
      });
    },

    createSupplierProduct(input: CreateSupplierProductInput): Promise<SupplierProduct> {
      return command(async (s) => {
        if (!s.suppliers.has(input.supplierId))
          throw new KiloError('not_found', `supplier ${input.supplierId}`);
        if (!s.products.has(input.productId))
          throw new KiloError('not_found', `product ${input.productId}`);
        const sp = buildReference(input);
        if (sp.gtin) codeFree(s, sp.supplierId, codeIdentity(sp.gtin), sp.productId);
        await emit([{ type: 'supplier_product.created', actor, payload: { supplierProduct: sp } }]);
        return sp;
      });
    },

    /**
     * Remembers a code for a reference. It is stored under its stable key (`aliasKey`), so a
     * later scan of the same item matches whatever its lot or date.
     */
    addCodeAlias(input: AddCodeAliasInput): Promise<CodeAlias> {
      return command(async (s) => {
        const sp = s.supplierProducts.get(input.supplierProductId);
        if (!sp) throw new KiloError('not_found', `supplier product ${input.supplierProductId}`);
        const text = nonEmpty(input.rawCode, 'rawCode');
        const decoded = decodeScan(input.rawCode);
        const key = aliasKey(decoded);
        if (!key && decoded.kind === 'gs1')
          throw new KiloError('code_not_rememberable', 'a lot or a date is not an identity');
        const rawCode = key?.key ?? text;
        if (rawCode.length > MAX_SCAN_LENGTH) bad('rawCode too long');
        if (!['EAN-13', 'GS1-128', 'DataMatrix', 'QR'].includes(input.codeType))
          bad('invalid codeType');
        codeFree(s, sp.supplierId, key?.key ?? codeIdentity(rawCode), sp.productId);
        const alias: CodeAlias = {
          id: makeId(),
          rawCode,
          codeType: input.codeType,
          supplierProductId: sp.id,
        };
        await emit([{ type: 'code_alias.created', actor, payload: { alias } }]);
        return alias;
      });
    },

    /**
     * Attaches a scanned code to an existing product, creating the supplier reference in the same
     * write when asked. Linking a code already linked to that product writes nothing.
     */
    linkCode(input: LinkCodeInput): Promise<LinkCodeResult> {
      return command(async (s) => {
        if (!s.suppliers.has(input.supplierId))
          throw new KiloError('not_found', `supplier ${input.supplierId}`);
        const product = s.products.get(input.productId);
        if (!product) throw new KiloError('not_found', `product ${input.productId}`);
        const { decoded, key } = scanned(input.raw);
        if (key) codeFree(s, input.supplierId, key.key, product.id);

        const drafts: EventDraft[] = [];
        const ref = referenceFor(s, input, decoded.gtin);
        if (!ref.sp)
          bad(ref.count === 0 ? 'newReference is required' : 'supplierProductId is required');
        const sp = ref.sp!;
        if (ref.isNew) {
          if (sp.gtin) codeFree(s, sp.supplierId, codeIdentity(sp.gtin), product.id);
          drafts.push({
            type: 'supplier_product.created',
            actor,
            payload: { supplierProduct: sp },
          });
        }

        const known =
          !!key &&
          ((!!sp.gtin && codeIdentity(sp.gtin) === key.key) ||
            codeClaims(s).some((c) => c.supplierProductId === sp.id && c.identity === key.key));
        const alias = key && !known ? aliasFor(key, sp.id) : null;
        if (alias) drafts.push({ type: 'code_alias.created', actor, payload: { alias } });
        if (drafts.length > 0) await emit(drafts);
        return { supplierProduct: sp, alias, rememberable: key !== null };
      });
    },

    /**
     * Moves a code to another product of the same supplier (a wrong link). Appends an event and,
     * when asked, the new reference. Past receipts, lots and stock stay where they are.
     */
    reassignCode(input: ReassignCodeInput): Promise<ReassignCodeResult> {
      return command(async (s) => {
        if (!s.suppliers.has(input.supplierId))
          throw new KiloError('not_found', `supplier ${input.supplierId}`);
        if (!s.products.has(input.productId))
          throw new KiloError('not_found', `product ${input.productId}`);
        const { decoded, key } = scanned(input.raw);
        if (!key)
          throw new KiloError('code_not_rememberable', 'a lot or a date is not an identity');
        const reason = input.reason?.trim() || null;
        if (reason && reason.length > 500) bad('reason too long');
        const owner = codeOwner(s, input.supplierId, key.key);
        if (!owner) throw new KiloError('code_unknown', `code ${key.key} is linked to no product`);
        if (
          owner.productId === input.productId &&
          !duplicateCodes(s).some((d) => d.supplierId === input.supplierId && d.code === key.key)
        )
          throw new KiloError('code_same_owner', `code ${key.key} already belongs to this product`);

        const ref = referenceFor(s, input, decoded.gtin);
        if (!ref.sp) {
          if (ref.count === 0) bad('newReference is required');
          throw new KiloError('ambiguous_reference', 'supplierProductId is required');
        }
        const sp = ref.sp;
        const drafts: EventDraft[] = [];
        if (ref.isNew) {
          const gtin = sp.gtin ? codeIdentity(sp.gtin) : null;
          if (gtin && gtin !== key.key) codeFree(s, sp.supplierId, gtin, sp.productId);
          drafts.push({
            type: 'supplier_product.created',
            actor,
            payload: { supplierProduct: sp },
          });
        }
        drafts.push({
          type: 'code_alias.reassigned',
          actor,
          payload: {
            supplierId: input.supplierId,
            key: key.key,
            fromSupplierProductId: owner.supplierProductId,
            toSupplierProductId: sp.id,
            reason,
            supersedes: allClaims(s)
              .filter((c) => c.supplierId === input.supplierId && c.identity === key.key)
              .map((c) => c.claim.eventId)
              .filter((id) => id !== ''),
          },
        });
        await emit(drafts);
        return {
          supplierProduct: sp,
          key: key.key,
          fromSupplierProductId: owner.supplierProductId,
          fromProductId: owner.productId,
        };
      });
    },

    /** Product, supplier reference and code of an unknown scan, in one atomic write. */
    createFromScan(input: CreateFromScanInput): Promise<CreateFromScanResult> {
      return command(async (s) => {
        if (!s.suppliers.has(input.supplierId))
          throw new KiloError('not_found', `supplier ${input.supplierId}`);
        const { decoded, key } = scanned(input.raw);
        if (key) codeFree(s, input.supplierId, key.key, null);
        const product = buildProduct(s, input.product);
        const sp = buildReference(
          { ...input.reference, supplierId: input.supplierId, productId: product.id },
          decoded.gtin,
        );
        if (sp.gtin) codeFree(s, sp.supplierId, codeIdentity(sp.gtin), null);
        const alias =
          key && !(sp.gtin && codeIdentity(sp.gtin) === key.key) ? aliasFor(key, sp.id) : null;
        await emit([
          { type: 'product.created', actor, payload: { product } },
          { type: 'supplier_product.created', actor, payload: { supplierProduct: sp } },
          ...(alias ? [{ type: 'code_alias.created' as const, actor, payload: { alias } }] : []),
        ]);
        return { product, supplierProduct: sp, alias, rememberable: key !== null };
      });
    },

    // ---- receiving ----
    openDelivery(input: OpenDeliveryInput): Promise<Delivery> {
      return command(async (s) => {
        if (!s.suppliers.has(input.supplierId))
          throw new KiloError('not_found', `supplier ${input.supplierId}`);
        if (!ISO_ANY.test(input.date)) bad('date must be ISO 8601');
        const delivery: Delivery = {
          id: makeId(),
          supplierId: input.supplierId,
          deliveryNoteNumber: nonEmpty(input.number, 'number'),
          date: input.date,
          status: 'open',
        };
        await emit([{ type: 'delivery.opened', actor, payload: { delivery } }]);
        return delivery;
      });
    },

    /** Decode and match a scanned code against this delivery's supplier; nothing is written. */
    scan(deliveryId: Id, raw: string): Promise<ScanResult> {
      return command(async (s) => {
        const d = openDeliveryOf(s, deliveryId);
        const supplierId = d.delivery.supplierId;
        const decoded = decodeScan(raw);
        const match = matchScan(decoded, {
          supplierId,
          aliases: s.aliasContext(),
          supplierProducts: s.referenceContext(),
          products: [...s.products.values()],
        });
        let proposal: ScanProposal | null = null;
        let missing: ScanMissingField[] = ['product'];
        let certain = false;
        if (match.step === 'alias') {
          const sp = s.supplierProducts.get(match.supplierProductId);
          const product = sp ? s.products.get(sp.productId) : undefined;
          const prefill = lineFromScan(decoded);
          proposal = {
            supplierProductId: match.supplierProductId,
            productId: sp?.productId ?? null,
            packCount: 1,
            lotNumber: prefill.lotNumber ?? null,
            expiry: prefill.expiry ?? null,
            expiryKind: prefill.expiryKind ?? null,
            netWeightGrams: prefill.netWeightGrams ?? null,
            priceMicros: sp ? sp.purchasePriceHtMicros : null,
            priceFromLastReceipt: sp ? receivedBefore(s, sp.id) : false,
            scannedCode: raw,
          };
          if (sp && product) {
            missing = missingFields(s, d.delivery, sp, product, proposal);
            certain = !match.requiresConfirmation;
          }
        }
        return {
          decoded,
          match,
          proposal,
          rememberable: aliasKey(decoded) !== null,
          complete: certain && missing.length === 0,
          missing,
        };
      });
    },

    addLine(deliveryId: Id, input: LineInput): Promise<DeliveryLine> {
      return command(async (s) => {
        const d = openDeliveryOf(s, deliveryId);
        checkLineInput(s, d.delivery.supplierId, input);
        const line = lineFrom(deliveryId, makeId(), input, null);
        await emit([{ type: 'delivery.line_added', actor, payload: { line } }]);
        return line;
      });
    },

    /**
     * Edit a draft line of an open delivery. Never mutates: appends a `delivery.line_added`
     * whose `replaces` points at the old line.
     */
    updateDraftLine(deliveryId: Id, lineId: Id, patch: Partial<LineInput>): Promise<DeliveryLine> {
      return command(async (s) => {
        const d = openDeliveryOf(s, deliveryId);
        const old = s.activeLines(deliveryId).find((l) => l.id === lineId);
        if (!old) throw new KiloError('line_not_found', `line ${lineId}`);
        const merged: LineInput = {
          supplierProductId: old.supplierProductId,
          packCount: old.packCount,
          netWeightGrams: old.netWeightGrams,
          netUnits: old.netUnits,
          priceMicros: old.priceMicros,
          lotNumber: old.lotNumber,
          expiry: old.expiry,
          expiryKind: old.expiryKind,
          origin: old.origin,
          scannedCode: old.scannedCode,
          toBin: old.toBin,
          binId: old.binId,
          ...patch,
        };
        checkLineInput(s, d.delivery.supplierId, merged);
        const line = lineFrom(deliveryId, makeId(), merged, lineId);
        await emit([{ type: 'delivery.line_added', actor, payload: { line } }]);
        return line;
      });
    },

    /**
     * Closes a warning of `deliveryIssues` or `openingConflicts` once the person has dealt with
     * it: appends `issue.settled` and changes nothing else. A delivery warning needs the right
     * to receive, an opening stock one the manager. Settling twice writes nothing.
     */
    closeIssue(input: CloseIssueInput): Promise<void> {
      return command(async (s) => {
        const issueId = nonEmpty(input.issueId, 'issueId');
        const opening = issueId.startsWith('opening:');
        const action = opening ? 'settings' : 'receive';
        needSettings(s, action);
        const note = nonEmpty(input.note, 'note');
        if (note.length > 500) bad('note too long');
        if (s.settledIssues.has(issueId)) return;
        const open = opening ? openingConflicts(s) : deliveryIssues(s);
        if (!open.some((i) => i.issueId === issueId))
          throw new KiloError('not_found', `issue ${issueId}`);
        await emit([{ type: 'issue.settled', actor, payload: { issueId, note } }]);
      });
    },

    /**
     * Withdraw a line of an open delivery: appends `delivery.line_cancelled`, the line events
     * stay. Throws `delivery_not_open` once validated (correct the stock instead) and
     * `line_not_found`. Removing twice writes nothing.
     */
    removeLine(input: RemoveLineInput): Promise<RemoveLineResult> {
      return command(async (s) => {
        const { deliveryId, lineId } = input;
        openDeliveryOf(s, deliveryId);
        if (input.reason != null && typeof input.reason !== 'string')
          bad('reason must be a string');
        if (s.isLineCancelled(deliveryId, lineId)) return { removed: false };
        if (!s.activeLines(deliveryId).some((l) => l.id === lineId))
          throw new KiloError('line_not_found', `line ${lineId}`);
        const reason = input.reason?.trim() || null;
        await emit([
          { type: 'delivery.line_cancelled', actor, payload: { deliveryId, lineId, reason } },
        ]);
        return { removed: true };
      });
    },

    /**
     * Invariant 9 lives here: returns blocking errors and writes nothing, or appends
     * every effect of the validation in one `appendMany`.
     */
    validateDelivery(deliveryId: Id): Promise<ValidateDeliveryResult> {
      return command(async (s) => {
        const d = openDeliveryOf(s, deliveryId);
        const delivery = d.delivery;
        const supplier = s.suppliers.get(delivery.supplierId);
        const lines = s.activeLines(deliveryId);
        const errors: DeliveryIssue[] = [];
        const warnings: DeliveryIssue[] = [];
        if (lines.length === 0) errors.push({ lineId: null, code: 'no_lines', field: 'lines' });

        interface Plan {
          line: DeliveryLine;
          sp: SupplierProduct;
          product: Product;
          needsInternalLot: boolean;
          quantity: number;
        }
        const plans: Plan[] = [];
        for (const line of lines) {
          const sp = s.supplierProducts.get(line.supplierProductId);
          const product = sp ? s.products.get(sp.productId) : undefined;
          if (!sp || !product) {
            errors.push({ lineId: line.id, code: 'quantity_unknown', field: null });
            continue;
          }
          const v = validateLine(
            {
              packCount: line.packCount,
              netWeightGrams: line.netWeightGrams,
              netUnits: line.netUnits,
              priceMicros: line.priceMicros,
              lotNumber: line.lotNumber,
              expiry: line.expiry,
              expiryKind: line.expiryKind ?? product.dlcKind,
              toBin: line.toBin,
              binId: line.binId,
              receptionDate: delivery.date.slice(0, 10),
            },
            { kind: product.kind },
          );
          for (const e of v.errors) errors.push({ lineId: line.id, code: e.code, field: e.field });
          for (const w of v.warnings)
            warnings.push({ lineId: line.id, code: w.code, field: w.field });
          if (line.binId && !s.containers.has(line.binId)) {
            errors.push({ lineId: line.id, code: 'bin_unknown', field: 'binId' });
          }
          const quantity = lineQuantity(line, sp, product);
          if (quantity === null) {
            errors.push({
              lineId: line.id,
              code: 'quantity_unknown',
              field: product.saleUnit === 'kg' ? 'netWeightGrams' : 'netUnits',
            });
            continue;
          }
          plans.push({ line, sp, product, needsInternalLot: v.needsInternalLot, quantity });
        }
        if (errors.length > 0) return { ok: false, errors, warnings };

        const drafts: EventDraft[] = [];
        /** Product owning each code of this supplier, including those claimed by this delivery. */
        const owners = new Map<string, Id>();
        for (const c of codeClaims(s))
          if (c.supplierId === delivery.supplierId && !owners.has(c.identity))
            owners.set(c.identity, c.productId);
        const codesNotRemembered: { lineId: Id; code: string; ownerProductId: Id }[] = [];
        const pricedNow = new Map<Id, number>();
        const stocked: { lineId: Id; lotId: Id }[] = [];
        /** Unit cost proposed on in this delivery, per product. */
        const proposedNow = new Map<Id, number>();

        for (const { line, sp, product, needsInternalLot, quantity } of plans) {
          const lotId = makeId();
          stocked.push({ lineId: line.id, lotId });
          const explicit = (line.lotNumber ?? '').trim();
          const internal = needsInternalLot || explicit === '';
          const lotNumber = internal
            ? internalLotId({
                date: delivery.date,
                supplierCode: supplier?.name ?? 'NA',
                productCode: product.name,
              })
            : explicit;
          drafts.push({
            type: 'lot.created',
            actor,
            payload: {
              lot: {
                id: lotId,
                productId: product.id,
                supplierProductId: sp.id,
                lotNumber,
                internal,
                expiry: line.expiry,
                expiryKind: line.expiryKind ?? product.dlcKind,
                origin:
                  line.origin ?? s.lastOriginByProduct.get(product.id) ?? product.defaultOrigin,
                receivedAt: delivery.date,
                deliveryId,
              },
            },
          });
          drafts.push({
            type: 'stock.moved',
            actor,
            payload: {
              lotId,
              productId: product.id,
              quantity: quantity as never,
              reason: 'reception',
              refId: deliveryId,
            },
          });
          if (line.toBin && line.binId) {
            drafts.push({
              type: 'container.filled',
              actor,
              payload: {
                fill: {
                  id: makeId(),
                  containerId: line.binId,
                  lotId,
                  filledAt: clock(),
                  quantityGrams: quantity as never,
                },
              },
            });
          }
          if (line.scannedCode) {
            const key = aliasKey(decodeScan(line.scannedCode));
            const owner = key ? owners.get(key.key) : undefined;
            if (key && owner === undefined) {
              owners.set(key.key, product.id);
              drafts.push({
                type: 'code_alias.created',
                actor,
                payload: { alias: aliasFor(key, sp.id) },
              });
            } else if (key && owner !== undefined && owner !== product.id) {
              codesNotRemembered.push({ lineId: line.id, code: key.key, ownerProductId: owner });
            }
          }
          const currentPrice = pricedNow.get(sp.id) ?? sp.purchasePriceHtMicros;
          if (line.priceMicros !== currentPrice) {
            pricedNow.set(sp.id, line.priceMicros);
            drafts.push({
              type: 'supplier_product.price_updated',
              actor,
              payload: {
                supplierProductId: sp.id,
                purchasePriceHtMicros: line.priceMicros,
                previousMicros: micros(currentPrice),
                deliveryId,
              },
            });
          }
          const proposal = proposeFor(
            s,
            delivery.supplierId,
            deliveryId,
            product,
            line,
            quantity,
            proposedNow,
          );
          if (proposal) drafts.push(proposal);
          drafts.push({
            type: 'label.queued',
            actor,
            payload: {
              job: {
                id: makeId(),
                templateId: DEFAULT_SHELF_TEMPLATE,
                productId: product.id,
                priceSnapshotId: s.latestSnapshotByProduct.get(product.id) ?? NO_SNAPSHOT,
                lotId,
                status: 'queued',
                kind: 'shelf',
                copies: 1,
              },
            },
          });
        }
        drafts.push({
          type: 'delivery.validated',
          actor,
          payload: { deliveryId, lines: stocked },
        });
        const events = await emit(drafts);
        try {
          // The delivery is final; a grid failure never undoes it (the nightly recompute catches up).
          await emit([gridDraft(s, clock(), 'delivery', actor)]);
        } catch {
          // ignored on purpose
        }
        return { ok: true, events, warnings, codesNotRemembered };
      });
    },

    // ---- bins ----
    createContainer(input: CreateContainerInput): Promise<Container> {
      return command(async (s) => {
        const code = nonEmpty(input.code, 'code');
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(code)) bad('code must match [A-Za-z0-9_-]{1,64}');
        for (const c of s.containers.values()) {
          if (c.container.qrCode === code) {
            throw new KiloError('bin_code_taken', `bin code ${code} already exists`);
          }
        }
        const container: Container = {
          id: makeId(),
          qrCode: code,
          productId: null,
          label: input.label?.trim() || null,
          tareGrams: optInt(input.tareGrams, 'tareGrams') as Container['tareGrams'],
        };
        await emit([{ type: 'container.created', actor, payload: { container } }]);
        return container;
      });
    },

    /** A new fill with a different lot closes the previous lot of the bin (state `lotClosedAt`). */
    fillContainer(input: { containerId: Id; lotId: Id; qty: number }): Promise<KiloEvent> {
      return command(async (s) => {
        needSettings(s, 'receive'); // receiver or manager
        const c = s.containers.get(input.containerId);
        if (!c) throw new KiloError('not_found', `container ${input.containerId}`);
        const lot = s.lots.get(input.lotId);
        if (!lot) throw new KiloError('not_found', `lot ${input.lotId}`);
        const qty = posInt(input.qty, 'qty');
        const refill = labelDraftForRefill(s, lot.productId, lot.id, actor, makeId);
        const [e] = await emit([
          {
            type: 'container.filled',
            actor,
            payload: {
              fill: {
                id: makeId(),
                containerId: c.container.id,
                lotId: lot.id,
                filledAt: clock(),
                quantityGrams: qty as never,
              },
            },
          },
          ...(refill ? [refill] : []),
        ]);
        return e!;
      });
    },

    // ---- stock ----
    recordLoss(input: RecordLossInput): Promise<KiloEvent> {
      return command(async (s) => {
        const lot = s.lots.get(input.lotId);
        if (!lot) throw new KiloError('not_found', `lot ${input.lotId}`);
        const qty = posInt(input.qty, 'qty');
        const reason = nonEmpty(input.reason, 'reason');
        if ((s.stockByLot.get(lot.id) ?? 0) < qty)
          throw new KiloError('insufficient_stock', `lot ${lot.id}`);
        const [e] = await emit([
          {
            type: 'stock.moved',
            actor,
            payload: {
              lotId: lot.id,
              productId: lot.productId,
              quantity: -qty as never,
              reason: 'loss',
              refId: null,
              note: reason,
            },
          },
        ]);
        return e!;
      });
    },

    /**
     * Counted quantity versus book stock; emits the signed difference. With a `lotId` the
     * lot is adjusted. Without, the product total is: a shortfall is taken from lots in
     * earliest-expiry order, a surplus goes to the most recently received lot.
     * Returns no event when the count matches.
     */
    recordInventory(input: RecordInventoryInput): Promise<KiloEvent[]> {
      return command(async (s) => {
        const product = s.products.get(input.productId);
        if (!product) throw new KiloError('not_found', `product ${input.productId}`);
        if (!Number.isSafeInteger(input.countedQty) || input.countedQty < 0)
          bad('countedQty must be a non-negative integer');
        const move = (lotId: Id, diff: number): EventDraft => ({
          type: 'stock.moved',
          actor,
          payload: {
            lotId,
            productId: product.id,
            quantity: diff as never,
            reason: 'inventory',
            refId: null,
          },
        });
        const drafts: EventDraft[] = [];
        if (input.lotId) {
          const lot = s.lots.get(input.lotId);
          if (!lot || lot.productId !== product.id)
            throw new KiloError('not_found', `lot ${input.lotId}`);
          const diff = input.countedQty - (s.stockByLot.get(lot.id) ?? 0);
          if (diff !== 0) drafts.push(move(lot.id, diff));
        } else {
          const lots = [...s.lots.values()].filter((l) => l.productId === product.id);
          if (lots.length === 0)
            throw new KiloError('no_stock', `product ${product.id} has no lot`);
          let diff = input.countedQty - lots.reduce((n, l) => n + (s.stockByLot.get(l.id) ?? 0), 0);
          if (diff > 0) {
            const latest = [...lots].sort((a, b) =>
              a.receivedAt < b.receivedAt ? 1 : a.receivedAt > b.receivedAt ? -1 : 0,
            )[0]!;
            drafts.push(move(latest.id, diff));
          } else if (diff < 0) {
            const fefo = [...lots].sort((a, b) =>
              (a.expiry ?? '9999') < (b.expiry ?? '9999')
                ? -1
                : (a.expiry ?? '9999') > (b.expiry ?? '9999')
                  ? 1
                  : a.receivedAt < b.receivedAt
                    ? -1
                    : 1,
            );
            for (const l of fefo) {
              if (diff === 0) break;
              const have = s.stockByLot.get(l.id) ?? 0;
              if (have <= 0) continue;
              const take = Math.min(have, -diff);
              drafts.push(move(l.id, -take));
              diff += take;
            }
            if (diff < 0) drafts.push(move(fefo[fefo.length - 1]!.id, diff));
          }
        }
        return drafts.length === 0 ? [] : emit(drafts);
      });
    },
  };

  const pure = () =>
    createQueries(state, { deviceId: config.deviceId ?? store.deviceId ?? 'local', now: clock });
  const queries = new Proxy({} as AsyncOf<KiloQueries>, {
    get(_t, name: string) {
      return (...args: unknown[]) =>
        exclusive(async () => {
          await sync();
          const q = pure() as unknown as Record<string, (...a: unknown[]) => unknown>;
          const fn = q[name];
          if (typeof fn !== 'function') throw new TypeError(`unknown query ${name}`);
          return fn(...args);
        });
    },
  });

  const deviceId = config.deviceId ?? store.deviceId ?? 'local';
  const pos = createPosCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
    ...(config.signer ? { signer: config.signer } : {}),
  });

  const closure = createClosureCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
    ...(config.signer ? { signer: config.signer } : {}),
  });

  const fiscal = createFiscalCommands({
    command,
    store,
    ...(config.auditVerifier ? { makeVerifier: config.auditVerifier } : {}),
    emit,
    actor,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
    softwareVersion,
    deviceId,
    registerCsv: (s, filter) => createQueries(s, { deviceId, now: clock }).registerCsv(filter),
  });

  const price = createPriceCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
  });

  const storefront = createStorefrontCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
  });

  const orders = createOrderCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
  });

  const imports = createImportCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
  });

  const salesHistory = createSalesCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
  });

  const labels = createLabelCommands({
    command,
    emit,
    store,
    makeId,
    actor,
    clock,
    deviceId,
    role: (s) => config.role ?? s.users.get(actor)?.role ?? null,
  });

  return {
    ...commands,
    ...pos,
    ...closure,
    ...fiscal,
    ...price,
    ...storefront,
    ...orders,
    ...labels,
    ...imports,
    ...salesHistory,
    /** Passthrough to the store: notified after local appends and remote imports. */
    subscribe: (listener: Parameters<typeof store.subscribe>[0]): (() => void) =>
      store.subscribe(listener),
    /** Read model queries, always evaluated on the up-to-date state. */
    queries,
    /** Cache the projection now (call before signing out so the next sign-in starts warm). */
    persistProjection: (): Promise<void> => exclusive(async () => (await sync(), persist())),
    /** Catches up with the store and returns the projection (read only by convention). */
    async state(): Promise<KiloState> {
      return exclusive(sync);
    },
  };
}

export type Kilo = ReturnType<typeof createKilo>;
