// Matching cascade. Pure: the catalogue snapshot is injected, Open Food Facts is
// requested through a `lookup` result and performed by the caller.
import type { DecodedScan } from './decode.js';

export interface MatchAlias {
  code: string;
  supplierProductId: string;
  supplierId: string;
}

export interface MatchSupplierProduct {
  id: string;
  supplierId: string;
  productId: string;
  gtin: string | null;
  packSizeGrams?: number | null;
  packSizeUnits?: number | null;
}

export interface MatchProduct {
  id: string;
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
      via: 'code' | 'gtin' | 'pack-weight';
    }
  | { step: 'choose-pack'; gtin: string; options: MatchSupplierProduct[] }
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

/** Representations under which a GTIN may be stored as an alias code. */
function gtinForms(gtin: string): string[] {
  const forms = [gtin];
  for (const len of [13, 12, 8]) {
    const cut = gtin.slice(14 - len);
    if (gtin.slice(0, 14 - len) === '0'.repeat(14 - len)) forms.push(cut);
  }
  return forms;
}

function norm14(g: string | null): string | null {
  return g && /^\d{8,14}$/.test(g) ? g.padStart(14, '0') : null;
}

export function matchScan(decoded: DecodedScan, ctx: MatchContext): MatchResult {
  if (decoded.kind === 'internal' && decoded.binId) return { step: 'bin', binId: decoded.binId };

  const spById = new Map(ctx.supplierProducts.map((sp) => [sp.id, sp]));
  const mine = ctx.aliases.filter((a) => a.supplierId === ctx.supplierId);

  // Step 1a: exact raw code alias for this supplier.
  const exact = mine.find((a) => a.code === decoded.raw);
  if (exact) {
    return {
      step: 'alias',
      supplierProductId: exact.supplierProductId,
      productId: spById.get(exact.supplierProductId)?.productId,
      via: 'code',
    };
  }

  if (decoded.kind === 'unknown' && decoded.errors.length > 0) {
    return { step: 'rejected', errors: decoded.errors };
  }

  const gtin = decoded.gtin;
  if (gtin) {
    // Step 1b: GTIN alias, or this supplier's own reference carrying the GTIN.
    const forms = new Set(gtinForms(gtin));
    const ids = new Set<string>();
    for (const a of mine) if (forms.has(a.code)) ids.add(a.supplierProductId);
    for (const sp of ctx.supplierProducts) {
      if (sp.supplierId === ctx.supplierId && norm14(sp.gtin) === gtin) ids.add(sp.id);
    }
    if (ids.size === 1) {
      const id = [...ids][0] as string;
      return {
        step: 'alias',
        supplierProductId: id,
        productId: spById.get(id)?.productId,
        via: 'gtin',
      };
    }
    if (ids.size > 1) {
      const options = [...ids]
        .map((id) => spById.get(id))
        .filter((x): x is MatchSupplierProduct => x !== undefined);
      if (decoded.netWeightGrams !== undefined) {
        const hits = options.filter((o) => o.packSizeGrams === decoded.netWeightGrams);
        if (hits.length === 1) {
          const h = hits[0] as MatchSupplierProduct;
          return {
            step: 'alias',
            supplierProductId: h.id,
            productId: h.productId,
            via: 'pack-weight',
          };
        }
      }
      if (options.length === 1) {
        const h = options[0] as MatchSupplierProduct;
        return { step: 'alias', supplierProductId: h.id, productId: h.productId, via: 'gtin' };
      }
      return { step: 'choose-pack', gtin, options };
    }

    // Step 2: same GTIN at another supplier.
    const productIds = new Set(ctx.products.map((p) => p.id));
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
