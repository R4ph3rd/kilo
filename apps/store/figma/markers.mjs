// How check.mjs recognises on the page each app component a step says it shows.
/* global URL */
const has = (selector) => async (page) => (await page.locator(selector).count()) > 0;
const route = (pattern) => async (page) =>
  pattern.test(new URL(page.url()).hash) && (await page.locator('h1').count()) > 0;

export const markers = {
  // screens/
  Home: route(/^(#\/)?$/),
  Category: route(/^#\/categorie\//),
  Search: route(/^#\/recherche/),
  Product: route(/^#\/produit\//),
  Offer: route(/^#\/offre\//),
  CartPage: route(/^#\/panier/),
  Checkout: route(/^#\/commande$/),
  Order: route(/^#\/commande\/./),
  Account: route(/^#\/compte/),
  Privacy: route(/^#\/confidentialite/),
  // components/
  PageTitle: has('h1'),
  AccountForm: has('[data-testid="auth-card"]'),
  PasswordForm: has('[data-testid="password-form"]'),
  NoticeDialog: has('[data-testid="notice-dialog"]'),
  CartView: async (page) =>
    (await has('[data-testid^="cart-"]')(page)) ||
    (await page.getByText('Votre panier est vide').count()) > 0 ||
    (await page.getByText('Panier à composer en magasin').count()) > 0,
  StoreProductCard: has('[data-testid^="product-card-"]'),
  OfferCards: has('[data-testid^="offer-card-"]'),
};
