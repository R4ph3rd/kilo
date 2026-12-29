// Matching cascade. Pure: the catalogue snapshot is injected, Open Food Facts is
// requested through a `lookup` result and performed by the caller.
import { claimBefore, codeIdentity, weighedKeyOf, type Claim } from './codes.js';
import { aliasKey, type DecodedScan } from './decode.js';
import type { SaleUnit } from '../types/entities.js';

export interface MatchAlias {
  code: string;
  supplierProductId: string;
  supplierId: string;
  /** Event that created the alias. Decides between two products that claim one code. */
  claim?: Claim;
  /** A correction: also decides what other suppliers are offered for the same GTIN. */
  reassigned?: true;
}

export interface MatchSupplierProduct {
  id: string;
  supplierId: string;
  productId: string;
  gtin: string | null;
  packSizeGrams?: number | null;
  packSizeUnits?: number | null;
  /** The supplier's own article code. */
  supplierCode?: string | null;
  /** Event that created the reference. */
  claim?: Claim;
}

export interface MatchProduct {
  id: string;
  /** Needed for weighed in-store codes: only products sold by weight are suggested. */
  saleUnit?: SaleUnit;
}

export interface MatchContext {
  supplierId: string;
  aliases: readonly MatchAlias[];
  supplierProducts: readonly MatchSupplierProduct[];
  products: readonly MatchProduct[];
}

export type MatchResult =
  | {
      step: 'alias';
      supplierProductId: string;
      productId?: string;
      via: 'code' | 'gtin' | 'pack-weight' | 'supplier-code' | 'weighed';
      /** The match is a suggestion (weighed item part, or a code claimed by two products). */
      requiresConfirmation?: true;
    }
  | {
      /** Several references fit: the person chooses. `options` may span several products. */
      step: 'choose-pack';
      gtin?: string;
      options: MatchSupplierProduct[];
      via?: 'supplier-code' | 'weighed';
      requiresConfirmation?: true;
    }
  | {
      step: 'gtin-other-supplier';
      gtin: string;
      productId: string;
      sourceSupplierProductIds: string[];
      requiresConfirmation: true;
    }
  | { step: 'lookup'; gtin: string }
  | { step: 'create'; code: string; gtin?: string }
  | { step: 'bin'; binId: string }
  | { step: 'rejected'; errors: string[] };

function norm14(g: string | null): string | null {
  return g && /^\d{8,14}$/.test(g) ? g.padStart(14, '0') : null;
}

/** Deterministic display order: pack size, then id. */
function byPack(a: MatchSupplierProduct, b: MatchSupplierProduct): number {
  const size = (o: MatchSupplierProduct) => o.packSizeGrams ?? o.packSizeUnits ?? 0;
  return size(a) - size(b) || (a.id < b.id ? -1 : 1);
}

interface Candidate {
  supplierProductId: string;
  claim: Claim | undefined;
  /** An alias stored exactly as the scanned text. */
  exact: boolean;
}

function earliest(cands: readonly Candidate[]): Claim | undefined {
  let best: Claim | undefined;
  for (const c of cands) {
    if (c.claim && (!best || claimBefore(c.claim, best))) best = c.claim;
  }
  return best;
}

/**
 * Resolves the references that hold the scanned code. Two products may only hold one code after
 * two offline devices created it: the earliest claim wins on every device and the result asks
 * for confirmation. Identical references (same product, same pack) collapse the same way.
 */
function resolve(
  cands: readonly Candidate[],
  decoded: DecodedScan,
  spById: ReadonlyMap<string, MatchSupplierProduct>,
): MatchResult {
  const productOf = (c: Candidate) => spById.get(c.supplierProductId)?.productId;
  let kept = [...cands];
  let conflict = false;
  if (new Set(kept.map(productOf)).size > 1) {
    const best = earliest(kept);
    const winner = best && kept.find((c) => c.claim === best);
    if (winner) {
      conflict = true;
      kept = kept.filter((c) => productOf(c) === productOf(winner));
    }
  }

  // Identical references, told apart by nothing a person could see: keep the earliest.
  const twins = new Map<string, Candidate[]>();
  for (const c of kept) {
    const sp = spById.get(c.supplierProductId);
    const k =
      sp && c.claim
        ? `${sp.productId}|${sp.packSizeGrams ?? ''}|${sp.packSizeUnits ?? ''}`
        : c.supplierProductId;
    twins.set(k, [...(twins.get(k) ?? []), c]);
  }
  kept = [...twins.values()].flatMap((group) => {
    const best = earliest(group);
    if (!best) return group;
    const id = group.find((c) => c.claim === best)!.supplierProductId;
    return group.filter((c) => c.supplierProductId === id);
  });

  const hit = (id: string, via: 'code' | 'gtin' | 'pack-weight'): MatchResult => ({
    step: 'alias',
    supplierProductId: id,
    productId: spById.get(id)?.productId,
    via,
    ...(conflict ? { requiresConfirmation: true as const } : {}),
  });
  const exact = new Set(kept.filter((c) => c.exact).map((c) => c.supplierProductId));
  if (exact.size === 1) return hit([...exact][0]!, 'code');
  const ids = [...new Set(kept.map((c) => c.supplierProductId))];
  if (ids.length === 1) return hit(ids[0]!, decoded.gtin ? 'gtin' : 'code');

  const options = ids
    .map((id) => spById.get(id))
    .filter((x): x is MatchSupplierProduct => x !== undefined)
    .sort(byPack);
  if (decoded.netWeightGrams !== undefined) {
    const hits = options.filter((o) => o.packSizeGrams === decoded.netWeightGrams);
    if (hits.length === 1) return hit(hits[0]!.id, 'pack-weight');
  }
  if (options.length === 1) return hit(options[0]!.id, decoded.gtin ? 'gtin' : 'code');
  return {
    step: 'choose-pack',
    ...(decoded.gtin ? { gtin: decoded.gtin } : {}),
    options,
    ...(conflict ? { requiresConfirmation: true as const } : {}),
  };
}

