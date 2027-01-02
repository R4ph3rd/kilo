/* global window */
// The Vente screen: grid, weighing, free amount, ticket, discounts, held tickets, recovery.
import {
  at,
  CASHIER,
  click,
  dialog,
  hideSimulator,
  kilo,
  route,
  scaleOff,
  scan,
  signIn,
  till,
  weigh,
} from '../lib/app.mjs';
import { NOW, open } from '../lib/env.mjs';
import { labelCode } from '../lib/labels.mjs';
import { BOTH, btn, flow, then } from './common.mjs';

export const sale =
  (opts = {}) =>
  async (page, ctx) => {
    const r = await till(page, ctx, opts);
    page.__ids = r.ids;
  };
const full = sale();
export const tap = (key) => async (page) => {
  await page.getByTestId('catalogue-grid').getByTestId(`tile-${page.__ids[key]}`).click();
};
const tileSel = (key) => `[data-testid="catalogue-grid"] [data-testid^="tile-"] >> text=${key}`;
const ticket = (p) => p.getByTestId('ticket-panel');
const weighPanel = (p) => p.getByTestId('weigh-panel');
const choose =
  (grams, stable = true) =>
  (p) =>
    weigh(p, grams, stable);
export const addWeighed = (key, grams) => async (p) => {
  await tap(key)(p);
  await weighPanel(p).waitFor();
  await weigh(p, grams);
  await weighPanel(p).getByRole('button', { name: 'Ajouter au ticket' }).click();
};
export const basket = [tap('lentilles'), tap('lentilles'), addWeighed('pommes', 1240), tap('miel')];
export const withBasket = then(full, ...basket);
const longBasket = then(
  full,
  tap('confiture'),
  tap('lentilles'),
  tap('pates'),
  tap('miel'),
  tap('fraises'),
  addWeighed('pommes', 1240),
  addWeighed('carottes', 830),
  addWeighed('riz', 2150),
  addWeighed('amandes', 245),
  addWeighed('avoine', 500),
);
const pay = (p) => p.getByRole('button', { name: /^Encaisser/ }).click();
const discountBtn = (p) => ticket(p).getByRole('button', { name: 'Remise', exact: true }).click();
const digits = async (scope, keys) => {
  for (const k of keys) await scope.getByRole('button', { name: k, exact: true }).click();
};
export const swipe = (index) => async (p) => {
  const line = ticket(p)
    .locator('.kl-line')
    .nth(index)
    .locator('xpath=ancestor::*[contains(@class,"kl-swipe")]');
  await line.locator('.kl-swipe__fg').focus();
  await p.keyboard.press('ArrowLeft');
};
const lineButton = (re) => (p) => ticket(p).getByRole('button', { name: re }).click();
const hold = (p) => ticket(p).getByRole('button', { name: 'En attente', exact: true }).click();
const heldList = (p) => p.getByRole('button', { name: /^En attente \(\d+\)$/ }).click();
const twoHeld = then(full, tap('lentilles'), hold, tap('miel'), addWeighed('pommes', 900), hold);
/** Pins one product and waits for it: a second tap before the write lands would replace it. */
const pinned = (key) => async (page) => {
  await tap(key)(page);
  await page.getByTestId('pinned-zone').getByTestId(`tile-${page.__ids[key]}`).waitFor();
};
const pin = async (page) => {
  await page.getByTestId('pin-edit').click();
  for (const key of ['pommes', 'lentilles', 'pates', 'riz']) await pinned(key)(page);
  await page.getByTestId('pin-edit').click();
  await page.getByTestId('pinned-zone').getByTestId(`tile-${page.__ids.riz}`).waitFor();
};
const freeMode = (p) => click(p, 'Montant libre');
const presets = (p) =>
  kilo(p, (k) =>
    k.saveDiscountPresets([
      { id: 'voisin', label: 'Commerçant voisin', mode: 'percent', value: 1000 },
      { id: 'fin', label: 'Fin de marché', mode: 'percent', value: 3000 },
      { id: 'fidele', label: 'Geste fidélité', mode: 'amount', value: 2_000_000 },
    ]),
  );
