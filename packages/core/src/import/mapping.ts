// Column suggestions from plain French words. Suggestions only: the user can change every one.
import type { ColumnMapping, ImportField, ImportTarget, MappingSuggestion } from './types.js';
import { normalizeText } from './values.js';

/** Synonyms per field, most precise first. */
const WORDS: Record<ImportTarget, [ImportField, string[]][]> = {
  suppliers: [
    ['externalId', ['id fournisseur', 'code fournisseur', 'identifiant', 'id', 'code', 'numero']],
    ['name', ['nom fournisseur', 'raison sociale', 'fournisseur', 'nom', 'societe', 'libelle']],
    ['siret', ['siret']],
    ['leadTimeDays', ['delai de livraison', 'delai', 'delai jours']],
  ],
  products: [
    [
      'externalId',
      ['id article', 'id produit', 'code article', 'code produit', 'identifiant', 'id'],
    ],
    ['name', ['designation', 'libelle', 'nom produit', 'nom article', 'nom']],
    ['category', ['categorie', 'famille', 'rayon']],
    ['kind', ['type de produit', 'type produit', 'type', 'conditionnement']],
    ['unit', ['unite de vente', 'unite', 'unite vente']],
    ['vatRate', ['taux de tva', 'taux tva', 'tva']],
    ['allergens', ['allergenes', 'allergene']],
    ['origin', ['origine', 'provenance']],
    ['dlcKind', ['type de date', 'dlc ddm']],
    ['itemCode', ['code balance', 'plu', 'code plu']],
    ['gtin', ['code barres', 'code barre', 'code ean', 'ean13', 'ean', 'gtin', 'gencod']],
    ['sellingPriceTtc', ['prix de vente ttc', 'prix vente ttc', 'prix ttc', 'pv ttc']],
    ['supplierExternalId', ['id fournisseur', 'code fournisseur']],
    ['supplierName', ['nom fournisseur', 'fournisseur']],
    ['supplierCode', ['reference fournisseur', 'ref fournisseur']],
    ['purchasePriceHt', ['prix d achat ht', 'prix achat ht', 'pa ht', 'prix d achat']],
    ['packSizeKg', ['colisage kg', 'poids colis']],
    ['packSizeUnits', ['colisage', 'unites par colis', 'pcb']],
  ],
  references: [
    ['externalId', ['id reference']],
    ['productExternalId', ['id article', 'id produit', 'code article', 'code produit']],
    ['supplierExternalId', ['id fournisseur', 'code fournisseur']],
    ['supplierName', ['nom fournisseur', 'fournisseur']],
    ['supplierCode', ['reference fournisseur', 'ref fournisseur', 'reference']],
    ['gtin', ['code barres', 'code barre', 'code ean', 'ean13', 'ean', 'gtin', 'gencod']],
    ['itemCode', ['code balance', 'plu']],
    ['purchasePriceHt', ['prix d achat ht', 'prix achat ht', 'pa ht', 'prix d achat']],
    ['packSizeKg', ['colisage kg', 'poids colis']],
    ['packSizeUnits', ['colisage', 'unites par colis', 'pcb']],
  ],
  stock: [
    [
      'externalId',
      ['id article', 'id produit', 'code article', 'code produit', 'identifiant', 'id'],
    ],
    ['gtin', ['code barres', 'code barre', 'code ean', 'ean13', 'ean', 'gtin', 'gencod']],
    ['itemCode', ['code balance', 'plu']],
    ['name', ['designation', 'libelle', 'nom produit', 'nom article', 'nom']],
    ['unit', ['unite de vente', 'unite']],
    ['quantity', ['stock actuel', 'quantite en stock', 'stock', 'quantite', 'qte']],
    ['lotNumber', ['numero de lot', 'n de lot', 'lot']],
    ['expiry', ['date limite', 'dlc', 'ddm', 'dluo', 'peremption', 'date de peremption']],
    ['dlcKind', ['type de date', 'dlc ddm']],
  ],
};

/** True when a header names personal data of a customer (invariant 10). */
export function looksLikeCustomerData(header: string): boolean {
  const t = ` ${normalizeText(header)} `;
  if (/ (prix|tarif|remise) /.test(t)) return false;
  return / (clients?|adherents?|fidelite|e ?mail|courriel|telephone|tel|mobile|portable|adresse|code postal|cp|ville|prenom|naissance|civilite) /.test(
    t,
  );
}

export function suggestMapping(headers: string[], target: ImportTarget): MappingSuggestion {
  const normalized = headers.map(normalizeText);
  const customerDataColumns = headers.flatMap((h, i) => (looksLikeCustomerData(h) ? [i] : []));
  const taken = new Set<number>(customerDataColumns);
  const mapping: ColumnMapping = {};
  // Exact header names first, then headers that contain the words.
  for (const exact of [true, false]) {
    for (const [field, words] of WORDS[target]) {
      if (mapping[field] !== undefined) continue;
      for (const w of words) {
        if (!exact && w.length < 3) continue;
        const i = normalized.findIndex(
          (h, n) => !taken.has(n) && (exact ? h === w : ` ${h} `.includes(` ${w} `)),
        );
        if (i >= 0) {
          mapping[field] = i;
          taken.add(i);
          break;
        }
      }
    }
  }
  return { mapping, customerDataColumns };
}
