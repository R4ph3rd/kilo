// Module 3 commands: margin rules, approach rate, and the "prices to validate" queue.
// The system never applies a price alone: only these manager commands write `price.validated`.
import { bps, micros, type Id, type PriceRuleLevel, type PriceSnapshot } from '@kilo/core';
import { can, type Action } from '../users/roles.js';
import { KiloError } from './errors.js';
import { labelDraftsForPrice } from './label-queue.js';
import type { PosDeps } from './pos-commands.js';
import { approachKey, floorMinimum, proposalStatus } from './pricing.js';
import type { KiloState } from './state.js';

const MICROS_PER_CENT = 10_000;

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}

export interface SetPriceRuleInput {
  level: PriceRuleLevel;
  /** Product id (level product), category name (level category), omitted for the store level. */
  targetId?: string | null;
  /** bps of the selling price excl. VAT, in [0, 10000). */
  targetMarginBps: number;
  floorMarginBps: number;
  /** 50 000 (0.05 EUR) or 100 000 (0.10 EUR); omitted to inherit. */
  stepMicros?: number | null;
}

/**
 * Throws `below_floor` when `priceTtc` is under the floor price for this cost. Nothing is checked
 * when no cost is known (a manual price on a product never received has no floor to compare to).
 */
export function assertAboveFloor(
  s: KiloState,
  productId: Id,
  costMicros: number,
  priceTtc: number,
): void {
  const min = floorMinimum(s, productId, costMicros);
  if (min !== null && priceTtc < min)
    throw new KiloError('below_floor', `price ${priceTtc} is under the floor ${min}`, undefined, {
      minimumMicros: min,
    });
}

export function createPriceCommands(deps: PosDeps) {
  const { command, emit, makeId, actor, clock } = deps;

  function need(s: KiloState, action: Action): void {
    const role = deps.role(s);
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  function openProposal(s: KiloState, proposalId: Id) {
    const p = s.proposals.get(proposalId);
    if (!p) throw new KiloError('not_found', `proposal ${proposalId}`);
    const st = proposalStatus(s, proposalId);
    if (st !== 'pending') throw new KiloError('proposal_closed', `proposal is ${st}`);
    return p;
  }

  return {
    /** Manager only. Appends `price_rule.set`; the latest write per level and target wins. */
    savePriceRule(input: SetPriceRuleInput): Promise<void> {
      return command(async (s) => {
        need(s, 'settings');
        const level = input.level;
        if (level !== 'product' && level !== 'category' && level !== 'store')
          bad('level must be product, category or store');
        const rate = (v: unknown, name: string): number => {
          if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v >= 10_000)
            bad(`${name} must be an integer in [0, 10000)`);
          return v;
        };
        const target = rate(input.targetMarginBps, 'targetMarginBps');
        const floor = rate(input.floorMarginBps, 'floorMarginBps');
        if (floor > target) bad('floorMarginBps must not exceed targetMarginBps');
        const step = input.stepMicros ?? null;
        if (step !== null && step !== 50_000 && step !== 100_000)
          bad('stepMicros must be 50000 or 100000');
        let targetId: string | null = null;
        if (level === 'store') {
          if (input.targetId != null) bad('a store rule has no target');
        } else {
          if (typeof input.targetId !== 'string' || input.targetId.trim() === '')
            bad('targetId is required');
          targetId = input.targetId.trim();
          if (level === 'product') {
            if (!s.products.has(targetId)) throw new KiloError('not_found', `product ${targetId}`);
          } else if (![...s.products.values()].some((p) => p.category === targetId)) {
            throw new KiloError('not_found', `category ${targetId}`);
          }
        }
        await emit([
          {
            type: 'price_rule.set',
            actor,
            payload: {
              level,
              targetId,
              targetMarginBps: bps(target),
              floorMarginBps: bps(floor),
              ...(step !== null ? { stepMicros: micros(step) } : {}),
            },
          },
        ]);
      });
    },

    /** Manager only. Approach costs rate of a supplier in bps (settings key `approach:<id>`). */
    saveApproachRate(supplierId: Id, rateBps: number): Promise<void> {
      return command(async (s) => {
        need(s, 'settings');
        if (!s.suppliers.has(supplierId))
          throw new KiloError('not_found', `supplier ${supplierId}`);
        if (!Number.isSafeInteger(rateBps) || rateBps < 0 || rateBps > 10_000)
          bad('rateBps must be an integer in [0, 10000]');
        const key = approachKey(supplierId);
        if ((s.settings.get(key) ?? 0) === rateBps) return;
        await emit([{ type: 'settings.changed', actor, payload: { key, value: rateBps } }]);
      });
    },

    /** Manager only. Validates the proposed price as is (floor still checked). */
    acceptProposal(proposalId: Id): Promise<PriceSnapshot> {
      return command(async (s) => {
        need(s, 'price.validate');
        const p = openProposal(s, proposalId);
        assertAboveFloor(s, p.productId, p.costMicros, p.priceTtcMicros);
        const snapshotId = makeId();
        await emit([
          {
            type: 'price.validated',
            actor,
            payload: { proposalId, snapshotId, productId: p.productId, validFrom: clock() },
          },
          ...labelDraftsForPrice(s, p.productId, snapshotId, actor, makeId),
        ]);
        return s.snapshots.get(snapshotId) as PriceSnapshot;
      });
    },

    /**
     * Manager only. Validates another price: a new proposal (origin `adjusted`, same cost) then
     * its validation. Under the floor: `KiloError('below_floor')` with `data.minimumMicros`.
     */
    adjustProposal(proposalId: Id, priceTtcMicros: number): Promise<PriceSnapshot> {
      return command(async (s) => {
        need(s, 'price.validate');
        if (!Number.isSafeInteger(priceTtcMicros) || priceTtcMicros <= 0)
          bad('priceTtcMicros must be a positive integer');
        if (priceTtcMicros % MICROS_PER_CENT !== 0) bad('priceTtcMicros must be in whole cents');
        const p = openProposal(s, proposalId);
        assertAboveFloor(s, p.productId, p.costMicros, priceTtcMicros);
        const newId = makeId();
        const snapshotId = makeId();
        await emit([
          {
            type: 'price.proposed',
            actor,
            payload: {
              proposalId: newId,
              productId: p.productId,
              costMicros: p.costMicros,
              priceTtcMicros: micros(priceTtcMicros),
              unitPriceMicros: micros(priceTtcMicros),
              origin: 'adjusted',
              deliveryId: p.deliveryId ?? null,
              adjustsProposalId: proposalId,
            },
          },
          {
            type: 'price.validated',
            actor,
            payload: {
              proposalId: newId,
              snapshotId,
              productId: p.productId,
              validFrom: clock(),
            },
          },
          ...labelDraftsForPrice(s, p.productId, snapshotId, actor, makeId),
        ]);
        return s.snapshots.get(snapshotId) as PriceSnapshot;
      });
    },

    /** Manager only. Writes `price.rejected`; a further cost change above 3 % proposes again. */
    ignoreProposal(proposalId: Id, reason: string | null = null): Promise<void> {
      return command(async (s) => {
        need(s, 'price.validate');
        if (reason !== null && (typeof reason !== 'string' || reason.length > 500))
          bad('reason must be a string of at most 500 characters');
        openProposal(s, proposalId);
        await emit([
          {
            type: 'price.rejected',
            actor,
            payload: { proposalId, reason: reason?.trim() ? reason.trim() : null },
          },
        ]);
      });
    },
  };
}
