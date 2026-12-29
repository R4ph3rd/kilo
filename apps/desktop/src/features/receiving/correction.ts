import { aliasKey, decodeScan, type Product, type SupplierProduct } from '@kilo/core';
import { KiloError, type Kilo } from '@kilo/db';

export interface NewReference {
  packSizeGrams: number | null;
  packSizeUnits: number | null;
  purchasePriceHtMicros: number;
}

export type CorrectionTarget = { supplierProductId: string } | { newReference: NewReference };

/**
 * Gives a code to another product of the delivery supplier. A code nobody holds yet (a match on
 * the article code or a weighed suggestion) is linked instead of moved.
 */
export async function correctCode(
  kilo: Kilo,
  input: { raw: string; supplierId: string; productId: string } & CorrectionTarget,
): Promise<SupplierProduct> {
  try {
    return (await kilo.reassignCode(input)).supplierProduct;
  } catch (e) {
    if (!(e instanceof KiloError)) throw e;
    if (e.code === 'code_unknown') return (await kilo.linkCode(input)).supplierProduct;
    if (e.code === 'code_same_owner' && 'supplierProductId' in input) {
      const s = await kilo.state();
      return s.supplierProducts.get(input.supplierProductId)!;
    }
    throw e;
  }
}

const keyOf = (raw: string | null | undefined) =>
  raw ? (aliasKey(decodeScan(raw))?.key ?? raw) : null;

/**
 * Moves the open lines of a delivery that carry this code from the wrong reference to the right
 * one. Lot and date stay; quantity, price and origin are those of the right product. Returns the
 * new line ids, for the receiver to check.
 */
export async function moveLines(
  kilo: Kilo,
  input: {
    deliveryId: string;
    raw: string;
    lineId: string;
    fromSupplierProductId: string;
    product: Product;
    supplierProduct: SupplierProduct;
  },
): Promise<string[]> {
  const { deliveryId, product, supplierProduct: sp } = input;
  const s = await kilo.state();
  const key = keyOf(input.raw);
  const lines = s
    .activeLines(deliveryId)
    .filter(
      (l) =>
        l.id === input.lineId ||
        (l.supplierProductId === input.fromSupplierProductId && keyOf(l.scannedCode) === key),
    );
  const weight = decodeScan(input.raw).netWeightGrams;
  const ids: string[] = [];
  for (const l of lines) {
    if (l.supplierProductId === sp.id) continue;
    const line = await kilo.updateDraftLine(deliveryId, l.id, {
      supplierProductId: sp.id,
      priceMicros: sp.purchasePriceHtMicros,
      netWeightGrams: product.saleUnit === 'kg' && weight ? weight * l.packCount : null,
      netUnits: null,
      origin: s.lastOriginByProduct.get(product.id) ?? product.defaultOrigin ?? null,
      toBin: false,
      binId: null,
    });
    ids.push(line.id);
  }
  return ids;
}
