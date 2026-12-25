// Readable French label of a product category (K-PLT-149). A category is a free string on the
// product: the pilot data uses internal slugs, a manager types plain French.

const LABELS: ReadonlyMap<string, string> = new Map([
  ['agrumes', 'Agrumes'],
  ['biscuits', 'Biscuits'],
  ['boissons', 'Boissons'],
  ['cereales', 'Céréales'],
  ['champignons', 'Champignons'],
  ['conserves', 'Conserves'],
  ['droguerie', 'Droguerie'],
  ['epicerie', 'Épicerie'],
  ['epicerie_sucree', 'Épicerie sucrée'],
  ['epices', 'Épices'],
  ['farines', 'Farines'],
  ['frais', 'Produits frais'],
  ['fruits', 'Fruits'],
  ['fruits_exotiques', 'Fruits exotiques'],
  ['fruits_secs', 'Fruits secs'],
  ['huiles_vinaigres', 'Huiles et vinaigres'],
  ['legumes', 'Légumes'],
  ['legumineuses', 'Légumineuses'],
  ['pates', 'Pâtes'],
  ['salades_herbes', 'Salades et herbes'],
  ['snacking_sale', 'Snacking salé'],
  ['the_cafe', 'Thé et café'],
]);

/**
 * The French label of a category. A known slug gives its label, with or without the `_pk`
 * (packaged) suffix. An unknown slug loses the suffix and its underscores. Anything else is
 * already a readable name and is returned unchanged.
 */
export function categoryLabel(category: string): string {
  const slug = category.replace(/_pk$/, '');
  const known = LABELS.get(slug);
  if (known) return known;
  return /^[a-z0-9]+(_[a-z0-9]+)+$/.test(category) ? slug.replace(/_/g, ' ') : category;
}
