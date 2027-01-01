/* global crypto */
// Opening the store: legal mentions, setup gate, trial dataset.
import { CASHIER, click, dialog, kilo, route, till } from '../lib/app.mjs';
import { btn, flow, then } from './common.mjs';

const fresh = (page, ctx) => till(page, ctx, { named: false, data: 'none' });
const cashier = (page, ctx) => till(page, ctx, { named: false, data: 'none', as: CASHIER });
const settings = (page, ctx) => till(page, ctx, { data: 'none', to: 'settings' });
const trialPanel = async (p) => p.getByTestId('trial-panel').scrollIntoViewIfNeeded();
const askTrial = then(settings, trialPanel, async (p) =>
  p
    .getByTestId('trial-panel')
    .getByRole('button', { name: /^Charger/ })
    .click(),
);
const confirmTrial = async (p) =>
  dialog(p)
    .getByRole('button', { name: /^Charger/ })
    .click();
/** The confirmed load is held at its first hash: the blocking dialog stays. */
const loading = then(
  askTrial,
  async (p) => {
    await p.evaluate(() => {
      crypto.subtle.digest = () => new Promise(() => {});
    });
  },
  confirmTrial,
  async (p) => p.getByTestId('trial-blocker').waitFor(),
);

const S = 'features/settings/StoreSetupGuide.tsx';
const T = 'features/settings/TrialDatasetPanel.tsx';

export default flow('ouverture', 'Ouverture du magasin', S, (add) => {
  add('accueil', 'Mise en route', 'caisse fermée tant que le magasin n’est pas renseigné', fresh, {
    section: 'Renseigner le magasin',
    source: `App.tsx, ${S}`,
    dark: true,
    next: { stepId: 'nom-manquant', click: btn('Enregistrer le magasin') },
  });
  add(
    'nom-manquant',
    'Mise en route',
    'nom du magasin manquant',
    then(fresh, async (p) => {
      await click(p, 'Enregistrer le magasin');
      await p.getByText('Saisissez le nom du magasin pour ouvrir la caisse.').first().waitFor();
    }),
    { next: { stepId: 'rempli', click: 'role=textbox[name=/^Nom du magasin/]' } },
  );
  add(
    'rempli',
    'Mise en route',
    'mentions saisies',
    then(fresh, async (p) => {
      await p.getByLabel('Nom du magasin (obligatoire)').fill('Épicerie du Marché');
      await p.getByLabel(/^Adresse du magasin/).fill('12 place du Marché; 34000 Montpellier');
      await p.getByLabel('N° SIRET du magasin').fill('552 100 554 00013');
      await p.getByLabel('N° de TVA du magasin').fill('FR 40 552100554');
    }),
    { next: { stepId: 'enregistre', click: btn('Enregistrer le magasin') } },
  );
  add(
    'enregistre',
    'Vente',
    'magasin enregistré, la vente s’ouvre',
    then(fresh, async (p) => {
      await p.getByLabel('Nom du magasin (obligatoire)').fill('Épicerie du Marché');
      await click(p, 'Enregistrer le magasin');
      await p.getByTestId('ticket-panel').waitFor();
    }),
  );
  add(
    'caissier',
    'Vente',
    'configuration incomplète, vue par un caissier (accès refusé)',
    then(cashier, async (p) => p.getByTestId('setup-incomplete').waitFor()),
    { variantOf: 'accueil', source: 'App.tsx' },
  );
  add(
    'bandeau',
    'Stock',
    'rappel de configuration incomplète sur les autres écrans',
    then(fresh, (p) => route(p, 'stock')),
    { variantOf: 'accueil', source: 'App.tsx' },
  );

  add('essai', 'Réglages', 'jeu de données d’essai proposé', then(settings, trialPanel), {
    section: 'Charger un magasin d’essai',
    source: T,
    next: { stepId: 'essai-confirmation', click: 'role=button[name=/^Charger/]' },
  });
  add(
    'essai-primeur',
    'Réglages',
    'jeu de données primeur choisi',
    then(settings, trialPanel, async (p) =>
      p.getByTestId('trial-panel').getByRole('button', { name: 'Primeur' }).click(),
    ),
    { source: T, variantOf: 'essai' },
  );
  add('essai-confirmation', 'Réglages', 'confirmation du chargement (dialogue)', askTrial, {
    source: T,
    next: { stepId: 'essai-chargement', click: 'role=dialog >> role=button[name=/^Charger/]' },
  });
  add('essai-chargement', 'Réglages', 'chargement en cours, interface bloquée', loading, {
    source: T,
  });
  add(
    'essai-refus',
    'Réglages',
    'magasin non vide, chargement refusé',
    async (page, ctx) => {
      await till(page, ctx, { data: 'catalogue', to: 'settings' });
      await trialPanel(page);
    },
    { source: T, variantOf: 'essai' },
  );
  add(
    'badge',
    'Vente',
    'magasin d’essai signalé dans la barre',
    async (page, ctx) => {
      await till(page, ctx, { data: 'none', to: null });
      await kilo(page, (k) => k.setSetting('store.trial', 'pilot:bulk:1'));
      await route(page, 'sale');
      await page.getByTestId('trial-badge').waitFor();
    },
    { source: 'App.tsx' },
  );
});