const interrupted = then(full, tap('lentilles'), tap('miel'), async (page) => {
  await page.waitForTimeout(600);
  await open(page);
  await signIn(page);
  await page.getByTestId('recover-banner').waitFor();
  // Reloaded with the scale simulator: drop it and mount the section again, so that it never
  // depends on whether something happened to re-render the screen.
  await hideSimulator(page);
  await route(page, 'sale');
});
const manualWeight = then(
  sale(),
  (p) => kilo(p, (k) => k.setSetting('store.trial', 'pilot:bulk:1')),
  tap('pommes'),
  async (p) => {
    await weigh(p, 0);
    await click(p, 'Saisir le poids');
    await p.getByLabel('Poids saisi', { exact: true }).fill('0,742');
  },
);
const pommesLabel = async (p) => {
  await scan(p, labelCode('10001', 397));
  await ticket(p).locator('.kl-line').first().waitFor();
};
const outdated = then(
  full,
  async (p) => {
    await at(p, '2026-06-14T10:00:00+02:00');
    await kilo(
      p,
      async (k, id) => {
        const stock = await k.queries.stockByProduct();
        const lotId = stock.find((x) => x.productId === id).lots[0].lotId;
        const job = await k.queueWeighedLabel({ productId: id, lotId, netGrams: 1240 });
        await k.printLabels([job.id]);
      },
      p.__ids.pommes,
    );
    await at(p, NOW);
    await kilo(p, (k, id) => k.setManualPrice(id, 3_500_000), p.__ids.pommes);
  },
  pommesLabel,
);

const V = 'features/pos/SaleScreen.tsx';
const W = 'features/pos/WeighPanel.tsx';

