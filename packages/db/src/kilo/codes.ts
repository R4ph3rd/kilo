// Who owns a supplier code, a reference GTIN or an item code. Derived from the projection; the
// winner depends only on data carried by the events (time, then event id), so every device
// agrees whatever the arrival order. Nothing here writes an event.
import {
  claimBefore,
  codeIdentity,
  effectiveHolds,
  type Claim,
  type CodeHold,
  type Id,
  type SupplierProduct,
} from '@kilo/core';
import type { KiloState } from './state.js';

export interface CodeOwner {
  productId: Id;
  /** Null for an item code, which belongs to the product itself. */
  supplierProductId: Id | null;
}

/** A code claimed twice, normally by two devices that were offline. */
export interface DuplicateCode {
  kind: 'code' | 'item_code';
  /** The code identity (GTIN-14, exact text) or the item code. */
  code: string;
  /** Null for an item code. */
  supplierId: Id | null;
  /** What every device resolves the code to. */
  winner: CodeOwner;
  others: CodeOwner[];
}

export interface CodeClaim extends CodeHold {
  supplierProductId: Id;
  /** Set for an alias or a reassignment (its event id), null for a reference GTIN. */
  aliasId: Id | null;
}

const NEVER: Claim = { at: '', eventId: '' };

const identities = new WeakMap<object, string>();
function identityOf(holder: object, code: string): string {
  let id = identities.get(holder);
  if (id === undefined) identities.set(holder, (id = codeIdentity(code)));
  return id;
}

const order = (a: CodeClaim, b: CodeClaim): number =>
  claimBefore(a.claim, b.claim) ? -1 : claimBefore(b.claim, a.claim) ? 1 : 0;

/** Every claim on a code (reference GTINs, aliases, reassignments), earliest first. */
export function allClaims(state: KiloState): CodeClaim[] {
  const out: CodeClaim[] = [];
  const add = (identity: string, sp: SupplierProduct, claim: Claim, aliasId: Id | null) => {
    const moved = aliasId === null ? undefined : state.codeReassignments.get(aliasId);
    // A reassignment naming a reference of another supplier counts for nothing.
    if (moved && moved.supplierId !== sp.supplierId) return;
    out.push({
      identity,
      supplierId: sp.supplierId,
      productId: sp.productId,
      supplierProductId: sp.id,
      claim,
      aliasId,
      reassignment: moved !== undefined,
      ...(moved?.supersedes ? { supersedes: moved.supersedes } : {}),
    });
  };
  for (const sp of state.supplierProducts.values()) {
    if (sp.gtin) {
      add(identityOf(sp, sp.gtin), sp, state.supplierProductClaims.get(sp.id) ?? NEVER, null);
    }
  }
  for (const aliases of [state.codeAliases, state.shadowedAliases]) {
    for (const a of aliases.values()) {
      const sp = state.supplierProducts.get(a.supplierProductId);
      if (sp) add(identityOf(a, a.rawCode), sp, state.aliasClaims.get(a.id) ?? NEVER, a.id);
    }
  }
  return out.sort(order);
}

/** The claims that count: those a reassignment corrected are left out. Earliest first. */
export function codeClaims(state: KiloState): CodeClaim[] {
  return effectiveHolds(allClaims(state));
}

/** Aliases and reference GTINs a reassignment corrected: receiving no longer matches them. */
export function correctedClaims(state: KiloState): { aliases: Set<Id>; references: Set<Id> } {
  const aliases = new Set<Id>();
  const references = new Set<Id>();
  if (state.codeReassignments.size > 0) {
    const all = allClaims(state);
    const kept = new Set(effectiveHolds(all));
    for (const c of all) {
      if (kept.has(c)) continue;
      if (c.aliasId) aliases.add(c.aliasId);
      else references.add(c.supplierProductId);
    }
  }
  return { aliases, references };
}

function groupBy(claims: CodeClaim[], key: (c: CodeClaim) => string): Map<string, CodeClaim[]> {
  const out = new Map<string, CodeClaim[]>();
  for (const c of claims) {
    const k = key(c);
    const group = out.get(k);
    if (group) group.push(c);
    else out.set(k, [c]);
  }
  return out;
}

