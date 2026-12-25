import type {
  CartLineLabels,
  CartSummaryLabels,
  HeroBannerLabels,
  ProductCardLabels,
  StoreFooterLabels,
  StoreHeaderLabels,
} from '@kilo/design-system';
import { t, tCount } from './index';

export const productCardLabels: ProductCardLabels = {
  inStock: t('product.inStock'),
  lowStock: t('product.low'),
  outOfStock: t('product.out'),
  add: t('product.add'),
  update: t('product.update'),
  outOfStockAction: t('product.unavailable'),
  weight: t('product.weight'),
  realWeightNote: t('product.realWeight'),
  inCart: t('product.inCart'),
  quantity: t('product.quantity'),
};

/** Label of an AI-generated picture, for `ProductCard` and `OfferCard` (rule R-C6). */
export const aiImageLabels = {
  imageBadgeLabel: t('image.aiBadge'),
  imageCaption: t('image.aiCaption'),
};

export const cartLineLabels: CartLineLabels = {
  remove: t('cart.remove'),
  weight: t('product.weight'),
  quantity: t('product.quantity'),
  lessWeight: t('cart.weightLess'),
  moreWeight: t('cart.weightMore'),
  realWeightNote: t('product.realWeight'),
};

export const cartSummaryLabels: CartSummaryLabels = {
  subtotal: t('cart.subtotal'),
  items: (n) => tCount('cart.items', n),
  estimate: t('cart.estimate'),
};

export const heroLabels: HeroBannerLabels = {
  region: t('hero.region'),
  previous: t('hero.previous'),
  next: t('hero.next'),
  goTo: (n, total) => t('hero.goTo', { n, total }),
  slide: (n, total) => t('hero.slide', { n, total }),
};

export const headerLabels: StoreHeaderLabels = {
  cart: t('header.cart'),
  menu: t('nav.categories'),
  cartWithCount: (n) =>
    t(n > 1 ? 'header.cartWithCount.other' : 'header.cartWithCount.one', { count: n }),
};

export const footerLabels: StoreFooterLabels = {
  address: t('footer.address'),
  hours: t('footer.hours'),
  pickup: t('footer.pickup'),
};
