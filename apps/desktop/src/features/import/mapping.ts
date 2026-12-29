// Fields of each file, what is required, and the column choice reused for the next file. Only
// header names are kept on the device, never a value of the file.
import type { Mapping, Target } from './parseCore';

export const FIELDS: Record<Target, string[]> = {
  suppliers: ['externalId', 'name', 'siret', 'leadTimeDays'],
  products: [
    'externalId',
    'name',
    'gtin',
    'itemCode',
    'category',
    'kind',
    'unit',
    'vatRate',
    'sellingPriceTtc',
    'allergens',
    'origin',
    'dlcKind',
    'supplierExternalId',
    'supplierName',
    'supplierCode',
    'purchasePriceHt',
    'packSizeKg',
    'packSizeUnits',
  ],
  references: [
    'externalId',
    'productExternalId',
    'gtin',
    'itemCode',
    'supplierExternalId',
    'supplierName',
    'supplierCode',
    'purchasePriceHt',
    'packSizeKg',
    'packSizeUnits',
  ],
  stock: [
    'externalId',
    'gtin',
    'itemCode',
    'name',
    'unit',
    'quantity',
    'lotNumber',
    'expiry',
    'dlcKind',
  ],
  sales: [
    'date',
    'totalTtc',
    'quantity',
    'externalId',
    'gtin',
    'itemCode',
    'name',
    'unit',
    'vatRate',
    'ticketId',
    'ticketCount',
  ],
};

/** Each group needs at least one mapped field. */
export const REQUIRED: Record<Target, string[][]> = {
  suppliers: [['name']],
  products: [['name']],
  references: [['productExternalId', 'gtin', 'itemCode']],
  stock: [['quantity'], ['externalId', 'gtin', 'itemCode', 'name']],
  sales: [['date'], ['totalTtc'], ['quantity'], ['externalId', 'gtin', 'itemCode', 'name']],
};

export const missingGroups = (target: Target, mapping: Mapping): string[][] =>
  REQUIRED[target].filter((group) => group.every((f) => mapping[f] === undefined));

const storageKey = (source: string, target: Target) => `kilo.import.mapping.${source}.${target}`;

export function rememberMapping(
  source: string,
  target: Target,
  headers: string[],
  mapping: Mapping,
): void {
  const byName = Object.fromEntries(
    Object.entries(mapping).map(([field, column]) => [field, headers[column] ?? '']),
  );
  try {
    localStorage.setItem(storageKey(source, target), JSON.stringify(byName));
  } catch {
    // A full or blocked storage only loses the convenience.
  }
}

/**
 * The column choice of the last file of this source when all its columns are here, else the
 * suggestion. Hidden columns are never taken.
 */
export function initialMapping(
  source: string,
  target: Target,
  headers: string[],
  hidden: number[],
  suggested: Mapping,
): { mapping: Mapping; reused: boolean } {
  let saved: Record<string, string> = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey(source, target)) ?? '{}') as typeof saved;
  } catch {
    saved = {};
  }
  const entries = Object.entries(saved);
  const found: Mapping = {};
  for (const [field, header] of entries) {
    const column = headers.findIndex((h, i) => h === header && !hidden.includes(i));
    if (column >= 0) found[field] = column;
  }
  const reused = entries.length > 0 && Object.keys(found).length === entries.length;
  return reused ? { mapping: found, reused } : { mapping: suggested, reused };
}
