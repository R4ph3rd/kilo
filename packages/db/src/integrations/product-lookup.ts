// Port for step 3 of the matching cascade. Defined here because only db owns this path;
// structurally ready to move to packages/core.
export interface ProductProposal {
  name: string;
  brand?: string;
  allergens: string[];
  origin?: string;
  categoryHint?: string;
  quantityLabel?: string;
}

export type LookupResult =
  | { status: 'found'; proposal: ProductProposal }
  | { status: 'not_found' }
  | { status: 'unavailable'; reason: string };

export interface ProductLookup {
  lookup(gtin14: string): Promise<LookupResult>;
}
