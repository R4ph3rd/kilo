import { createContext, useContext } from 'react';
import type { Storefront, StorefrontProduct } from '@kilo/core';
import type { StoreCategory } from '@kilo/design-system';
import type { CartTotals, ResolvedLine } from '../lib/cart';

export interface CartApi {
  lines: ResolvedLine[];
  totals: CartTotals;
  /** The line of a product or an offer, when it is in the cart. */
  find: (kind: 'product' | 'offer', id: string) => ResolvedLine | undefined;
  addProduct: (product: StorefrontProduct, opts?: { quantity?: number; weight?: number }) => void;
  addOffer: (id: string, name: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  setWeight: (key: string, grams: number) => void;
  remove: (keys: string[]) => void;
}

export interface StoreContextValue {
  storefront: Storefront;
  /** `full` for pages and the hero, `thumb` (default) for cards, tiles and cart lines. */
  imageSrc: (imageId: string | undefined, size?: 'thumb' | 'full') => string | undefined;
  categoryOf: (categoryId: string) => StoreCategory;
  /** Display name of an aisle, the text of an image-less placeholder. */
  categoryName: (categoryId: string) => string;
  cart: CartApi;
  openCart: () => void;
  closeCart: () => void;
  showNotice: () => void;
  /** The store takes online orders (never in demo mode or when the server cannot be asked). */
  orderingOpen: boolean;
  /** Months the server keeps personal data; absent when it could not be asked. */
  retentionMonths?: number;
}

export const StoreContext = createContext<StoreContextValue | null>(null);

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside StoreContext');
  return ctx;
}
