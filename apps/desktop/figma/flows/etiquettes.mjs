// Labels: print queue, shelf weighing, repacking, templates.
import { at, CASHIER, click, dialog, kilo, scaleOff, till, weigh } from '../lib/app.mjs';
import { keepPaper, NOW } from '../lib/env.mjs';
import { btn, flow, then } from './common.mjs';

const labels =
  (data = 'full', extra = {}) =>
  async (page, ctx) => {
    const r = await till(page, ctx, { data, to: 'labels', ...extra });
    page.__ids = r.ids;
  };
const full = labels();
const tab = (name) => async (p) =>
  p.getByRole('group', { name: 'Sections des étiquettes' }).getByRole('button', { name }).click();
const weighTab = then(full, tab('Pesée en rayon'));
const repackTab = then(full, tab('Reconditionner'));
const templates = then(full, tab('Modèles'));
const printAll = async (p) => {
  await p
    .getByRole('button', { name: /^Tout imprimer/ })
    .last()
    .click();
};
const printed = then(full, keepPaper, printAll, async (p) =>
  p.locator('#root[data-figma-printed]').waitFor(),
);
const afterPrint = then(full, printAll, async (p) => {
  await p.getByTestId('queue-printed').waitFor();
});
const repackFill = (count, weight, ingredients) => async (p) => {
  await p.getByLabel('Nombre de sachets').fill(count);
  await p.getByLabel('Poids net par sachet').fill(weight);
  await p.getByLabel('Ingrédients').fill(ingredients);
};
const queueRepack = (p) => click(p, 'Mettre en file');
const grams =
  (n, stable = true) =>
  (p) =>
    weigh(p, n, stable);
const weighPrint = (p) => click(p, 'Peser et imprimer');
const pickLot = (name) => async (p) => {
  const select = p.getByLabel('Produit et lot');
  const value = await select.locator('option', { hasText: name }).getAttribute('value');
  await select.selectOption(value);
};
/** A new price after labels were printed: the shelf labels are to be replaced. */
const replaced = then(afterPrint, async (p) => {
  await at(p, NOW);
  await kilo(p, (k, id) => k.setManualPrice(id, 3_500_000), p.__ids.pommes);
});
const Q = 'features/labels/PrintQueue.tsx';
const W = 'features/labels/ShelfWeighing.tsx';
const R = 'features/labels/RepackForm.tsx';
const T = 'features/labels/TemplateEditor.tsx';