export default flow('vente', 'Vente', V, (add) => {
  add('vide', 'Vente', 'aucun produit à vendre', sale({ data: 'none' }), {
    section: 'Grille de vente',
    viewports: BOTH,
  });
  add('ouverte', 'Vente', 'caisse ouverte, ticket vide', full, {
    viewports: BOTH,
    dark: true,
    next: { stepId: 'ticket', click: tileSel('Lentilles') },
  });
  add(
    'epingles',
    'Vente',
    'modification des produits épinglés',
    then(full, async (p) => {
      await p.getByTestId('pin-edit').click();
      await pinned('pommes')(p);
      await pinned('riz')(p);
    }),
    { reveal: '[data-testid="pinned-zone"]' },
  );
  add('epingles-remplies', 'Vente', 'zone épinglée remplie', then(full, pin), {
    variantOf: 'ouverte',
    reveal: '[data-testid="dynamic-slot"]',
  });
  add(
    'categorie',
    'Vente',
    'catégorie Vrac',
    then(full, async (p) =>
      p
        .getByRole('tab', { name: 'Vrac' })
        .or(p.getByRole('button', { name: 'Vrac', exact: true }))
        .first()
        .click(),
    ),
    { variantOf: 'ouverte', reveal: '[data-testid="catalogue-grid"]' },
  );
  add(
    'recherche',
    'Vente',
    'recherche avec résultats',
    then(full, async (p) => p.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('pa')),
    { variantOf: 'ouverte', reveal: '[data-testid="catalogue-grid"]' },
  );
  add(
    'recherche-vide',
    'Vente',
    'recherche sans résultat',
    then(full, async (p) =>
      p.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('kiwi'),
    ),
    { variantOf: 'ouverte', reveal: 'text=Aucun produit à vendre' },
  );
  add(
    'mentions',
    'Vente',
    'mentions légales manquantes (alerte gérant)',
    async (page, ctx) => {
      await till(page, ctx, { named: false, data: 'none', to: null });
      await kilo(page, (k) => k.setSetting('store.name', 'Épicerie du Marché'));
      await route(page, 'sale');
      await page.getByTestId('ticket-panel').waitFor();
    },
    { variantOf: 'vide' },
  );
  add('caissier', 'Vente', 'vue caissier : navigation réduite', sale({ as: CASHIER }), {
    variantOf: 'ouverte',
  });

  add('ticket', 'Vente', 'ticket ouvert, première ligne', then(full, tap('lentilles')), {
    section: 'Ticket',
    next: { stepId: 'ticket-lignes', click: tileSel('Miel') },
  });
  add('ticket-lignes', 'Vente', 'ticket ouvert, lignes à la pièce et pesée', withBasket, {
    viewports: BOTH,
    dark: true,
    next: { stepId: 'paiement', click: 'role=button[name=/^Encaisser/]' },
  });
  add('ticket-long', 'Vente', 'ticket long, noms de produits longs', longBasket, {
    variantOf: 'ticket-lignes',
    viewports: BOTH,
  });
  add('paiement', 'Vente', 'passage au paiement', then(withBasket, pay), {
    source: 'features/pos/PaymentView.tsx',
  });
  add(
    'vide-encaisser',
    'Vente',
    'encaissement d’un ticket vide refusé',
    then(full, tap('lentilles'), swipe(0), lineButton(/^Supprimer : /), pay),
    { variantOf: 'ticket' },
  );
  add(
    'sans-prix',
    'Vente',
    'produit scanné sans prix',
    then(full, async (p) => {
      await scan(p, '3760000000062');
      await p.getByText(/n’a pas de prix/).waitFor();
    }),
    { variantOf: 'ticket' },
  );
  add(
    'code-inconnu',
    'Vente',
    'code inconnu scanné',
    then(full, async (p) => {
      await scan(p, '9999999999994');
      await p.getByText(/^Code inconnu/).waitFor();
    }),
    { variantOf: 'ticket' },
  );
  add('rupture', 'Vente', 'produit en rupture (dialogue)', then(full, tap('courgettes')), {
    variantOf: 'ticket',
  });
  add('geste', 'Vente', 'actions d’une ligne après balayage', then(withBasket, swipe(0)), {
    next: { stepId: 'remise-ligne', click: 'role=button[name=/^Remise : /]' },
  });
  add(
    'ligne-annulee',
    'Vente',
    'ligne annulée, conservée barrée',
    then(withBasket, swipe(0), lineButton(/^Supprimer : /)),
    { variantOf: 'geste' },
  );
  add(
    'abandon',
    'Vente',
    'abandon du ticket (dialogue)',
    then(withBasket, (p) => click(p, 'Abandonner le ticket')),
    { next: { stepId: 'abandonne', click: 'role=dialog >> role=button[name="Abandonner"]' } },
  );
  add(
    'abandonne',
    'Vente',
    'ticket abandonné, confirmation',
    then(
      withBasket,
      (p) => click(p, 'Abandonner le ticket'),
      (p) => click(dialog(p), 'Abandonner'),
    ),
  );
  add(
    'non-protege',
    'Vente',
    'ticket non protégé : enregistrement local en échec',
    then(
      full,
      async (p) => {
        await p.evaluate(() => (window.__figmaFailDrafts = true));
      },
      tap('lentilles'),
      async (p) =>
        p
          .getByText(/non protégé/)
          .first()
          .waitFor(),
    ),
    { variantOf: 'ticket', source: V },
  );

  add(
    'pesee-attente',
    'Vente',
    'pesée, poids instable',
    then(full, tap('pommes'), choose(1240, false)),
    {
      section: 'Pesée',
      source: W,
      next: { stepId: 'pesee', click: '[data-testid="weigh-panel"]' },
    },
  );
  add('pesee', 'Vente', 'pesée, poids stable', then(full, tap('pommes'), choose(1240)), {
    source: W,
    viewports: BOTH,
    dark: true,
    next: { stepId: 'pesee-ajoutee', click: btn('Ajouter au ticket') },
  });
  add('pesee-balance', 'Vente', 'balance déconnectée', then(full, scaleOff, tap('pommes')), {
    source: W,
    variantOf: 'pesee',
  });
  add(
    'pesee-contenant',
    'Vente',
    'pesée avec contenant',
    then(full, tap('riz'), choose(1480), async (p) =>
      weighPanel(p)
        .getByRole('button', { name: /Bocal client/ })
        .or(weighPanel(p).getByRole('radio', { name: /Bocal client/ }))
        .first()
        .click(),
    ),
    { source: W, variantOf: 'pesee' },
  );
  add(
    'pesee-tare',
    'Vente',
    'tare saisie invalide',
    then(full, tap('riz'), choose(1480), async (p) => p.getByLabel('Tare saisie').fill('abc')),
    { source: W, variantOf: 'pesee', reveal: 'role=button[name="Fermer la pesée"]' },
  );
  add(
    'pesee-tare-haute',
    'Vente',
    'tare supérieure au poids',
    then(full, tap('amandes'), choose(150), async (p) => p.getByLabel('Tare saisie').fill('0,412')),
    { source: W, variantOf: 'pesee' },
  );
  add(
    'pesee-manuelle',
    'Vente',
    'poids saisi à la main, magasin d’essai (décision provisoire)',
    manualWeight,
    {
      source: `${W}, features/Provisional.tsx`,
      variantOf: 'pesee',
      reveal: '[data-testid="manual-weight"]',
    },
  );
  add(
    'pesee-manuelle-ligne',
    'Vente',
    'ligne au poids saisi (décision provisoire)',
    then(manualWeight, (p) => click(p, 'Ajouter le poids saisi')),
    { source: `${V}, features/Provisional.tsx`, variantOf: 'pesee-ajoutee' },
  );
  add(
    'pesee-ajoutee',
    'Vente',
    'ligne pesée ajoutée au ticket',
    then(full, addWeighed('pommes', 1240)),
    { viewports: BOTH },
  );
  add('etiquette', 'Vente', 'étiquette de pesée scannée', then(full, pommesLabel), {
    source: 'features/pos/printedLabel.ts, features/pos/SaleScreen.tsx',
    variantOf: 'pesee-ajoutee',
  });
  add(
    'etiquette-perimee',
    'Vente',
    'étiquette périmée, prix actuel appliqué (décision provisoire)',
    outdated,
    { source: `${V}, features/Provisional.tsx`, variantOf: 'pesee-ajoutee' },
  );

  add('libre', 'Vente', 'montant libre, saisie vide', then(full, freeMode), {
    section: 'Montant libre',
    source: 'features/pos/FreeAmountPanel.tsx',
    next: { stepId: 'libre-saisi', click: '[data-testid="free-panel"] >> role=button[name="5"]' },
  });
  add(
    'libre-saisi',
    'Vente',
    'montant libre saisi',
    then(full, freeMode, async (p) => digits(p.getByTestId('free-panel'), '350')),
    {
      source: 'features/pos/FreeAmountPanel.tsx',
      viewports: BOTH,
      next: {
        stepId: 'libre-ajoute',
        click: '[data-testid="free-panel"] >> role=button[name=/^Ajouter/]',
      },
    },
  );
  add(
    'libre-ajoute',
    'Vente',
    'ligne en montant libre ajoutée',
    then(full, freeMode, async (p) => {
      await digits(p.getByTestId('free-panel'), '350');
      await p
        .getByTestId('free-panel')
        .getByRole('button', { name: /^Ajouter/ })
        .click();
    }),
  );

  const D = 'features/pos/SaleScreen.tsx';
  add(
    'remise-ligne',
    'Vente',
    'remise sur une ligne (dialogue)',
    then(withBasket, swipe(0), lineButton(/^Remise : /)),
    { section: 'Remises', source: D },
  );
  add('remise', 'Vente', 'remise sur le ticket, sans valeur', then(withBasket, discountBtn), {
    source: D,
    next: { stepId: 'remise-pourcent', click: 'role=dialog >> role=button[name="1"]' },
  });
  add(
    'remise-pourcent',
    'Vente',
    'remise de 10 %',
    then(withBasket, discountBtn, (p) => digits(dialog(p), '10')),
    {
      source: D,
      next: { stepId: 'remise-appliquee', click: 'role=dialog >> role=button[name=/^Appliquer/]' },
    },
  );
  add(
    'remise-montant',
    'Vente',
    'remise en euros',
    then(withBasket, discountBtn, async (p) => {
      await click(dialog(p), 'Montant');
      await digits(dialog(p), '2');
    }),
    { source: D, variantOf: 'remise-pourcent' },
  );
  add(
    'remise-erreur',
    'Vente',
    'remise supérieure au total',
    then(withBasket, discountBtn, async (p) => {
      await click(dialog(p), 'Montant');
      await digits(dialog(p), '999');
    }),
    { source: D, variantOf: 'remise-pourcent' },
  );
  add(
    'remise-preselections',
    'Vente',
    'remises prédéfinies proposées',
    then(withBasket, presets, discountBtn),
    { source: D, variantOf: 'remise' },
  );
  add(
    'remise-appliquee',
    'Vente',
    'remise appliquée au ticket',
    then(withBasket, discountBtn, async (p) => {
      await digits(dialog(p), '10');
      await dialog(p)
        .getByRole('button', { name: /^Appliquer/ })
        .click();
    }),
    { source: D },
  );

  const H = 'features/pos/SaleScreen.tsx';
  add('en-attente', 'Vente', 'ticket mis en attente, confirmation', then(withBasket, hold), {
    section: 'Tickets en attente',
    source: H,
    next: { stepId: 'attente-liste', click: 'role=button[name=/^En attente \\(/]' },
  });
  add(
    'attente-liste',
    'Vente',
    'liste des tickets en attente (dialogue)',
    then(twoHeld, heldList),
    {
      source: H,
      next: { stepId: 'attente-reprise', click: 'role=button[name=/^Reprendre le ticket/]' },
    },
  );
  add('attente-vide', 'Vente', 'aucun ticket en attente', then(full, heldList), {
    source: H,
    variantOf: 'attente-liste',
  });
  add(
    'attente-bloquee',
    'Vente',
    'reprise impossible, un ticket est ouvert',
    then(twoHeld, tap('pates'), heldList),
    { source: H, variantOf: 'attente-liste' },
  );
  add(
    'attente-annuler',
    'Vente',
    'annulation d’un ticket en attente (dialogue)',
    then(twoHeld, heldList, async (p) =>
      p
        .getByRole('button', { name: /^Annuler le ticket/ })
        .first()
        .click(),
    ),
    { source: H, variantOf: 'attente-liste' },
  );
  add(
    'attente-reprise',
    'Vente',
    'ticket repris',
    then(twoHeld, heldList, async (p) =>
      p
        .getByRole('button', { name: /^Reprendre le ticket/ })
        .first()
        .click(),
    ),
    { source: H },
  );

  const R = 'features/pos/RecoverBanner.tsx, app/recovery.ts';
  add(
    'interrompu',
    'Vente',
    'ticket interrompu proposé à la récupération (décision provisoire)',
    interrupted,
    {
      section: 'Reprise après interruption',
      source: R,
      dark: true,
      next: { stepId: 'recupere', click: btn('Récupérer le ticket') },
    },
  );
  add(
    'recupere',
    'Vente',
    'ticket récupéré',
    then(interrupted, (p) => click(p, 'Récupérer le ticket')),
    { source: R },
  );
  add(
    'recupere-prix',
    'Vente',
    'ticket récupéré, prix modifié depuis',
    then(
      interrupted,
      async (p) => {
        const id = await kilo(
          p,
          async (k) =>
            (await k.queries.catalogue()).find((c) => c.product.name.startsWith('Lentilles'))
              .product.id,
        );
        await kilo(p, (k, i) => k.setManualPrice(i, 2_900_000), id);
      },
      (p) => click(p, 'Récupérer le ticket'),
    ),
    { source: R, variantOf: 'recupere' },
  );

  add(
    'bloquee',
    'Vente',
    'caisse bloquée sans clé de signature (gérant)',
    sale({ data: 'none', flags: { noSigner: true } }),
    { section: 'Caisse bloquée', source: 'features/pos/TillLocked.tsx' },
  );
  add(
    'bloquee-caissier',
    'Vente',
    'caisse bloquée, vue caissier',
    sale({ data: 'none', flags: { noSigner: true }, as: CASHIER }),
    { source: 'features/pos/TillLocked.tsx', variantOf: 'bloquee' },
  );
});
