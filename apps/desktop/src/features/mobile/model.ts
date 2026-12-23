import { decodeScan } from '@kilo/core';
import type { Kilo } from '@kilo/db';

export interface MobileProduct {
  id: string;
  name: string;
  category: string;
}
export interface MobileCatalogue {
  products: MobileProduct[];
  /** GTIN (14 digits), supplier alias or raw code to product id. */
  codes: Record<string, string>;
}

const pad14 = (g: string) => g.padStart(14, '0');
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Products and the codes that identify them, from the local projection (never the network). */
export async function readMobileCatalogue(kilo: Kilo): Promise<MobileCatalogue> {
  const [items, s] = await Promise.all([kilo.queries.catalogue(), kilo.state()]);
  const codes: Record<string, string> = {};
  for (const sp of s.supplierProducts.values()) if (sp.gtin) codes[pad14(sp.gtin)] = sp.productId;
  for (const a of s.codeAliases.values()) {
    const sp = s.supplierProducts.get(a.supplierProductId);
    if (sp) codes[a.rawCode] = sp.productId;
  }
  return {
    products: items.map((i) => ({
      id: i.product.id,
      name: i.product.name,
      category: i.product.category,
    })),
    codes,
  };
}

/** Product id a scanned code designates, or null. */
export function productOfCode(cat: MobileCatalogue, raw: string): string | null {
  const direct = cat.codes[raw];
  if (direct) return direct;
  const d = decodeScan(raw);
  if (d.gtin && cat.codes[d.gtin]) return cat.codes[d.gtin] ?? null;
  if (/^\d{8,14}$/.test(raw)) return cat.codes[pad14(raw)] ?? null;
  return null;
}

export function searchProducts(cat: MobileCatalogue, text: string, max = 8): MobileProduct[] {
  const needle = fold(text.trim());
  if (needle === '') return [];
  return cat.products.filter((p) => fold(p.name).includes(needle)).slice(0, max);
}
