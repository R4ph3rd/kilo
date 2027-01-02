// Figma scenarios of the online store (docs/plans/figma-screens/plan.md, « Scenario contract »).
// Inventory: docs/design-system/screens/store.md. Step order is reading order; consecutive steps
// with the same title are variations of one screen. `screens` names the app components shown
// (coverage.test.mjs and check.mjs read it).
/* global structuredClone */
import {
  ORDER,
  PROFILE,
  demoCart,
  empty,
  freeze,
  hang,
  json,
  live,
  offline,
  open,
  order,
  settle,
  shopCart,
  toTop,
  unavailableLines,
} from './drive.mjs';
import { link } from './links.mjs';
import { serveStore } from './serve.mjs';

export const app = { id: 'store', title: 'Boutique', order: 30 };

export const VIEWPORTS = [
  { name: 'Mobile', width: 390, height: 844 },
  { name: 'Desktop', width: 1440, height: 900 },
];

export async function start() {
  const server = await serveStore();
  live.url = server.url;
  live.storefront = server.storefront;
  live.ordering = server.ordering;
  return { baseURL: `${server.url}/boutique/`, stop: server.stop };
}

// --- helpers -----------------------------------------------------------------------------------

const step = (id, title, state, screens, go, next) => ({
  id: `store.${id}`,
  title,
  state,
  screens,
  viewports: VIEWPORTS,
  // Every capture starts at the top: the sticky header stays where it belongs.
  go: async (page, ctx) => {
    await go(page, ctx);
    await toTop(page);
  },
  ...(next ? { next: { stepId: `store.${next[0]}`, click: next[1] } } : {}),
});

const button = (name) => `role=button[name="${name}"s]`;
const testid = (id) => `[data-testid="${id}"]`;
const click = async (page, locator) => {
  await page.locator(locator).first().click();
};
const see = (page, text) => page.getByText(text).first().waitFor();

const demo = (hash, opts) => (page) => open(page, { hash, ...opts });
const shop = (hash, opts) => (page) => open(page, { hash, mode: 'shop', ...opts });

/** The seeded storefront, changed for one state. */
const storefront = (change) => () => {
  const s = structuredClone(live.storefront);
  change(s);
  return json(s);
};

// Home
const home = demo('', { ready: button('Découvrir la boutique') });

// Checkout (server mode, online orders open)
const CART = () => [shopCart.honey, shopCart.lentils];
const checkout =
  ({ mocks, cart, links, ready = testid('slot-picker') } = {}) =>
  (page) =>
    open(page, {
      hash: '#/commande',
      mode: 'shop',
      cart: cart ? cart() : CART(),
      links,
      mocks,
      ready,
    });
const slot = (page) =>
  page.getByRole('radiogroup', { name: 'Heure de retrait' }).getByRole('radio').first().click();
const submitButton = `${testid('checkout-form')} >> ${button('Commander')}`;
async function fillGuest(page) {
  await slot(page);
  await click(page, button('Commander sans compte'));
  await page.getByLabel('Nom').fill('Invité Fictif');
  await page.getByLabel('Téléphone').fill('00 00 00 00 01');
  await page.getByRole('checkbox').check();
}
const guest =
  (mocks, { submit = false, then } = {}) =>
  async (page) => {
    await checkout({ mocks })(page);
    await fillGuest(page);
    if (submit) await click(page, submitButton);
    if (then) await then(page);
    await settle(page);
  };
const refused = (code, extra = {}) =>
  guest(
    {
      'POST /orders': json({ error: 'invalid_order', errors: [{ code, lineIndex: 0 }] }, 400),
      ...extra,
    },
    { submit: true, then: (page) => see(page, 'Commande non envoyée') },
  );

const PLACED = { orderId: ORDER.id, orderNumber: ORDER.number, statusToken: ORDER.token };
const READ = `GET /orders/${ORDER.number}`;
const ORDER_HASH = `#/commande/${ORDER.number}?token=${ORDER.token}`;

// Order status
const tracking =
  (status, over, { mocks, ready = testid('order-timeline') } = {}) =>
  (page) =>
    open(page, {
      hash: ORDER_HASH,
      mode: 'shop',
      mocks: { [READ]: json(order(status, over)), ...mocks },
      ready,
    });
