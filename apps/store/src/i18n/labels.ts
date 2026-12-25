import type {
  AccountOrdersListLabels,
  AuthCardLabels,
  CheckoutContactLabels,
  CheckoutFormLabels,
  OrderSummaryLabels,
  SlotPickerLabels,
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

export const checkoutFormLabels: CheckoutFormLabels = {
  payNote: t('checkout.payNote'),
  submitting: t('checkout.submitting'),
  errorTitle: t('checkout.errorTitle'),
};

export const contactLabels: CheckoutContactLabels = {
  legend: t('contact.legend'),
  name: t('contact.name'),
  phone: t('contact.phone'),
  phoneHint: t('contact.phoneHint'),
  // The server takes no e-mail for a guest order (component request: hide this field).
  email: t('checkout.emailUnused'),
};

export const slotLabels: SlotPickerLabels = {
  legend: t('slot.legend'),
  days: t('slot.days'),
  slots: t('slot.slots'),
  noDays: t('slot.noDays'),
  noSlots: t('slot.noSlots'),
};

export const summaryLabels: OrderSummaryLabels = {
  title: t('summary.title'),
  estimated: t('summary.estimated'),
  total: t('summary.total'),
  estimatedTotal: t('summary.estimatedTotal'),
  estimateNote: t('summary.estimateNote'),
  slot: t('summary.slot'),
};

export const authLabels: AuthCardLabels = {
  modes: t('auth.modes'),
  signIn: t('auth.signIn'),
  signUp: t('auth.signUp'),
  email: t('auth.email'),
  password: t('auth.password'),
  passwordHint: t('auth.passwordHint'),
  submitSignIn: t('auth.submitSignIn'),
  submitSignUp: t('auth.submitSignUp'),
  submitting: t('auth.submitting'),
  guest: t('auth.guest'),
  errorSignIn: t('auth.errorSignIn'),
  errorSignUp: t('auth.errorSignUp'),
};

export const accountOrdersLabels: AccountOrdersListLabels = {
  list: t('orders.list'),
  emptyTitle: t('orders.emptyTitle'),
  emptyText: t('orders.emptyText'),
  placedOn: (date) => t('orders.placedOn', { date }),
  pickup: (slot) => t('orders.pickup', { slot }),
};