export default flow('etiquettes', 'Étiquettes', 'features/labels/LabelsScreen.tsx', (add) => {
  add('vide', 'File d’impression', 'file vide', labels('none'), {
    section: 'File d’impression',
    source: Q,
  });
  add('file', 'File d’impression', 'étiquettes à imprimer', full, {
    source: Q,
    dark: true,
    next: { stepId: 'planche', click: 'role=button[name=/^Tout imprimer/] >> nth=-1' },
  });
  add('planche', 'Planche d’étiquettes', 'envoyée à l’imprimante', printed, {
    source:
      'features/labels/LabelSheet.tsx, features/labels/LabelView.tsx, features/labels/usePrinting.ts',
  });
  add('imprimees', 'File d’impression', 'après impression', afterPrint, {
    source: Q,
    reveal: '[data-testid="queue-printed"]',
    next: { stepId: 'historique', click: '[data-testid="queue-printed"] >> role=button >> nth=0' },
  });
  add(
    'historique',
    'File d’impression',
    'historique d’une étiquette, prix figé (dialogue)',
    then(
      afterPrint,
      async (p) => p.getByTestId('queue-printed').getByRole('button').first().click(),
      async (p) => dialog(p).waitFor(),
    ),
    { source: 'features/labels/PrintHistory.tsx' },
  );
  add(
    'a-remplacer',
    'File d’impression',
    'étiquettes à remplacer après changement de prix',
    replaced,
    { source: Q, variantOf: 'file' },
  );
  add('caissier', 'File d’impression', 'vue caissier', labels('full', { as: CASHIER }), {
    source: 'features/labels/LabelsScreen.tsx',
    variantOf: 'file',
  });

  add(
    'pesee',
    'Pesée en rayon',
    'produit et lot, en attente du poids',
    then(weighTab, grams(0, false)),
    {
      section: 'Pesée en rayon',
      source: W,
      next: { stepId: 'pesee-stable', click: '[data-testid="shelf-weight"]' },
    },
  );
  add(
    'pesee-instable',
    'Pesée en rayon',
    'poids instable',
    then(full, tab('Pesée en rayon'), grams(486, false)),
    { source: W, variantOf: 'pesee' },
  );
  add(
    'pesee-deconnectee',
    'Pesée en rayon',
    'balance déconnectée',
    then(full, scaleOff, tab('Pesée en rayon')),
    { source: W, variantOf: 'pesee' },
  );
  add(
    'pesee-stable',
    'Pesée en rayon',
    'poids stable',
    then(weighTab, pickLot('Pommes'), grams(486)),
    { source: W, next: { stepId: 'pesee-imprimee', click: btn('Peser et imprimer') } },
  );
  add(
    'pesee-imprimee',
    'Planche d’étiquettes',
    'étiquette de pesée envoyée à l’imprimante',
    then(weighTab, pickLot('Pommes'), keepPaper, grams(486), weighPrint, async (p) =>
      p.locator('#root[data-figma-printed]').waitFor(),
    ),
    { source: `${W}, features/labels/LabelSheet.tsx` },
  );
  add(
    'pesee-faite',
    'Pesée en rayon',
    'étiquette imprimée, confirmation à l’écran',
    then(weighTab, pickLot('Pommes'), grams(486), weighPrint, async (p) =>
      p.getByText('Le poids est celui de la balance, sans arrondi.').waitFor(),
    ),
    { source: W, variantOf: 'pesee-stable' },
  );
  add(
    'pesee-refusee',
    'Pesée en rayon',
    'impression refusée : produit sans code article',
    then(weighTab, grams(486), weighPrint),
    { source: W, variantOf: 'pesee-stable' },
  );
  add(
    'pesee-vide',
    'Pesée en rayon',
    'aucun lot à peser',
    then(labels('none'), tab('Pesée en rayon')),
    { source: W, variantOf: 'pesee' },
  );

  add('recond', 'Reconditionner', 'formulaire vierge', repackTab, {
    section: 'Reconditionner',
    source: R,
    next: { stepId: 'recond-saisi', click: 'role=textbox[name="Nombre de sachets"]' },
  });
  add(
    'recond-saisi',
    'Reconditionner',
    'sachets saisis',
    then(repackTab, repackFill('12', '0,25', 'Amandes décortiquées')),
    { source: R, next: { stepId: 'recond-file', click: btn('Mettre en file') } },
  );
  add(
    'recond-erreur',
    'Reconditionner',
    'nombre de sachets manquant',
    then(repackTab, queueRepack),
    { source: R, variantOf: 'recond-saisi' },
  );
  add(
    'recond-poids',
    'Reconditionner',
    'poids invalide',
    then(repackTab, repackFill('12', 'abc', 'Amandes'), queueRepack),
    { source: R, variantOf: 'recond-saisi' },
  );
  add(
    'recond-ingredients',
    'Reconditionner',
    'ingrédients manquants',
    then(repackTab, repackFill('12', '0,25', ''), queueRepack),
    { source: R, variantOf: 'recond-saisi' },
  );
  add(
    'recond-file',
    'Reconditionner',
    'ajouté à la file',
    then(repackTab, repackFill('12', '0,25', 'Amandes décortiquées'), queueRepack),
    { source: R },
  );
  add(
    'recond-vide',
    'Reconditionner',
    'aucun lot à reconditionner',
    then(labels('none'), tab('Reconditionner')),
    { source: R, variantOf: 'recond' },
  );

  add('modele', 'Modèles', 'modèle d’étiquette et aperçu', templates, {
    section: 'Modèles',
    source: T,
    next: { stepId: 'modele-enregistre', click: btn('Enregistrer le modèle') },
  });
  add(
    'modele-enregistre',
    'Modèles',
    'modèle enregistré',
    then(templates, (p) => click(p, 'Enregistrer le modèle')),
    { source: T },
  );
  add(
    'modele-erreur',
    'Modèles',
    'dimensions invalides',
    then(templates, async (p) => p.getByLabel('Largeur du papier').fill('0')),
    { source: T, variantOf: 'modele' },
  );
  add(
    'modele-caissier',
    'Modèles',
    'enregistrement réservé au gérant (permission)',
    then(labels('full', { as: CASHIER }), tab('Modèles')),
    { source: T, variantOf: 'modele' },
  );
});