const orderAction =
  (status, { mocks, actions, ready }) =>
  async (page) => {
    await tracking(status, {}, { mocks })(page);
    for (const a of actions) await click(page, a);
    if (ready) await page.locator(ready).first().waitFor();
    await settle(page);
  };
const inDialog = (name) => `role=dialog >> ${button(name)}`;

// Account
const SIGNED_IN = { 'GET /me': json(PROFILE) };
const MY_ORDERS = {
  orders: [
    order('ready', { guest: false }),
    order('collected', { guest: false, orderId: 'ancienne', orderNumber: 'K-1377' }),
    order('cancelled', {
      guest: false,
      orderId: 'annulee',
      orderNumber: 'K-0952',
      cancelledBy: 'customer',
    }),
  ],
};
const account =
  (mocks = {}, ready = testid('account-orders')) =>
  (page) =>
    open(page, {
      hash: '#/compte',
      mode: 'shop',
      mocks: { ...SIGNED_IN, 'GET /me/orders': json(MY_ORDERS), ...mocks },
      ready,
    });
const signedOut =
  (mocks = {}) =>
  (page) =>
    open(page, { hash: '#/compte', mode: 'shop', mocks, ready: testid('auth-card') });
const authCard = testid('auth-card');
async function credentials(page, { email = PROFILE.email, password = 'motdepasse-test' } = {}) {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
}
const signUpTab = (page) =>
  page.getByTestId('auth-card').getByRole('button', { name: 'Créer un compte' }).click();
const password = (mocks, current, next, ready) => async (page) => {
  await account(mocks)(page);
  const form = page.getByTestId('password-form');
  await form.getByLabel('Mot de passe actuel').fill(current);
  await form.getByLabel('Nouveau mot de passe').fill(next);
  await click(page, button('Changer le mot de passe'));
  await see(page, ready);
  await settle(page);
};

// --- flows --------------------------------------------------------------------------------------

