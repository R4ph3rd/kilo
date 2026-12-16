import type { Kilo } from '@kilo/db';
import type { PrintedLabel } from './model';

/**
 * Reads the print record of a scanned weighed label by its EAN-13 (first print wins, as the till
 * does). The record gives the printed net weight and price; it is read locally in O(1), never the
 * network.
 */
export async function findPrintedLabel(
  kilo: Kilo,
  ean13: string,
  productId: string,
): Promise<PrintedLabel | null> {
  const info = await kilo.queries.printedLabel(ean13, productId);
  return info ? { netGrams: info.netGrams, priceToPayMicros: info.priceToPayMicros } : null;
}
