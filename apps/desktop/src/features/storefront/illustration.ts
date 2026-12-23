import type { StoreCategory } from '@kilo/design-system';
import { categoryIllustration } from '@kilo/core';

/** Exact slugs (output of `categoryIllustration` in core) to design-system illustration ids. */
export const ILLUSTRATION_TABLE: Readonly<Record<string, StoreCategory>> = {
  fruits: 'fruits',
  fruit: 'fruits',
  legumes: 'legumes',
  legume: 'legumes',
  'fruits-legumes': 'legumes',
  'fruits-et-legumes': 'legumes',
  'fruits-secs': 'vrac-sale',
  'vrac-sucre': 'vrac-sucre',
  'vrac-sale': 'vrac-sale',
  vrac: 'vrac-sale',
  epicerie: 'epicerie',
  'epicerie-salee': 'epicerie',
  'epicerie-sucree': 'vrac-sucre',
  boissons: 'boissons',
  boisson: 'boissons',
  cremerie: 'cremerie',
  hygiene: 'hygiene',
  autre: 'autre',
  other: 'autre',
};

/** Keyword rules, first match wins. A keyword matches a whole word of the slug, or, from 5 letters, its start. */
const KEYWORD_RULES: ReadonlyArray<readonly [StoreCategory, readonly string[]]> = [
  ['vrac-sucre', ['sucre', 'bonbon', 'confiserie', 'chocolat', 'gourmandise', 'biscuit']],
  [
    'vrac-sale',
    ['vrac', 'cereale', 'legumineuse', 'noix', 'secs', 'sec', 'graine', 'riz', 'lentille'],
  ],
  [
    'boissons',
    [
      'boisson',
      'the',
      'thes',
      'cafe',
      'cafes',
      'tisane',
      'infusion',
      'jus',
      'vin',
      'biere',
      'eau',
      'sirop',
    ],
  ],
  ['cremerie', ['cremerie', 'laitage', 'lait', 'fromage', 'yaourt', 'beurre', 'oeuf']],
  ['hygiene', ['hygiene', 'savon', 'cosmetique', 'entretien', 'menage', 'beaute', 'droguerie']],
  ['fruits', ['fruit']],
  ['legumes', ['legume', 'potager']],
  ['epicerie', ['epicerie', 'conserve', 'huile', 'condiment', 'farine', 'pate', 'sauce']],
];

function matches(word: string, keyword: string): boolean {
  return word === keyword || (keyword.length >= 5 && word.startsWith(keyword));
}

/** Maps the API illustration slug of a category to a design-system `StoreCategory`. Unknown: `autre`. */
export function toStoreCategory(slug: string | undefined): StoreCategory {
  if (!slug) return 'autre';
  const key = slug.toLowerCase();
  const exact = ILLUSTRATION_TABLE[key];
  if (exact) return exact;
  const words = key.split(/[^a-z0-9]+/).filter(Boolean);
  for (const [category, keywords] of KEYWORD_RULES) {
    if (words.some((w) => keywords.some((k) => matches(w, k)))) return category;
  }
  return 'autre';
}

/** Illustration of a category name as set on the products (the product list shows the fallback). */
export const illustrationOf = (categoryName: string): StoreCategory =>
  toStoreCategory(categoryIllustration(categoryName));