const FLOWS = [
  {
    id: 'store.arrival',
    title: 'Arrivée',
    order: 30,
    steps: [
      step(
        'load.loading',
        'Ouverture',
        'chargement',
        ['PageTitle'],
        shop('', { mocks: { 'GET /storefront': hang }, ready: 'role=progressbar' }),
      ),
      step(
        'load.network',
        'Ouverture',
        'magasin injoignable (hors ligne)',
        ['PageTitle'],
        shop('', { mocks: { 'GET /storefront': offline }, ready: testid('load-error') }),
        ['home.default', button('Réessayer')],
      ),
      step(
        'load.server',
        'Ouverture',
        'erreur du serveur',
        ['PageTitle'],
        shop('', {
          mocks: { 'GET /storefront': json({ error: 'server' }, 500) },
          ready: testid('load-error'),
        }),
      ),
      step(
        'load.config',
        'Ouverture',
        'fichier de configuration absent',
        ['PageTitle'],
        shop('', {
          mocks: { 'GET /config.json': json({}, 404) },
          ready: testid('load-error'),
        }),
      ),
      step(
        'load.notConfigured',
        'Ouverture',
        'boutique non configurée',
        ['PageTitle'],
        shop('', {
          mocks: { 'GET /storefront': json({ error: 'store_not_found' }, 404) },
          ready: testid('load-error'),
        }),
      ),
    ],
  },
  {
    id: 'store.home',
    title: 'Accueil',
    order: 31,
    steps: [
      step(
        'home.default',
        'Accueil',
        'catalogue',
        ['Home', 'StoreProductCard', 'OfferCards'],
        home,
        ['category.fruits', testid('category-tile-Fruits')],
      ),
      step(
        'home.orderingOpen',
        'Accueil',
        'commande en ligne ouverte',
        ['Home', 'StoreProductCard', 'OfferCards'],
        shop('', { ready: button('Découvrir la boutique') }),
        ['product.shop', `${testid('product-card-miel')} >> role=link`],
      ),
      step(
        'home.emptyCatalogue',
        'Accueil',
        'catalogue vide',
        ['Home'],
        shop('', {
          mocks: {
            'GET /storefront': storefront((s) => {
              s.products = [];
              s.categories = [];
              s.offers = [];
              s.banners = [];
            }),
          },
          ready: button('Découvrir la boutique'),
        }),
      ),
      step(
        'home.notice',
        'Accueil',
        'compte pas encore ouvert (dialogue)',
        ['NoticeDialog'],
        async (page) => {
          await home(page);
          await click(page, button('Se connecter'));
          await page.getByTestId('notice-dialog').waitFor();
          await settle(page);
        },
      ),
    ],
  },
  {
    id: 'store.catalogue',
    title: 'Rayons et recherche',
    order: 32,
    steps: [
      step(
        'category.all',
        'Rayon',
        'tous les produits',
        ['Category', 'StoreProductCard'],
        demo('#/categorie/all'),
      ),
      step(
        'category.fruits',
        'Rayon',
        'un rayon (promotions, bientôt épuisé)',
        ['Category', 'StoreProductCard'],
        demo('#/categorie/Fruits'),
        ['product.weighed', `${testid('product-card-p-pommes')} >> role=link`],
      ),
      step(
        'category.added',
        'Rayon',
        'produit ajouté depuis la carte',
        ['Category', 'StoreProductCard'],
        async (page) => {
          await demo('#/categorie/Fruits')(page);
          await freeze(page);
          await click(page, `${testid('product-card-p-pommes')} >> role=button[name=/^Ajouter /]`);
          await see(page, 'Ajouté au panier');
          await settle(page);
        },
      ),
      step(
        'category.outOfStock',
        'Rayon',
        'avec un produit épuisé',
        ['Category', 'StoreProductCard'],
        demo('#/categorie/L%C3%A9gumes'),
      ),
      step(
        'category.empty',
        'Rayon',
        'rayon vide',
        ['Category'],
        shop('#/categorie/vide', {
          mocks: {
            'GET /storefront': storefront((s) =>
              s.categories.push({ id: 'vide', name: 'Crèmerie', illustration: 'cremerie' }),
            ),
          },
        }),
      ),
      step(
        'category.notFound',
        'Rayon',
        'rayon inconnu',
        ['Category'],
        demo('#/categorie/inconnu'),
        ['category.all', button('Voir tous les produits')],
      ),
      step('search.prompt', 'Recherche', 'champ vide', ['Search'], demo('#/recherche')),
      step(
        'search.results',
        'Recherche',
        'résultats',
        ['Search', 'StoreProductCard'],
        demo('#/recherche?q=po'),
      ),
      step('search.none', 'Recherche', 'aucun résultat', ['Search'], demo('#/recherche?q=creme'), [
        'category.all',
        button('Voir tous les produits'),
      ]),
    ],
  },
  {
    id: 'store.product',
    title: 'Produit et offres',
    order: 33,
    steps: [
      step(
        'product.weighed',
        'Produit',
        'au poids, en stock',
        ['Product'],
        demo('#/produit/p-lentilles'),
        ['product.weighedAdded', button('Ajouter au panier')],
      ),
      step(
        'product.weighedAdded',
        'Produit',
        'ajouté au panier',
        ['Product'],
        async (page) => {
          await demo('#/produit/p-lentilles')(page);
          await click(page, button('1 kg'));
          await freeze(page);
          await click(page, button('Ajouter au panier'));
          await see(page, 'Ajouté au panier');
          await settle(page);
        },
        ['cart.drawer', 'role=button[name=/^Panier, /]'],
      ),
      step(
        'product.alreadyInCart',
        'Produit',
        'déjà au panier (mettre à jour)',
        ['Product'],
        demo('#/produit/p-lentilles', { cart: [demoCart.lentils] }),
      ),
      step('product.piece', 'Produit', 'à la pièce', ['Product'], demo('#/produit/p-miel')),
      step(
        'product.promoLow',
        'Produit',
        'en promotion, bientôt épuisé',
        ['Product'],
        demo('#/produit/p-clementines'),
      ),
      step('product.out', 'Produit', 'épuisé', ['Product'], demo('#/produit/p-salade')),
      step(
        'product.shop',
        'Produit',
        'commande en ligne ouverte',
        ['Product'],
        shop('#/produit/miel'),
        ['cart.shop', 'role=button[name=/^Panier, /]'],
      ),
      step(
        'product.notFound',
        'Produit',
        'retiré de la vente',
        ['Product'],
        demo('#/produit/inconnu'),
      ),
      step('offer.basket', 'Offre', 'panier composé', ['Offer'], demo('#/offre/o-panier-legumes'), [
        'offer.basketAdded',
        button('Ajouter le panier'),
      ]),
      step('offer.basketAdded', 'Offre', 'panier ajouté', ['Offer'], async (page) => {
        await demo('#/offre/o-panier-legumes')(page);
        await freeze(page);
        await click(page, button('Ajouter le panier'));
        await see(page, 'Panier ajouté');
        await settle(page);
      }),
      step('offer.basketSoldOut', 'Offre', 'panier indisponible', ['Offer'], async (page) => {
        await shop(`#/offre/${live.storefront.offers[0].id}`, {
          mocks: {
            'GET /storefront': storefront((s) => {
              s.products.find((p) => p.id === 'miel').availability = 'out';
            }),
          },
        })(page);
      }),
      step(
        'offer.percent',
        'Offre',
        'remise en pourcentage',
        ['Offer', 'StoreProductCard'],
        demo('#/offre/o-fruits'),
      ),
      step('offer.notFound', 'Offre', 'offre terminée', ['Offer'], demo('#/offre/inconnue'), [
        'home.default',
        button('Voir les offres en cours'),
      ]),
    ],
  },
  {
    id: 'store.cart',
    title: 'Panier',
    order: 34,
    steps: [
      step(
        'cart.drawerEmpty',
        'Volet panier',
        'vide',
        ['CartView'],
        async (page) => {
          await home(page);
          await click(page, 'role=button[name=/^Panier, /]');
          await page.getByRole('dialog').waitFor();
          await settle(page);
        },
        ['category.all', inDialog('Voir les produits')],
      ),
      step(
        'cart.drawer',
        'Volet panier',
        'rempli (poids, pièces, panier composé)',
        ['CartView'],
        async (page) => {
          await demo('', {
            cart: [demoCart.lentils, demoCart.honey, demoCart.basket],
            ready: button('Découvrir la boutique'),
          })(page);
          await click(page, 'role=button[name=/^Panier, /]');
          await page.getByRole('dialog').waitFor();
          await settle(page);
        },
        ['cart.page', inDialog('Voir le panier complet')],
      ),
      step('cart.empty', 'Panier', 'vide', ['CartPage', 'CartView'], demo('#/panier'), [
        'category.all',
        button('Voir les produits'),
      ]),
      step(
        'cart.page',
        'Panier',
        'rempli',
        ['CartPage', 'CartView'],
        demo('#/panier', { cart: [demoCart.lentils, demoCart.honey, demoCart.basket] }),
        ['cart.notice', button('Commander')],
      ),
      step(
        'cart.unavailable',
        'Panier',
        'articles épuisés ou retirés',
        ['CartPage', 'CartView'],
        demo('#/panier', { cart: [demoCart.honey, demoCart.soldOut, demoCart.gone] }),
      ),
      step(
        'cart.notice',
        'Panier',
        'commande en ligne pas encore ouverte (dialogue)',
        ['CartPage', 'NoticeDialog'],
        async (page) => {
          await demo('#/panier', { cart: [demoCart.lentils] })(page);
          await click(page, button('Commander'));
          await page.getByTestId('notice-dialog').waitFor();
          await settle(page);
        },
      ),
      step(
        'cart.shop',
        'Panier',
        'commande ouverte, panier composé à prendre en magasin',
        ['CartPage', 'CartView'],
        (page) =>
          shop('#/panier', { cart: [shopCart.honey, shopCart.lentils, shopCart.basket()] })(page),
        ['checkout.account', button('Commander')],
      ),
    ],
  },
  {
    id: 'store.checkout',
    title: 'Commande',
    order: 35,
    steps: [
      step(
        'checkout.account',
        'Commande',
        'choix du compte',
        ['Checkout', 'AccountForm'],
        checkout({ ready: authCard }),
        ['checkout.guest', button('Commander sans compte')],
      ),
      step(
        'checkout.signUp',
        'Commande',
        'création de compte',
        ['Checkout', 'AccountForm'],
        async (page) => {
          await checkout({ ready: authCard })(page);
          await signUpTab(page);
          await settle(page);
        },
      ),
      step('checkout.guest', 'Commande', 'invité, formulaire vide', ['Checkout'], async (page) => {
        await checkout({ ready: authCard })(page);
        await click(page, button('Commander sans compte'));
        await toTop(page);
      }),
      step(
        'checkout.errors',
        'Commande',
        'erreurs de saisie et créneau manquant',
        ['Checkout'],
        async (page) => {
          await checkout({ ready: authCard })(page);
          await click(page, button('Commander sans compte'));
          await click(page, submitButton);
          await see(page, 'Choisissez un créneau de retrait.');
          await toTop(page);
        },
      ),
      step(
        'checkout.filled',
        'Commande',
        'créneau choisi, consentement donné',
        ['Checkout'],
        async (page) => {
          await guest()(page);
          await toTop(page);
        },
        ['checkout.sent', submitButton],
      ),
      step(
        'checkout.sending',
        'Commande',
        'envoi en cours',
        ['Checkout'],
        guest(
          { 'POST /orders': hang },
          { submit: true, then: (p) => see(p, 'Envoi de la commande') },
        ),
      ),
      step(
        'checkout.slotTaken',
        'Commande',
        'créneau complet',
        ['Checkout'],
        refused('slot_unavailable'),
      ),
      step(
        'checkout.outOfStock',
        'Commande',
        'produit épuisé entre-temps',
        ['Checkout'],
        refused('out_of_stock'),
      ),
      step(
        'checkout.offline',
        'Commande',
        'hors ligne à l’envoi',
        ['Checkout'],
        guest(
          { 'POST /orders': offline },
          { submit: true, then: (p) => see(p, 'Commande non envoyée') },
        ),
      ),
      step(
        'checkout.rateLimit',
        'Commande',
        'trop de tentatives',
        ['Checkout'],
        guest(
          { 'POST /orders': json({ error: 'too_many_requests' }, 429) },
          { submit: true, then: (p) => see(p, 'Trop de tentatives') },
        ),
      ),
      step('checkout.signedIn', 'Commande', 'client connecté', ['Checkout'], async (page) => {
        await checkout({ mocks: SIGNED_IN })(page);
        await slot(page);
        await see(page, 'Commande au nom de');
        await toTop(page);
      }),
      step(
        'checkout.accountLoading',
        'Commande',
        'compte en cours de chargement',
        ['Checkout'],
        checkout({ mocks: { 'GET /me': hang } }),
      ),
      step(
        'checkout.expired',
        'Commande',
        'session expirée',
        ['Checkout', 'AccountForm'],
        async (page) => {
          let refusedOnce = false;
          await checkout({
            mocks: {
              'GET /me': () => (refusedOnce ? json({ error: 'unauthorized' }, 401) : json(PROFILE)),
              'POST /orders': () => {
                refusedOnce = true;
                return json({ error: 'unauthorized' }, 401);
              },
            },
          })(page);
          await slot(page);
          await click(page, submitButton);
          await see(page, 'Votre session a expiré');
          await toTop(page);
        },
      ),
      step(
        'checkout.noSlot',
        'Commande',
        'aucun créneau disponible',
        ['Checkout', 'AccountForm'],
        (page) =>
          checkout({
            mocks: {
              'GET /ordering': json({
                enabled: true,
                slots: [],
                settings: {
                  slotMinutes: 60,
                  minPrepMinutes: 60,
                  maxDaysAhead: 2,
                  openingHours: {},
                },
                retentionMonths: 24,
              }),
            },
          })(page),
      ),
      step(
        'checkout.basketsOnly',
        'Commande',
        'rien à commander (panier composé seul)',
        ['Checkout', 'CartView'],
        (page) =>
          checkout({ cart: () => [shopCart.basket()], ready: 'text=Aucun article à commander' })(
            page,
          ),
      ),
      step(
        'checkout.empty',
        'Commande',
        'panier vide',
        ['Checkout'],
        checkout({ cart: () => [], ready: 'text=Aucun article à commander' }),
      ),
      step(
        'checkout.emptyLastOrder',
        'Commande',
        'panier vide, dernière commande',
        ['Checkout'],
        checkout({
          cart: () => [],
          links: [{ number: ORDER.number, token: ORDER.token }],
          ready: 'text=Aucun article à commander',
        }),
        ['order.placed', button(`Voir ma dernière commande (${ORDER.number})`)],
      ),
      step(
        'checkout.closed',
        'Commande',
        'commande en ligne fermée',
        ['Checkout'],
        demo('#/commande', { cart: [demoCart.lentils] }),
      ),
    ],
  },
  {
    id: 'store.order',
    title: 'Suivi de commande',
    order: 36,
    steps: [
      step(
        'checkout.sent',
        'Confirmation',
        'commande envoyée',
        ['Order'],
        guest(
          { 'POST /orders': json(PLACED, 201), [READ]: json(order('placed')) },
          {
            submit: true,
            then: async (p) => {
              await p.getByTestId('order-timeline').waitFor();
              await toTop(p);
            },
          },
        ),
        ['order.cancelConfirm', button('Annuler la commande')],
      ),
      step(
        'order.loading',
        'Suivi',
        'chargement',
        ['Order'],
        tracking(
          'placed',
          {},
          {
            mocks: { [READ]: hang },
            ready: 'role=progressbar',
          },
        ),
      ),
      step('order.placed', 'Suivi', 'reçue', ['Order'], tracking('placed'), [
        'order.cancelConfirm',
        button('Annuler la commande'),
      ]),
      step('order.accepted', 'Suivi', 'acceptée (en préparation)', ['Order'], tracking('accepted')),
      step('order.ready', 'Suivi', 'prête', ['Order'], tracking('ready')),
      step(
        'order.unavailableLine',
        'Suivi',
        'un article non servi',
        ['Order'],
        tracking('ready', { lines: unavailableLines }),
      ),
      step('order.collected', 'Suivi', 'retirée (invité)', ['Order'], tracking('collected'), [
        'order.eraseConfirm',
        button('Effacer mes coordonnées'),
      ]),
      step(
        'order.cancelConfirm',
        'Suivi',
        'annulation (dialogue)',
        ['Order'],
        orderAction('placed', {
          actions: [button('Annuler la commande')],
          ready: 'role=dialog',
        }),
        ['order.cancelledByCustomer', inDialog('Annuler la commande')],
      ),
      step(
        'order.cancelledByCustomer',
        'Suivi',
        'annulée par le client',
        ['Order'],
        tracking('cancelled', { cancelledBy: 'customer', cancelReason: 'customer_request' }),
      ),
      step(
        'order.cancelledByStore',
        'Suivi',
        'annulée par le magasin (rupture)',
        ['Order'],
        tracking('cancelled', { cancelledBy: 'store', cancelReason: 'out_of_stock' }),
      ),
      step(
        'order.cancelRefused',
        'Suivi',
        'annulation refusée',
        ['Order'],
        orderAction('placed', {
          mocks: {
            [`POST /orders/${ORDER.id}/cancel`]: json({ error: 'not_cancellable' }, 409),
          },
          actions: [button('Annuler la commande'), inDialog('Annuler la commande')],
          ready: 'text=Le magasin a déjà pris la commande en charge',
        }),
      ),
      step(
        'order.eraseConfirm',
        'Suivi',
        'effacement des coordonnées (dialogue)',
        ['Order'],
        orderAction('collected', {
          actions: [button('Effacer mes coordonnées')],
          ready: 'role=dialog',
        }),
        ['order.erased', inDialog('Effacer')],
      ),
      step(
        'order.erased',
        'Suivi',
        'coordonnées effacées',
        ['Order'],
        orderAction('collected', {
          mocks: { [`POST /orders/${ORDER.number}/erase`]: empty },
          actions: [button('Effacer mes coordonnées'), inDialog('Effacer')],
          ready: 'text=Vos coordonnées ont été effacées.',
        }),
      ),
      step(
        'order.eraseFailed',
        'Suivi',
        'effacement impossible (hors ligne)',
        ['Order'],
        orderAction('collected', {
          mocks: { [`POST /orders/${ORDER.number}/erase`]: offline },
          actions: [button('Effacer mes coordonnées'), inDialog('Effacer')],
          ready: 'text=Coordonnées non effacées',
        }),
      ),
      step(
        'order.notFound',
        'Suivi',
        'commande introuvable',
        ['Order'],
        tracking(
          'placed',
          {},
          {
            mocks: { [READ]: json({ error: 'order_not_found' }, 404) },
            ready: 'text=Commande introuvable',
          },
        ),
        ['home.orderingOpen', button('Retour à la boutique')],
      ),
      step(
        'order.error',
        'Suivi',
        'hors ligne',
        ['Order'],
        tracking(
          'placed',
          {},
          {
            mocks: { [READ]: offline },
            ready: button('Réessayer'),
          },
        ),
      ),
    ],
  },
  {
    id: 'store.account',
    title: 'Compte',
    order: 37,
    steps: [
      step('account.signIn', 'Connexion', 'formulaire', ['Account', 'AccountForm'], signedOut(), [
        'account.orders',
        `${authCard} >> ${button('Me connecter')}`,
      ]),
      step(
        'account.signInErrors',
        'Connexion',
        'champs manquants',
        ['Account', 'AccountForm'],
        async (page) => {
          await signedOut()(page);
          await click(page, button('Me connecter'));
          await see(page, 'Saisissez votre mot de passe.');
          await toTop(page);
        },
      ),
      step(
        'account.badCredentials',
        'Connexion',
        'identifiants refusés',
        ['Account', 'AccountForm'],
        async (page) => {
          await signedOut({ 'POST /sessions': json({ error: 'unauthorized' }, 401) })(page);
          await credentials(page);
          await click(page, button('Me connecter'));
          await see(page, 'E-mail ou mot de passe incorrect.');
          await toTop(page);
        },
      ),
      step(
        'account.signingIn',
        'Connexion',
        'en cours',
        ['Account', 'AccountForm'],
        async (page) => {
          await signedOut({ 'POST /sessions': hang })(page);
          await credentials(page);
          await click(page, button('Me connecter'));
          await see(page, 'Un instant');
          await toTop(page);
        },
      ),
      step(
        'account.signUp',
        'Création de compte',
        'formulaire',
        ['Account', 'AccountForm'],
        async (page) => {
          await signedOut()(page);
          await signUpTab(page);
          await settle(page);
        },
      ),
      step(
        'account.signUpErrors',
        'Création de compte',
        'erreurs de saisie',
        ['Account', 'AccountForm'],
        async (page) => {
          await signedOut()(page);
          await signUpTab(page);
          await credentials(page, { email: 'camille', password: 'court' });
          await page.getByLabel(/Téléphone/).fill('abc');
          await click(page, button('Créer mon compte'));
          await see(page, 'Indiquez une adresse e-mail valide.');
          await toTop(page);
        },
      ),
      step(
        'account.signUpFailed',
        'Création de compte',
        'compte non créé',
        ['Account', 'AccountForm'],
        async (page) => {
          await signedOut({ 'POST /customers': json({ error: 'signup_failed' }, 409) })(page);
          await signUpTab(page);
          await credentials(page);
          await page.getByLabel('Nom').fill(PROFILE.displayName);
          await page.getByRole('checkbox').check();
          await click(page, button('Créer mon compte'));
          await see(page, 'Le compte n’a pas pu être créé.');
          await toTop(page);
        },
      ),
      step(
        'account.loading',
        'Mon compte',
        'chargement',
        ['Account'],
        account({ 'GET /me': hang }, 'role=progressbar'),
      ),
      step(
        'account.ordersLoading',
        'Mon compte',
        'commandes en cours de chargement',
        ['Account', 'PasswordForm'],
        account({ 'GET /me/orders': hang }, testid('password-form')),
      ),
      step(
        'account.orders',
        'Mon compte',
        'connecté, avec commandes',
        ['Account', 'PasswordForm'],
        account(),
        ['order.ready', `${testid('account-orders')} >> role=button >> nth=0`],
      ),
      step(
        'account.noOrders',
        'Mon compte',
        'aucune commande',
        ['Account', 'PasswordForm'],
        account({ 'GET /me/orders': json({ orders: [] }) }),
      ),
      step(
        'account.ordersError',
        'Mon compte',
        'commandes indisponibles',
        ['Account', 'PasswordForm'],
        account({ 'GET /me/orders': json({ error: 'server' }, 500) }, button('Réessayer')),
      ),
      step(
        'account.passwordErrors',
        'Mot de passe',
        'champs manquants',
        ['PasswordForm'],
        password({}, '', 'court', 'Saisissez votre mot de passe actuel.'),
      ),
      step(
        'account.passwordWrong',
        'Mot de passe',
        'mot de passe actuel incorrect',
        ['PasswordForm'],
        password(
          { 'POST /me/password': json({ error: 'invalid_credentials' }, 403) },
          'mauvais-mot-de-passe',
          'motdepasse-test-2',
          'Mot de passe actuel incorrect.',
        ),
      ),
      step(
        'account.passwordDone',
        'Mot de passe',
        'modifié',
        ['PasswordForm'],
        password(
          { 'POST /me/password': empty },
          'motdepasse-test',
          'motdepasse-test-2',
          'Vos autres sessions ont été déconnectées.',
        ),
      ),
      step(
        'account.passwordFailed',
        'Mot de passe',
        'non modifié (hors ligne)',
        ['PasswordForm'],
        password(
          { 'POST /me/password': offline },
          'motdepasse-test',
          'motdepasse-test-2',
          'Mot de passe non modifié',
        ),
      ),
      step(
        'account.eraseConfirm',
        'Suppression',
        'confirmation (dialogue)',
        ['Account'],
        async (page) => {
          await account()(page);
          await click(page, button('Supprimer mes données'));
          await page.getByRole('dialog').waitFor();
          await settle(page);
        },
        ['account.erased', inDialog('Supprimer')],
      ),
      step(
        'account.erased',
        'Suppression',
        'données supprimées',
        ['Account', 'AccountForm'],
        async (page) => {
          let erased = false;
          await account({
            'GET /me': () => (erased ? json({ error: 'unauthorized' }, 401) : json(PROFILE)),
            'POST /me/erase': () => {
              erased = true;
              return empty;
            },
          })(page);
          await click(page, button('Supprimer mes données'));
          await click(page, inDialog('Supprimer'));
          await page.getByTestId('auth-card').waitFor();
          await toTop(page);
        },
      ),
      step(
        'account.expired',
        'Session',
        'session expirée',
        ['Account', 'AccountForm'],
        async (page) => {
          let dead = false;
          await account(
            {
              'GET /me': () => (dead ? json({ error: 'unauthorized' }, 401) : json(PROFILE)),
              'GET /me/orders': () => {
                dead = true;
                return json({ error: 'unauthorized' }, 401);
              },
            },
            'text=Votre session a expiré',
          )(page);
          await toTop(page);
        },
      ),
      step(
        'account.unavailable',
        'Mon compte',
        'comptes pas encore ouverts',
        ['Account'],
        demo('#/compte'),
        ['home.notice', `role=main >> ${button('Se connecter')}`],
      ),
    ],
  },
  {
    id: 'store.privacy',
    title: 'Vos données',
    order: 38,
    steps: [
      step(
        'privacy.server',
        'Vos données',
        'durée de conservation connue',
        ['Privacy'],
        shop('#/confidentialite'),
        ['home.orderingOpen', button('Retour à la boutique')],
      ),
      step(
        'privacy.demo',
        'Vos données',
        'durée de conservation non fournie',
        ['Privacy'],
        demo('#/confidentialite'),
      ),
    ],
  },
];

export const flows = link(FLOWS);
