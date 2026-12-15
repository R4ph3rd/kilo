import { type EffectiveRule, type Product, type Supplier } from '@kilo/core';
import { type Kilo, type ProposalView } from '@kilo/db';

export interface RuleRow {
  level: 'store' | 'category' | 'product';
  targetId: string | null;
  targetMarginBps: number;
  floorMarginBps: number;
  stepMicros: number | null;
}

export interface PricingData {
  products: Product[];
  suppliers: Supplier[];
  /** First supplier of each product (from the supplier catalogue). */
  supplierOf: Record<string, string>;
  /** Approach rate per supplier, bps. */
  approach: Record<string, number>;
  rules: RuleRow[];
  effective: Record<string, EffectiveRule>;
  categories: string[];
  pending: ProposalView[];
}

export async function readPricing(kilo: Kilo): Promise<PricingData> {
  const s = await kilo.state();
  const products = [...s.products.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const suppliers = [...s.suppliers.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const supplierOf: Record<string, string> = {};
  for (const sp of s.supplierProducts.values()) supplierOf[sp.productId] ??= sp.supplierId;
  const approach: Record<string, number> = {};
  for (const sup of suppliers) approach[sup.id] = await kilo.queries.approachRate(sup.id);
  const effective: Record<string, EffectiveRule> = {};
  for (const p of products) {
    const e = await kilo.queries.effectiveRule(p.id);
    if (e) effective[p.id] = e;
  }
  const rules: RuleRow[] = [...s.priceRules.values()].map((r) => ({
    level: r.level,
    targetId: r.targetId,
    targetMarginBps: r.targetMarginBps,
    floorMarginBps: r.floorMarginBps,
    stepMicros: r.stepMicros,
  }));
  const categories = [...new Set(products.map((p) => p.category))].sort((a, b) =>
    a.localeCompare(b, 'fr'),
  );
  return {
    products,
    suppliers,
    supplierOf,
    approach,
    rules,
    effective,
    categories,
    pending: await kilo.queries.pendingProposals(),
  };
}

/** 3000 -> `30`, 550 -> `5,5`, 1234 -> `12,34` (comma, no trailing zeros). */
export function bpsText(v: number): string {
  const whole = Math.floor(v / 100);
  const frac = String(v % 100)
    .padStart(2, '0')
    .replace(/0+$/, '');
  return frac ? `${whole},${frac}` : String(whole);
}

/** Percent typed with up to 2 decimals to bps. Null when invalid. */
export function parseBps(text: string): number | null {
  const m = /^(\d{1,3})(?:[,.](\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number(((m[2] ?? '') + '00').slice(0, 2));
}

/** Parts per million to a percent sentence with two decimals: 350664 -> `35,07 %`. */
export function ppmPercent(ppm: number | null): string {
  if (ppm === null) return '';
  const hundredths = Math.floor((ppm + 50) / 100);
  const whole = Math.floor(hundredths / 100);
  return `${whole},${String(hundredths % 100).padStart(2, '0')} %`;
}

export const bpsPercent = (v: number): string => `${bpsText(v)} %`;

/** Cost change between two unit costs in percent with one decimal and sign, from integers. */
export function costChangeText(prev: number | null, next: number): string {
  if (prev === null || prev <= 0) return '';
  const tenths = Math.round(((next - prev) * 1000) / prev);
  const abs = Math.abs(tenths);
  const sign = tenths > 0 ? '+' : tenths < 0 ? '−' : '';
  return `${sign}${Math.floor(abs / 10)},${abs % 10} %`;
}