/** A single reference is a match (or a suggestion); several are a choice. */
function among(
  options: MatchSupplierProduct[],
  via: 'supplier-code' | 'weighed',
  suggestion: boolean,
): MatchResult {
  const confirm = suggestion ? { requiresConfirmation: true as const } : {};
  const only = options.length === 1 ? options[0]! : null;
  if (only) {
    return {
      step: 'alias',
      supplierProductId: only.id,
      productId: only.productId,
      via,
      ...confirm,
    };
  }
  return {
    step: 'choose-pack',
    options: [...options].sort(byPack),
    via,
    ...confirm,
  };
}

export function matchScan(decoded: DecodedScan, ctx: MatchContext): MatchResult {
  if (decoded.kind === 'internal' && decoded.binId) return { step: 'bin', binId: decoded.binId };

  const spById = new Map(ctx.supplierProducts.map((sp) => [sp.id, sp]));
  const own = ctx.supplierProducts.filter((sp) => sp.supplierId === ctx.supplierId);
  const mine = ctx.aliases.filter((a) => a.supplierId === ctx.supplierId);
  const identity = aliasKey(decoded);
  const gtin = decoded.gtin;

  // Step 1: the exact code, as an alias (also as stored raw by older versions) or as the GTIN
  // of this supplier's own reference.
  const cands: Candidate[] = [];
  for (const a of mine) {
    const exact = a.code === decoded.raw;
    if (exact || (identity && codeIdentity(a.code) === identity.key)) {
      cands.push({ supplierProductId: a.supplierProductId, claim: a.claim, exact });
    }
  }
  if (identity) {
    for (const sp of own) {
      if (sp.gtin && codeIdentity(sp.gtin) === identity.key) {
        cands.push({ supplierProductId: sp.id, claim: sp.claim, exact: false });
      }
    }
  }
  if (cands.length > 0) return resolve(cands, decoded, spById);

  // Step 1c: this supplier's article code, printed as the code itself or in AI 240 or 241.
  const texts = new Set(
    [decoded.raw, decoded.otherAis?.['240'], decoded.otherAis?.['241']]
      .map((t) => t?.trim())
      .filter((t): t is string => !!t),
  );
  const byCode = own.filter((sp) => sp.supplierCode && texts.has(sp.supplierCode.trim()));
  if (byCode.length > 0) return among(byCode, 'supplier-code', false);

  if (decoded.kind === 'unknown' && decoded.errors.length > 0) {
    return { step: 'rejected', errors: decoded.errors };
  }

  // Step 1d: a weighed in-store code unknown as such, whose item part is known. A suggestion.
  if (identity?.weighedKey) {
    const byWeight = new Set(ctx.products.filter((p) => p.saleUnit === 'kg').map((p) => p.id));
    const sameItem = new Set<string>();
    for (const a of mine) {
      if (weighedKeyOf(a.code) === identity.weighedKey) sameItem.add(a.supplierProductId);
    }
    for (const sp of own) {
      if (sp.gtin && weighedKeyOf(sp.gtin) === identity.weighedKey) sameItem.add(sp.id);
    }
    const options = own.filter((sp) => sameItem.has(sp.id) && byWeight.has(sp.productId));
    if (options.length > 0) return among(options, 'weighed', true);
  }

  if (gtin) {
    // Step 2: same GTIN at another supplier. A corrected link there comes first.
    const productIds = new Set(ctx.products.map((p) => p.id));
    let fixed: MatchAlias | undefined;
    for (const a of ctx.aliases) {
      if (!a.reassigned || a.supplierId === ctx.supplierId || a.code !== identity?.key) continue;
      if (!fixed?.claim || (a.claim && claimBefore(fixed.claim, a.claim))) fixed = a;
    }
    const corrected = fixed && spById.get(fixed.supplierProductId);
    if (corrected && productIds.has(corrected.productId)) {
      return {
        step: 'gtin-other-supplier',
        gtin,
        productId: corrected.productId,
        sourceSupplierProductIds: [corrected.id],
        requiresConfirmation: true,
      };
    }
    const others = ctx.supplierProducts.filter(
      (sp) =>
        sp.supplierId !== ctx.supplierId &&
        norm14(sp.gtin) === gtin &&
        productIds.has(sp.productId),
    );
    const first = others[0];
    if (first) {
      return {
        step: 'gtin-other-supplier',
        gtin,
        productId: first.productId,
        sourceSupplierProductIds: others
          .filter((o) => o.productId === first.productId)
          .map((o) => o.id),
        requiresConfirmation: true,
      };
    }

    // Step 3: Open Food Facts, performed by the caller.
    return { step: 'lookup', gtin };
  }

  // Step 4: minimal creation form; the scanned code becomes an alias on validation.
  return { step: 'create', code: decoded.raw };
}
