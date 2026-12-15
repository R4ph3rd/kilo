import type { Kilo } from '@kilo/db';
import { seedCatalogue } from './helpers';

/** Validated delivery of two lots of the packaged product (12 pieces each pack). */
export async function seedDelivered(
  kilo: Kilo,
  expiries: [string, string] = ['2027-08-18', '2027-09-01'],
) {
  const cat = await seedCatalogue(kilo);
  const d = await kilo.openDelivery({
    supplierId: cat.supplier.id,
    number: 'BL-S',
    date: '2026-01-05',
  });
  for (const [i, expiry] of expiries.entries()) {
    await kilo.addLine(d.id, {
      supplierProductId: cat.sp.id,
      packCount: 1,
      priceMicros: 12_500_000,
      lotNumber: `LOT${i + 1}`,
      expiry,
      expiryKind: 'DLC',
      origin: 'FR',
    });
  }
  const res = await kilo.validateDelivery(d.id);
  if (!res.ok) throw new Error('seed delivery rejected');
  return cat;
}
