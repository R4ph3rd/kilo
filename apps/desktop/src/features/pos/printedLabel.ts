import type { Kilo } from '@kilo/db';
import type { PrintedLabel } from './model';

/**
 * Finds the print record of a scanned weighed label by its EAN-13 (first print wins, as the till
 * does). The record gives the printed net weight and price; it is read locally, never the network.
 */
export async function findPrintedLabel(
  kilo: Kilo,
  ean13: string,
  productId: string,
): Promise<PrintedLabel | null> {
  const jobs = await kilo.queries.printQueue({ status: 'printed' });
  for (const job of jobs) {
    if (job.kind !== 'weighed' || job.productId !== productId) continue;
    const records = await kilo.queries.printRecords(job.id);
    const first = records.find((r) => r.document?.ean13 === ean13);
    const doc = first?.document;
    if (doc && doc.netGrams != null && doc.priceToPayMicros != null)
      return { netGrams: doc.netGrams, priceToPayMicros: doc.priceToPayMicros };
  }
  return null;
}
