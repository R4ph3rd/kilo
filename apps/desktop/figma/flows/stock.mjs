// Stock: DLC alerts, filters, thresholds, losses, new product, bulk bins.
import { click, dialog, till } from '../lib/app.mjs';
import { flow, then } from './common.mjs';

const stock =
  (data = 'full') =>
  async (page, ctx) => {
    await till(page, ctx, { data, to: 'stock' });
    await page.getByTestId('stock-toolbar').waitFor();
  };
const full = stock();
const toolbar = (p) => p.getByTestId('stock-toolbar');
const chip = (name) => async (p) => toolbar(p).getByRole('button', { name }).click();
const search = (text) => async (p) => toolbar(p).getByRole('searchbox').fill(text);
const openFor = (label, product) => async (p) =>
  p.getByRole('button', { name: `${label} : ${product}` }).click();
const loss = openFor('Enregistrer une perte', 'Pommes Gala');
const settings = openFor('Réglages du stock', 'Riz complet');
const record = (qty, reason) => async (p) => {
  const d = dialog(p);
  await d.getByLabel(/^Quantité perdue/).fill(qty);
  await d.getByLabel('Motif').fill(reason);
};
const confirmLoss = async (p) =>
  dialog(p).getByRole('button', { name: 'Enregistrer la perte' }).click();
const newBin = (code) => async (p) => {
  await p.getByLabel('Code du bac').fill(code);
  await click(p, 'Créer le bac');
};
const newProduct = then(
  full,
  (p) => click(p, 'Nouveau produit'),
  async (p) => p.getByTestId('product-form').waitFor(),
);

const S = 'features/stock/StockScreen.tsx';

export default flow('stock', 'Stock', S, (add) => {
  add('vide', 'Stock', 'aucun stock ni bac', stock('none'), { section: 'Stock par produit' });
  add('liste', 'Stock', 'stock par produit et lots à écouler', full, {
    dark: true,
    next: {
      stepId: 'sous-seuil',
      click: '[data-testid="stock-toolbar"] >> role=button[name="Sous le seuil"]',
    },
  });
  add('sous-seuil', 'Stock', 'filtre « Sous le seuil »', then(full, chip('Sous le seuil')));
  add('par-dlc', 'Stock', 'tri « Par DLC »', then(full, chip('Par DLC')), {
    variantOf: 'sous-seuil',
  });
  add('recherche', 'Stock', 'recherche d’un produit', then(full, search('pom')), {
    variantOf: 'liste',
  });
  add('recherche-vide', 'Stock', 'aucun produit ne correspond', then(full, search('kiwi')), {
    variantOf: 'liste',
  });

  add('perte', 'Stock', 'enregistrer une perte (dialogue)', then(full, loss), {
    section: 'Pertes et seuils',
    next: { stepId: 'perte-saisie', click: 'role=dialog >> role=textbox[name="Motif"]' },
  });
  add(
    'perte-saisie',
    'Stock',
    'perte saisie (dialogue)',
    then(full, loss, record('1,5', 'Fruits abîmés')),
    {
      next: {
        stepId: 'perte-faite',
        click: 'role=dialog >> role=button[name="Enregistrer la perte"]',
      },
    },
  );
  add('perte-quantite', 'Stock', 'quantité manquante', then(full, loss, confirmLoss), {
    variantOf: 'perte-saisie',
  });
  add('perte-motif', 'Stock', 'motif manquant', then(full, loss, record('1', ''), confirmLoss), {
    variantOf: 'perte-saisie',
  });
  add(
    'perte-trop',
    'Stock',
    'quantité supérieure au lot',
    then(full, loss, record('999', 'Casse'), confirmLoss),
    { variantOf: 'perte-saisie' },
  );
  add(
    'perte-faite',
    'Stock',
    'perte enregistrée',
    then(full, loss, record('1,5', 'Fruits abîmés'), confirmLoss),
  );
  add('seuil', 'Stock', 'réglages de stock d’un produit (dialogue)', then(full, settings));

  add('nouveau', 'Nouveau produit', 'fiche vierge', newProduct, {
    section: 'Nouveau produit',
    source: `${S}, features/receiving/ProductForm.tsx`,
  });
  add(
    'nouveau-erreurs',
    'Nouveau produit',
    'champs obligatoires manquants',
    then(newProduct, async (p) =>
      p.getByTestId('product-form').getByRole('button', { name: 'Créer le produit' }).click(),
    ),
    { variantOf: 'nouveau', reveal: 'role=button[name="Créer le produit"]' },
  );
  add(
    'nouveau-cree',
    'Stock',
    'produit créé',
    then(newProduct, async (p) => {
      const f = p.getByTestId('product-form');
      await f.getByLabel('Nom du produit').fill('Noisettes du Piémont');
      await f.getByRole('button', { name: 'Vrac', exact: true }).click();
      await f.getByLabel('Aucun allergène').check();
      await f.getByRole('button', { name: 'Créer le produit' }).click();
      await p.getByText(/Produit « Noisettes du Piémont » créé/).waitFor();
    }),
  );

  add('bacs', 'Stock', 'bacs de vrac, pleins et vides', full, {
    section: 'Bacs de vrac',
    reveal: '.kl-bin >> nth=-1',
    next: { stepId: 'remplir', click: 'role=button[name="Remplir"] >> nth=0' },
  });
  add('bacs-aucun', 'Stock', 'aucun bac', stock('none'), {
    variantOf: 'bacs',
    reveal: 'role=button[name="Créer le bac"]',
  });
  add(
    'bac-cree',
    'Stock',
    'bac créé',
    then(full, newBin('B-05'), async (p) => p.getByText('Bac B-05 créé.').waitFor()),
    { variantOf: 'bacs', reveal: 'text=Bac B-05 créé.' },
  );
  add('bac-refuse', 'Stock', 'code de bac déjà utilisé', then(full, newBin('B-01')), {
    variantOf: 'bacs',
    reveal: 'role=button[name="Créer le bac"]',
  });
  add(
    'remplir',
    'Stock',
    'remplir un bac (dialogue)',
    then(full, async (p) => p.getByRole('button', { name: 'Remplir' }).first().click()),
  );
  add(
    'remplir-sans-lot',
    'Stock',
    'aucun lot à verser',
    then(
      stock('none'),
      newBin('B-05'),
      async (p) => p.getByRole('button', { name: 'Remplir' }).first().click(),
      async (p) => dialog(p).getByRole('button', { name: 'Remplir le bac' }).click(),
    ),
    { variantOf: 'remplir' },
  );
});
