import type { Kilo } from '@kilo/db';
import { t } from '../../i18n';
import { fmtQty } from '../../lib/format';

export interface WeighableLot {
  productId: string;
  lotId: string;
  label: string;
}

/** Lots with stock of the products sold by weight: the ones a shelf or repack label can name. */
export async function readWeighableLots(kilo: Kilo): Promise<WeighableLot[]> {
  const stock = await kilo.queries.stockByProduct();
  return stock
    .filter((p) => p.saleUnit === 'kg')
    .flatMap((p) =>
      p.lots
        .filter((l) => l.quantity > 0)
        .map((l) => ({
          productId: p.productId,
          lotId: l.lotId,
          label: t('labels.lot.option', {
            product: p.productName,
            lot: l.lotNumber,
            qty: fmtQty(l.quantity, 'kg'),
          }),
        })),
    );
}
