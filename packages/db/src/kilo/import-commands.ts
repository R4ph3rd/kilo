// Import and opening stock commands. FISCAL: they append catalogue, price and stock events only;
// no ticket, signature, closure or grand total is read or written.
import {
  isCalendarDate,
  type EventDraft,
  type ImportInput,
  type KiloEvent,
  type Id,
} from '@kilo/core';
import { can } from '../users/roles.js';
import { KiloError } from './errors.js';
import {
  CatalogueView,
  computeImport,
  countItems,
  openingDrafts,
  openingLotComplete,
  type ImportOptions,
  type ImportPlan,
  type OpeningLot,
  type PlanContext,
} from './import-plan.js';
import type { PosDeps } from './pos-commands.js';
import { openingKey, type KiloState } from './state.js';

export interface ApplyImportOptions {
  /** Called after each batch: entities done and to do. */
  onProgress?: (p: { done: number; total: number; events: number }) => void;
  /** Events per append. Default 500. */
  batchSize?: number;
}

export interface ApplyImportResult {
  /** False: the catalogue changed during the import. Plan again and apply: nothing is doubled. */
  complete: boolean;
  events: number;
  /** Writes done and to do, one per entity with something to write. */
  done: number;
  total: number;
}

export interface RecordOpeningStockInput {
  productId: Id;
  /** Name of the former system. */
  source: string;
  lots: OpeningLot[];
  /** Completes an entry of `openingStockToComplete()`. */
  pendingId?: Id;
}

export interface RecordOpeningStockResult {
  /** `pending`: nothing is in stock, the entry is in `openingStockToComplete()`. */
  status: 'recorded' | 'pending';
  events: KiloEvent[];
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}

export function createImportCommands(deps: PosDeps) {
  const { command, emit, makeId, actor, clock } = deps;
  const context = (): PlanContext => ({ actor, at: clock(), makeId });

  function need(s: KiloState): void {
    const role = deps.role(s);
    if (!role || !can(role, 'settings'))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot import`);
  }

  function checkSource(source: unknown): void {
    if (typeof source !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(source))
      bad('source must match [A-Za-z0-9_-]{1,40}');
  }

  return {
    /** Dry run: what `applyImport` would do. Writes nothing. Manager only. */
    planImport(input: ImportInput, options: ImportOptions = {}): Promise<ImportPlan> {
      return command(async (s) => {
        need(s);
        checkSource(input.source);
        const { items } = computeImport(s, input, options, context());
        return {
          revision: s.catalogRevision,
          input,
          options,
          items,
          counts: countItems(items),
        };
      });
    },

    /**
     * Writes a plan. Refused (`stale_plan`) when the catalogue changed since it was computed.
     * Each batch is one atomic append and sales can run between batches. After an interruption,
     * plan and apply again: what was written is recognised.
     */
    async applyImport(plan: ImportPlan, opts: ApplyImportOptions = {}): Promise<ApplyImportResult> {
      const size = opts.batchSize ?? 500;
      if (!Number.isSafeInteger(size) || size <= 0) bad('batchSize must be a positive integer');
      let revision = plan.revision;
      const ops = await command(async (s) => {
        need(s);
        checkSource(plan.input.source);
        if (s.catalogRevision !== revision)
          throw new KiloError('stale_plan', 'the catalogue changed, plan the import again');
        return computeImport(s, plan.input, plan.options, context()).ops;
      });

      let done = 0;
      let events = 0;
      while (done < ops.length) {
        const drafts: EventDraft[] = [];
        let next = done;
        while (next < ops.length && drafts.length < size) drafts.push(...ops[next++]!.drafts);
        const written = await command(async (s) => {
          if (s.catalogRevision !== revision) return false;
          await emit(drafts);
          revision = s.catalogRevision;
          return true;
        });
        if (!written) break;
        done = next;
        events += drafts.length;
        opts.onProgress?.({ done, total: ops.length, events });
        // Let the screen draw and a waiting sale run.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      return { complete: done === ops.length, events, done, total: ops.length };
    },

    /**
     * Stock taken over from a former system (`stock.moved`, reason `opening`). Refused when the
     * product already has opening stock from the same source. A packaged product without lot and
     * DLC or DDM is not stocked (invariant 9). Manager only.
     */
    recordOpeningStock(input: RecordOpeningStockInput): Promise<RecordOpeningStockResult> {
      return command(async (s) => {
        need(s);
        checkSource(input.source);
        const product = s.products.get(input.productId);
        if (!product) throw new KiloError('not_found', `product ${input.productId}`);
        if (!Array.isArray(input.lots) || input.lots.length === 0) bad('lots are required');
        for (const lot of input.lots) {
          if (!Number.isSafeInteger(lot.quantity) || lot.quantity <= 0)
            bad('quantity must be a positive integer');
          if (lot.expiry != null && !ISO_DAY.test(lot.expiry)) bad('expiry must be YYYY-MM-DD');
          if (lot.expiry != null && !isCalendarDate(lot.expiry))
            throw new KiloError('bad_expiry_date', `${lot.expiry} does not exist`);
          if (lot.expiryKind != null && !['DLC', 'DDM', 'none'].includes(lot.expiryKind))
            bad('invalid expiryKind');
        }
        const complete = input.lots.every((l) => openingLotComplete(product, l));
        const key = openingKey(product.id, input.source);
        if (input.pendingId !== undefined) {
          const p = s.openingPending.get(input.pendingId);
          if (
            !p ||
            p.productId !== product.id ||
            p.source !== input.source ||
            s.openingResolved.has(p.pendingId)
          )
            throw new KiloError('not_found', `pending opening stock ${input.pendingId}`);
          if (!complete) bad('lot number and DLC or DDM are required');
        } else if (
          s.openingStock.has(key) ||
          [...s.openingPending.values()].some((p) => openingKey(p.productId, p.source) === key)
        ) {
          throw new KiloError('already_recorded', `opening stock of ${product.id} exists`);
        }
        // A partial entry would leave some lots stocked and others not under one call.
        if (!complete && input.lots.some((l) => openingLotComplete(product, l)))
          bad('every lot needs its lot number and DLC or DDM, or none');
        const events = await emit(
          openingDrafts(
            new CatalogueView(s),
            product,
            input.source,
            input.lots,
            context(),
            undefined,
            input.pendingId,
          ),
        );
        return { status: complete ? 'recorded' : 'pending', events };
      });
    },
  };
}
