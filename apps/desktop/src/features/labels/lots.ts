import type { Kilo } from '@kilo/db';
import { t } from '../../i18n';
import { fmtQty } from '../../lib/format';

export interface WeighableLot {
  productId: string;
  lotId: string;
  productName: string;
  label: string;
  /** Current unit price, or null while the product has no validated price. */
  pricePerKgMicros: number | null;
  vatBps: number;
}

/** Lots with stock of the products sold by weight: the ones a shelf or repack label can name. */
export async function readWeighableLots(kilo: Kilo): Promise<WeighableLot[]> {
  const stock = await kilo.queries.stockByProduct();
  const catalogue = await kilo.queries.catalogue();
  return stock
    .filter((p) => p.saleUnit === 'kg')
    .flatMap((p) =>
      p.lots
        .filter((l) => l.quantity > 0)
        .map((l) => {
          const item = catalogue.find((c) => c.product.id === p.productId);
          return {
            productId: p.productId,
            productName: p.productName,
            pricePerKgMicros: item?.price?.unitPriceMicros ?? null,
            vatBps: item?.product.vatBps ?? 0,
            lotId: l.lotId,
            label: t('labels.lot.option', {
              product: p.productName,
              lot: l.lotNumber,
              qty: fmtQty(l.quantity, 'kg'),
            }),
          };
        }),
    );
}
