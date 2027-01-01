// Pricing: calculator, prices to validate, margin rules, history.
import { click, kilo, till } from '../lib/app.mjs';
import { btn, flow, then } from './common.mjs';

const prices =
  (data = 'full') =>
  async (page, ctx) => {
    const r = await till(page, ctx, { data, to: 'prices' });
    page.__ids = r.ids;
  };
const full = prices();
const tab = (name) => async (p) =>
  p.getByRole('group', { name: 'Sections du prix' }).getByRole('button', { name }).click();
const calc = then(full, tab('Calculateur'));
const parcel = (price, qty) => async (p) => {
  await p.getByLabel('Prix du colis HT').fill(price);
  await p.getByLabel(/^Quantité nette/).fill(qty);
};
const filled = then(calc, parcel('42,00', '10'));
const queue = then(full, tab(/^Prix à valider/));
const firstCard = (p) => p.locator('[data-testid^="review-"]').first();
const accept = async (p) => firstCard(p).getByRole('button', { name: 'Accepter' }).click();
const adjust = async (p) => firstCard(p).getByRole('button', { name: 'Ajuster' }).click();
const rules = then(full, tab('Règles'));
const level = (name) => async (p) =>
  p.getByRole('group', { name: 'Niveau de la règle' }).getByRole('button', { name }).click();
const margins = (target, floor) => async (p) => {
  await p.getByLabel('Marge cible').first().fill(target);
  await p.getByLabel('Marge plancher').first().fill(floor);
};
const saveRule = (p) => click(p, 'Enregistrer la règle');
const history = then(full, tab('Historique'));

const C = 'features/pricing/Calculator.tsx';
const Q = 'features/pricing/ReviewQueue.tsx';
const R = 'features/pricing/Rules.tsx';
const H = 'features/pricing/History.tsx';

export default flow('tarification', 'Tarification', 'features/pricing/PricingScreen.tsx', (add) => {
  add('calcul', 'Calculateur', 'en attente du prix du colis', calc, {
    section: 'Calculateur',
    source: C,
    dark: true,
    next: { stepId: 'calcul-prix', click: 'role=textbox[name="Prix du colis HT"]' },
  });
  add('calcul-prix', 'Calculateur', 'prix calculé et détaillé', filled, {
    source: C,
    next: { stepId: 'calcul-valide', click: 'role=button[name=/^Valider ce prix/]' },
  });
  add(
    'calcul-valide',
    'Calculateur',
    'prix validé',
    then(filled, async (p) => p.getByRole('button', { name: /^Valider ce prix/ }).click()),
    { source: C },
  );
  add(
    'calcul-erreur',
    'Calculateur',
    'freinte invalide',
    then(filled, async (p) => p.getByLabel('Freinte').fill('150')),
    { source: C, variantOf: 'calcul-prix' },
  );

  add('file', 'Prix à valider', 'propositions après réception', queue, {
    section: 'Prix à valider',
    source: Q,
    dark: true,
    next: { stepId: 'accepte', click: 'role=button[name="Accepter"] >> nth=0' },
  });
  add('accepte', 'Prix à valider', 'prix accepté', then(queue, accept), { source: Q });
  add('ajuste', 'Prix à valider', 'ajustement d’une proposition', then(queue, adjust), {
    source: Q,
    variantOf: 'file',
  });
  add(
    'ajuste-plancher',
    'Prix à valider',
    'ajustement sous le plancher refusé',
    then(
      queue,
      async (p) => {
        await kilo(p, (k) =>
          k.savePriceRule({
            level: 'store',
            targetMarginBps: 3500,
            floorMarginBps: 2000,
            stepMicros: 50_000,
          }),
        );
      },
      adjust,
      async (p) => p.getByLabel('Nouveau prix').fill('0,10'),
      (p) => click(p, 'Appliquer'),
    ),
    { source: Q, variantOf: 'file' },
  );
  add(
    'ignore',
    'Prix à valider',
    'proposition ignorée',
    then(queue, async (p) => firstCard(p).getByRole('button', { name: 'Ignorer' }).click()),
    { source: Q, variantOf: 'accepte' },
  );
  add(
    'file-vide',
    'Prix à valider',
    'rien à valider',
    then(prices('none'), tab(/^Prix à valider/)),
    { source: Q, variantOf: 'file' },
  );

  add('regles', 'Règles de marge', 'règle du magasin', rules, {
    section: 'Règles, frais et freinte',
    source: R,
    next: { stepId: 'regle-enregistree', click: btn('Enregistrer la règle') },
  });
  add(
    'regle-enregistree',
    'Règles de marge',
    'règle enregistrée',
    then(rules, margins('35', '20'), saveRule),
    { source: R },
  );
  add(
    'regle-erreur',
    'Règles de marge',
    'pourcentage invalide, enregistrement désactivé',
    then(rules, margins('150', '20')),
    { source: R, variantOf: 'regles' },
  );
  add(
    'regle-plancher',
    'Règles de marge',
    'plancher supérieur à la cible, enregistrement désactivé',
    then(rules, margins('20', '35')),
    { source: R, variantOf: 'regles' },
  );
  add(
    'regle-categorie',
    'Règles de marge',
    'règle par catégorie',
    then(rules, level('Catégorie')),
    { source: R, variantOf: 'regles' },
  );
  add('regle-produit', 'Règles de marge', 'règle par produit', then(rules, level('Produit')), {
    source: R,
    variantOf: 'regles',
  });
  add('frais', 'Règles de marge', 'frais d’approche et freinte', rules, {
    source: R,
    variantOf: 'regles',
    reveal: 'text=Freinte par produit',
  });
  add(
    'frais-enregistres',
    'Règles de marge',
    'frais d’approche enregistrés',
    then(
      rules,
      async (p) => p.getByLabel('Frais d’approche').fill('4'),
      (p) => click(p, 'Enregistrer les frais'),
      async (p) => p.getByText('Frais d’approche enregistrés.').first().waitFor(),
    ),
    { source: R, variantOf: 'regle-enregistree', reveal: 'text=Frais d’approche enregistrés.' },
  );

  add('historique', 'Historique', 'coûts, prix et marges', history, {
    section: 'Historique',
    source: H,
  });
  add(
    'historique-vide',
    'Historique',
    'aucun coût relevé',
    then(prices('none'), tab('Historique')),
    { source: H, variantOf: 'historique' },
  );
});
