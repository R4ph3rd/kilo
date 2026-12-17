import type { Kilo } from '@kilo/db';
import { useServices, useKiloQuery } from '../../app/services';
import type { MarginBasis } from './margin';
import { imageUrl, serverBase } from './serverLinks';

/** Cost, price, VAT, target margin and step of every product, from the till's own projection. */
export async function marginBasisOf(k: Kilo): Promise<Map<string, MarginBasis>> {
  const out = new Map<string, MarginBasis>();
  for (const item of await k.queries.catalogue()) {
    const p = item.product;
    const rule = await k.queries.effectiveRule(p.id);
    out.set(p.id, {
      productId: p.id,
      name: p.name,
      saleUnit: p.saleUnit,
      vatBps: p.vatBps,
      costMicros: item.price?.costMicros ?? 0,
      unitPriceMicros: item.price?.unitPriceMicros ?? null,
      targetMarginBps: rule?.targetMarginBps ?? 0,
      stepMicros: rule?.stepMicros ?? 50_000,
    });
  }
  return out;
}

/** Everything the four tabs read; each part re-reads after every event. */
export function useStorefrontData() {
  const products = useKiloQuery(async (k) => k.queries.storefrontProducts());
  const view = useKiloQuery(async (k) => k.queries.storefront());
  const basis = useKiloQuery(async (k) => marginBasisOf(k));
  const { syncSettings } = useServices();
  const base = serverBase(syncSettings);
  return {
    products,
    view,
    basis,
    base,
    token: syncSettings.token,
    imageSrc: (id: string | undefined) => imageUrl(base, id),
  };
}