/** The claim that owns a code at one supplier (same winner as the matching cascade). */
export function codeOwner(state: KiloState, supplierId: Id, identity: string): CodeClaim | null {
  return (
    codeClaims(state).find((c) => c.supplierId === supplierId && c.identity === identity) ?? null
  );
}

/**
 * Makes the two maps the till reads agree with the winner: a losing alias is set aside (kept,
 * still matched in receiving) and the winning reference is iterated after the losing ones.
 */
export function settleCodes(state: KiloState): void {
  const claims = allClaims(state);
  const shadowed = new Set<Id>();
  for (const group of groupBy(claims, (c) => c.identity).values()) {
    // The till has one map for all suppliers: the latest reassignment, else the earliest claim.
    const moved = effectiveHolds(group).filter((c) => c.reassignment);
    const winner = (moved[moved.length - 1] ?? group[0]!).productId;
    if (group.every((c) => c.productId === winner)) continue;
    for (const c of group) if (c.aliasId && c.productId !== winner) shadowed.add(c.aliasId);
    const refs = group.filter((c) => !c.aliasId);
    for (const c of [
      ...refs.filter((r) => r.productId !== winner),
      ...refs.filter((r) => r.productId === winner),
    ]) {
      const sp = state.supplierProducts.get(c.supplierProductId)!;
      state.supplierProducts.delete(sp.id);
      state.supplierProducts.set(sp.id, sp);
    }
  }
  for (const [id, alias] of state.shadowedAliases) {
    if (shadowed.has(id)) continue;
    state.shadowedAliases.delete(id);
    state.codeAliases.set(id, alias);
  }
  for (const id of shadowed) {
    const alias = state.codeAliases.get(id);
    if (!alias) continue;
    state.codeAliases.delete(id);
    state.shadowedAliases.set(id, alias);
  }
}

export function duplicateCodes(state: KiloState): DuplicateCode[] {
  const out: DuplicateCode[] = [];
  const supplierCode = (c: CodeClaim) => `${c.supplierId}\u0000${c.identity}`;
  for (let group of groupBy(allClaims(state), supplierCode).values()) {
    // A reassignment settles a conflict; only another product claiming the code later reopens it.
    const moved = effectiveHolds(group).find((c) => c.reassignment);
    if (moved) {
      const later = group.filter(
        (c) =>
          !c.reassignment &&
          c.productId !== moved.productId &&
          claimBefore(moved.claim, c.claim) &&
          !moved.supersedes?.includes(c.claim.eventId),
      );
      if (later.length === 0) continue;
      group = [moved, ...later];
    }
    const byReference = new Map<Id, CodeClaim>();
    for (const c of group)
      if (!byReference.has(c.supplierProductId)) byReference.set(c.supplierProductId, c);
    const refs = [...byReference.values()];
    const packs = new Set(
      refs.map((c) => {
        const sp = state.supplierProducts.get(c.supplierProductId)!;
        return `${sp.packSizeGrams ?? ''}|${sp.packSizeUnits ?? ''}`;
      }),
    );
    // Two pack sizes of one product may share a code: that is not a conflict.
    if (new Set(refs.map((c) => c.productId)).size === 1 && packs.size === refs.length) continue;
    const [winner, ...others] = refs.map((c) => ({
      productId: c.productId,
      supplierProductId: c.supplierProductId,
    }));
    out.push({
      kind: 'code',
      code: group[0]!.identity,
      supplierId: group[0]!.supplierId,
      winner: winner!,
      others,
    });
  }
  for (const [code, claims] of state.itemCodeClaims) {
    if (claims.size < 2) continue;
    const [winner, ...others] = [...claims.keys()]
      .sort((a, b) => (claimBefore(claims.get(a)!, claims.get(b)!) ? -1 : 1))
      .map((productId) => ({ productId, supplierProductId: null }));
    out.push({ kind: 'item_code', code, supplierId: null, winner: winner!, others });
  }
  const key = (d: DuplicateCode) => `${d.kind}|${d.supplierId ?? ''}|${d.code}`;
  return out.sort((a, b) => (key(a) < key(b) ? -1 : 1));
}
