import type { DeliveryLine, Product, SupplierProduct } from '@kilo/core';

/** Quantity a delivery line puts in stock (grams or milli-units), null when nothing says. */
export function lineQuantity(
  line: DeliveryLine,
  sp: SupplierProduct,
  product: Product,
): number | null {
  return product.saleUnit === 'kg'
    ? (line.netWeightGrams ?? (sp.packSizeGrams ? sp.packSizeGrams * line.packCount : null))
    : (line.netUnits ?? (sp.packSizeUnits ? sp.packSizeUnits * line.packCount : null));
}
