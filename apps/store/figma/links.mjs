// How the store screens connect, on top of the `next` of scenarios.mjs: the other ways into and out
// of a screen, the Back and Close actions, and which screens are states of another one. One layer of
// a frame takes one click, so two transitions of a step never share a `click`. A transition without
// `click` covers the whole frame: something that happens by itself.

const button = (name) => `role=button[name="${name}"s]`;
const dialog = (name) => `role=dialog >> ${button(name)}`;
const testid = (id) => `[data-testid="${id}"]`;
const authButton = (name) => `${testid('auth-card')} >> ${button(name)}`;

/** `[from, to, click]`, by step id without the `store.` prefix. */
const GO = [
  ['load.loading', 'home.default'],
  ['home.default', 'home.notice', button('Se connecter')],
  ['home.default', 'offer.basket', `${button('Voir le panier')} >> nth=0`],
  [
    'category.all',
    'category.fruits',
    'role=navigation[name="Catégories"] >> role=button[name=/^Fruits/]',
  ],
  ['category.all', 'search.prompt', 'role=searchbox'],
  ['category.fruits', 'category.added', 'role=button[name=/^Ajouter /] >> nth=0'],
  ['search.prompt', 'search.results', 'role=searchbox'],
  ['checkout.account', 'checkout.signUp', authButton('Créer un compte')],
  [
    'checkout.guest',
    'checkout.filled',
    'role=radiogroup[name="Heure de retrait"] >> role=radio >> nth=0',
  ],
  ['checkout.sent', 'order.placed'],
  ['order.placed', 'order.accepted', button('Actualiser')],
  ['order.accepted', 'order.ready', button('Actualiser')],
  ['order.ready', 'order.collected', button('Actualiser')],
  ['account.signIn', 'account.signUp', authButton('Créer un compte')],
  ['account.signUp', 'account.orders', button('Créer mon compte')],
  ['account.signUp', 'privacy.server', `${testid('auth-card')} >> role=link`],
  ['account.orders', 'account.passwordDone', button('Changer le mot de passe')],
  ['account.orders', 'account.eraseConfirm', button('Supprimer mes données')],
];

/** `[from, to, click]` for Back and Close: a step back in the prototype. */
const BACK = [
  ['home.notice', 'home.default', dialog('Fermer')],
  ['product.weighed', 'category.fruits', button('Retour aux produits')],
  ['cart.drawerEmpty', 'home.default', dialog('Fermer le panier')],
  ['cart.drawer', 'product.weighedAdded', dialog('Fermer le panier')],
  ['cart.notice', 'cart.page', dialog('Fermer')],
  ['checkout.account', 'cart.shop', button('Retour au panier')],
  ['order.cancelConfirm', 'order.placed', dialog('Garder la commande')],
  ['order.eraseConfirm', 'order.collected', dialog('Annuler')],
  ['account.eraseConfirm', 'account.orders', dialog('Annuler')],
];

/** Loading, error and variant screens: `[step, the screen it is a state of]`. */
const STATES = [
  ['load.network', 'load.loading'],
  ['load.server', 'load.loading'],
  ['load.config', 'load.loading'],
  ['load.notConfigured', 'load.loading'],
  ['home.emptyCatalogue', 'home.default'],
  ['category.outOfStock', 'category.fruits'],
  ['category.empty', 'category.fruits'],
  ['category.notFound', 'category.fruits'],
  ['search.none', 'search.results'],
  ['product.alreadyInCart', 'product.weighed'],
  ['product.piece', 'product.weighed'],
  ['product.promoLow', 'product.weighed'],
  ['product.out', 'product.weighed'],
  ['product.notFound', 'product.weighed'],
  ['offer.basketSoldOut', 'offer.basket'],
  ['offer.percent', 'offer.basket'],
  ['offer.notFound', 'offer.basket'],
  ['cart.unavailable', 'cart.page'],
  ['cart.empty', 'cart.page'],
  ['checkout.errors', 'checkout.guest'],
  ['checkout.sending', 'checkout.filled'],
  ['checkout.slotTaken', 'checkout.filled'],
  ['checkout.outOfStock', 'checkout.filled'],
  ['checkout.offline', 'checkout.filled'],
  ['checkout.rateLimit', 'checkout.filled'],
  ['checkout.signedIn', 'checkout.account'],
  ['checkout.accountLoading', 'checkout.account'],
  ['checkout.expired', 'checkout.account'],
  ['checkout.noSlot', 'checkout.account'],
  ['checkout.basketsOnly', 'checkout.account'],
  ['checkout.empty', 'checkout.account'],
  ['checkout.emptyLastOrder', 'checkout.account'],
  ['checkout.closed', 'checkout.account'],
  ['order.loading', 'order.placed'],
  ['order.unavailableLine', 'order.ready'],
  ['order.cancelledByStore', 'order.cancelledByCustomer'],
  ['order.cancelRefused', 'order.cancelConfirm'],
  ['order.eraseFailed', 'order.erased'],
  ['order.notFound', 'order.placed'],
  ['order.error', 'order.placed'],
  ['account.signInErrors', 'account.signIn'],
  ['account.badCredentials', 'account.signIn'],
  ['account.signingIn', 'account.signIn'],
  ['account.expired', 'account.signIn'],
  ['account.unavailable', 'account.signIn'],
  ['account.signUpErrors', 'account.signUp'],
  ['account.signUpFailed', 'account.signUp'],
  ['account.loading', 'account.orders'],
  ['account.ordersLoading', 'account.orders'],
  ['account.noOrders', 'account.orders'],
  ['account.ordersError', 'account.orders'],
  ['account.passwordErrors', 'account.passwordDone'],
  ['account.passwordWrong', 'account.passwordDone'],
  ['account.passwordFailed', 'account.passwordDone'],
  ['privacy.demo', 'privacy.server'],
];

const full = (id) => `store.${id}`;

const transition = ([, to, click], back) => ({
  stepId: full(to),
  ...(click ? { click } : {}),
  ...(back ? { back: true } : {}),
});

/** A state declared before its screen (the tracking spinner) moves right after it. */
function screenFirst(steps) {
  const out = [];
  const waiting = [];
  const put = (step) => {
    out.push(step);
    for (const w of waiting.filter((x) => x.variantOf === step.id)) {
      waiting.splice(waiting.indexOf(w), 1);
      put(w);
    }
  };
  for (const step of steps) {
    if (step.variantOf && !out.some((s) => s.id === step.variantOf)) waiting.push(step);
    else put(step);
  }
  return [...out, ...waiting];
}

/** The flows with their links: `next` is a list, `variantOf` is set. */
export function link(flows) {
  const ids = new Set(flows.flatMap((f) => f.steps).map((s) => s.id));
  for (const [from, to] of [...GO, ...BACK, ...STATES])
    for (const id of [from, to])
      if (!ids.has(full(id))) throw new Error(`links.mjs : « ${id} » inconnu`);
  const states = new Map(STATES.map(([id, of]) => [full(id), full(of)]));
  const linked = (step) => {
    const next = [
      ...[step.next].flat().filter(Boolean),
      ...GO.filter((t) => full(t[0]) === step.id).map((t) => transition(t)),
      ...BACK.filter((t) => full(t[0]) === step.id).map((t) => transition(t, true)),
    ];
    const rest = { ...step };
    delete rest.next;
    return {
      ...rest,
      ...(states.has(step.id) ? { variantOf: states.get(step.id) } : {}),
      ...(next.length ? { next } : {}),
    };
  };
  return flows.map((flow) => ({ ...flow, steps: screenFirst(flow.steps.map(linked)) }));
}
