// Click & collect: queue, preparation, detail, cancellation, password reset and pickup.
import { click, dialog, route, till, weigh } from '../lib/app.mjs';
import { mockContacts, seedOrders } from '../lib/orders.mjs';
import { flow, then } from './common.mjs';

const orders =
  (opts = {}, contacts = {}) =>
  async (page, ctx) => {
    const { states = true, to = 'orders', empty = false } = opts;
    const r = await till(page, ctx, { to: null });
    page.__ids = r.ids;
    mockContacts(page, contacts);
    if (!empty) await seedOrders(page, r.ids, { states });
    await route(page, to);
    if (to === 'orders') await page.getByTestId('orders-screen').waitFor();
  };
const queue = orders();
const card = (n) => (p) => p.getByTestId(`order-${n}`);
const on = (n, name) => async (p) => card(n)(p).getByRole('button', { name }).click();
const detail = (n) =>
  then(queue, on(n, 'Détail'), async (p) => p.getByTestId('order-detail').waitFor());
const cancel = then(queue, on('K-4821', 'Annuler'));
const pickup = then(queue, on('K-4823', 'Encaisser'), async (p) =>
  p.getByTestId('pickup-panel').waitFor(),
);
const weighOrder = then(pickup, async (p) => {
  await p
    .getByTestId('pickup-panel')
    .getByRole('button', { name: /^Peser/ })
    .first()
    .click();
  await weigh(p, 512);
});
const reset = (n, contacts) =>
  then(orders({}, contacts), on(n, 'Détail'), (p) =>
    click(dialog(p), 'Réinitialiser le mot de passe du client'),
  );
const confirmReset = async (p) =>
  dialog(p).getByRole('button', { name: 'Réinitialiser', exact: true }).click();

const S = 'features/orders/OrdersScreen.tsx';
const D = 'features/orders/OrderDetailDialog.tsx';
const P = 'features/orders/PickupPanel.tsx';

export default flow('commandes', 'Commandes', S, (add) => {
  add('vide', 'Commandes', 'aucune commande', orders({ empty: true }), {
    section: 'File de préparation',
  });
  add(
    'arrivee',
    'Vente',
    'nouvelle commande signalée dans la barre',
    orders({ states: false, to: 'sale' }),
    {
      source: 'App.tsx, features/orders/arrivals.ts',
      next: { stepId: 'nouvelles', click: 'role=button[name=/^Nouvelle commande/]' },
    },
  );
  add('nouvelles', 'Commandes', 'commandes à accepter', orders({ states: false }), {
    next: { stepId: 'file', click: '[data-testid="order-K-4822"] >> role=button[name="Accepter"]' },
  });
  add('file', 'Commandes', 'à accepter, en préparation et prêtes', queue, {
    dark: true,
    viewports: [
      { name: 'Caisse', width: 1280, height: 800 },
      { name: 'Tablette', width: 1024, height: 768 },
    ],
    next: { stepId: 'detail', click: '[data-testid="order-K-4822"] >> role=button[name="Détail"]' },
  });
  add(
    'hors-ligne',
    'Commandes',
    'coordonnées indisponibles hors ligne',
    orders({}, { status: 0 }),
    { variantOf: 'file', source: `${S}, features/orders/useContacts.ts, features/orders/api.ts` },
  );

  add('detail', 'Commandes', 'détail d’une commande en préparation (dialogue)', detail('K-4822'), {
    section: 'Détail',
    source: D,
  });
  add(
    'detail-indisponible',
    'Commandes',
    'ligne marquée indisponible',
    then(detail('K-4822'), async (p) =>
      dialog(p).getByRole('checkbox').or(dialog(p).getByRole('switch')).first().click(),
    ),
    { source: D, variantOf: 'detail' },
  );
  add('detail-pret', 'Commandes', 'détail d’une commande prête', detail('K-4823'), {
    source: D,
    variantOf: 'detail',
  });
  add(
    'detail-refuse',
    'Commandes',
    'appareil sans droit sur les coordonnées',
    then(orders({}, { status: 403 }), on('K-4822', 'Détail')),
    { source: D, variantOf: 'detail' },
  );
  add('annuler', 'Commandes', 'annulation avec motif (dialogue)', cancel, {
    section: 'Annulation',
    next: { stepId: 'annulee', click: 'role=dialog >> role=button[name="Annuler la commande"]' },
  });
  add(
    'annulee',
    'Commandes',
    'commande annulée, retirée de la file',
    then(cancel, async (p) => click(dialog(p), 'Annuler la commande')),
  );

  add(
    'mdp',
    'Commandes',
    'réinitialisation du mot de passe (dialogue, décision provisoire)',
    reset('K-4822'),
    {
      section: 'Mot de passe client',
      source: `${D}, features/Provisional.tsx`,
      next: { stepId: 'mdp-temporaire', click: 'role=dialog >> role=button[name="Réinitialiser"]' },
    },
  );
  add(
    'mdp-temporaire',
    'Commandes',
    'mot de passe temporaire affiché une fois',
    then(reset('K-4822'), confirmReset, async (p) => p.getByTestId('temporary-password').waitFor()),
    { source: D },
  );
  add(
    'mdp-hors-ligne',
    'Commandes',
    'réinitialisation hors ligne impossible',
    then(reset('K-4822', { reset: 0 }), confirmReset),
    { source: D, variantOf: 'mdp', reveal: 'text=Serveur injoignable : réessayez en ligne.' },
  );

  add('retrait', 'Vente', 'retrait : produits au poids à peser', pickup, {
    section: 'Retrait en caisse',
    source: P,
    viewports: [
      { name: 'Caisse', width: 1280, height: 800 },
      { name: 'Tablette', width: 1024, height: 768 },
    ],
    next: {
      stepId: 'retrait-pesee',
      click: '[data-testid="pickup-panel"] >> role=button[name=/^Peser/] >> nth=0',
    },
  });
  add('retrait-pesee', 'Vente', 'pesée d’un article commandé', weighOrder, {
    source: `${P}, features/pos/WeighPanel.tsx`,
  });
  add(
    'retrait-pese',
    'Vente',
    'article pesé ajouté au prix de la commande',
    then(weighOrder, async (p) =>
      p.getByTestId('weigh-panel').getByRole('button', { name: 'Ajouter au ticket' }).click(),
    ),
    { source: P },
  );
  add(
    'retrait-non-servi',
    'Vente',
    'article non servi',
    then(pickup, async (p) =>
      p
        .getByTestId('pickup-panel')
        .getByRole('button', { name: /^Ne pas servir/ })
        .first()
        .click(),
    ),
    { source: P, variantOf: 'retrait' },
  );
  add(
    'retrait-encaisser',
    'Vente',
    'encaissement refusé tant qu’il reste à peser',
    then(pickup, async (p) => p.getByRole('button', { name: /^Encaisser/ }).click()),
    { source: 'features/pos/SaleScreen.tsx', variantOf: 'retrait' },
  );
  add(
    'retrait-ticket-ouvert',
    'Commandes',
    'retrait refusé : un ticket est en cours (dialogue)',
    then(
      orders({ to: 'sale' }),
      async (p) => p.getByTestId('catalogue-grid').getByTestId(`tile-${p.__ids.lentilles}`).click(),
      (p) => route(p, 'orders'),
      on('K-4823', 'Encaisser'),
    ),
    { variantOf: 'retrait' },
  );
});
