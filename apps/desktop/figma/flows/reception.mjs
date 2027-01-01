// Receiving: delivery list, scan, product creation, lot and date blocking, bins, validation.
import { click, scan, till } from '../lib/app.mjs';
import { json } from '../lib/mocks.mjs';
import { btn, flow, then } from './common.mjs';

const SUPPLIER = 'Terres du Sud';
const list =
  (data = 'full') =>
  async (page, ctx) => {
    const r = await till(page, ctx, { data, to: 'reception' });
    page.__ids = r.ids;
    await page.getByLabel('N° du bon de livraison').waitFor();
  };
const full = list();
const pickSupplier = (name) => async (p) =>
  p.getByLabel('Fournisseur', { exact: true }).selectOption(name);
const openDelivery =
  (supplier = SUPPLIER) =>
  async (p) => {
    await pickSupplier(supplier)(p);
    await p.getByLabel('N° du bon de livraison').fill('BL-2026-057');
    await click(p, 'Ouvrir la réception');
    await p.getByRole('button', { name: 'Retour aux réceptions' }).waitFor();
  };
const work = then(full, openDelivery());
const editor = (p) => p.getByTestId('line-editor');
const form = (p) => p.getByTestId('product-form');
const scanned = (code, wait) => async (p) => {
  await scan(p, code);
  await wait(p).waitFor();
};
const FRAISES = '3760000000055';
const LENTILLES = '3760000000017';
const NEW_CODE = '3700000009993';
const known = then(work, scanned(FRAISES, editor));
const fill = async (p) => {
  await editor(p).getByLabel('N° de lot').fill('FR-1506');
  await editor(p).getByLabel('DLC / DDM').fill('18/06/2026');
  await editor(p).getByLabel('Prix du colis HT').fill('20,00');
};
const confirm = async (p) => {
  await editor(p).getByRole('button', { name: 'Confirmer la ligne' }).click();
  await editor(p).waitFor({ state: 'hidden' });
};
const withLine = then(known, fill, confirm);
const noLot = then(
  known,
  async (p) => {
    await editor(p).getByLabel('Prix du colis HT').fill('20,00');
    await editor(p).getByLabel('N° de lot').fill('');
    await editor(p).getByLabel('DLC / DDM').fill('');
  },
  confirm,
);
const validate = (p) => click(p, 'Valider la réception');
const offline = async (p) => {
  await p.context().setOffline(true);
};
const off =
  (body, status = 200) =>
  async (p) => {
    await p.route('**/world.openfoodfacts.org/**', (route) => json(route, body, status));
  };
const OFF_FOUND = {
  status: 1,
  product: {
    code: NEW_CODE,
    product_name_fr: 'Compote de pommes sans sucres ajoutés',
    brands: 'Vergers du Midi',
    categories_tags: ['fr:compotes'],
    allergens_tags: [],
    quantity: '630 g',
    origins: 'France',
  },
};
const unknown = (mock) => then(work, mock, scanned(NEW_CODE, form));
const search = then(work, (p) => click(p, 'Chercher par nom'));
const binLine = then(
  full,
  openDelivery('Maison Vrac'),
  (p) => click(p, 'Chercher par nom'),
  async (p) => {
    await p.getByLabel('Nom du produit').fill('riz');
    await p
      .getByRole('button', { name: /^Riz complet/ })
      .first()
      .click();
    await editor(p).getByLabel('N° de lot').fill('RZ-2606');
    await editor(p).getByLabel('DLC / DDM').fill('28/02/2027');
    await editor(p).getByLabel('Prix du colis HT').fill('21,00');
  },
  confirm,
);

const bin = async (p) => scan(p, 'KILO-BIN:B-04');
const S = 'features/receiving/DeliveryStart.tsx';
const W = 'features/receiving/Workspace.tsx';
const L = 'features/receiving/LineEditor.tsx';
const F = 'features/receiving/ProductForm.tsx, features/receiving/Workspace.tsx';

export default flow('reception', 'Réception', S, (add) => {
  add('vide', 'Réception', 'aucune réception', list('none'), { section: 'Bons de livraison' });
  add('liste', 'Réception', 'nouvelle réception et historique', full, {
    dark: true,
    next: { stepId: 'fournisseur', click: btn('Nouveau fournisseur') },
  });
  add(
    'fournisseur',
    'Réception',
    'nouveau fournisseur',
    then(
      full,
      (p) => click(p, 'Nouveau fournisseur'),
      async (p) => p.getByLabel('Nom du fournisseur').fill('Ferme des Garrigues'),
    ),
    { next: { stepId: 'saisie', click: btn('Créer le fournisseur') } },
  );
  add(
    'saisie',
    'Réception',
    'bon de livraison saisi',
    then(full, pickSupplier(SUPPLIER), async (p) =>
      p.getByLabel('N° du bon de livraison').fill('BL-2026-057'),
    ),
    { next: { stepId: 'ouverte', click: btn('Ouvrir la réception') } },
  );
  add(
    'sans-fournisseur',
    'Réception',
    'fournisseur manquant',
    then(full, (p) => click(p, 'Ouvrir la réception')),
    { variantOf: 'saisie' },
  );
  add(
    'sans-numero',
    'Réception',
    'numéro de bon manquant',
    then(full, pickSupplier(SUPPLIER), (p) => click(p, 'Ouvrir la réception')),
    { variantOf: 'saisie' },
  );
  add(
    'detail',
    'Réception',
    'détail d’une réception validée (dialogue)',
    then(full, async (p) => p.getByRole('button', { name: 'Détail' }).first().click()),
    { source: `${S}, features/receiving/DeliveryDetail.tsx`, variantOf: 'liste' },
  );
  add(
    'en-cours',
    'Réception',
    'réception ouverte à reprendre',
    then(work, (p) => click(p, 'Retour aux réceptions')),
    { variantOf: 'liste' },
  );

  add('ouverte', 'Réception', 'attente du premier colis', work, {
    section: 'Scanner',
    source: W,
    next: { stepId: 'reconnu', click: 'role=textbox[name="Code scanné"]' },
  });
  add('reconnu', 'Réception', 'colis reconnu, ligne à compléter', known, {
    source: L,
    next: { stepId: 'complete', click: 'role=textbox[name="N° de lot"]' },
  });
  add('complete', 'Réception', 'lot, date et prix saisis', then(known, fill), {
    source: L,
    next: { stepId: 'ligne', click: btn('Confirmer la ligne') },
  });
  add(
    'date-invalide',
    'Réception',
    'format de date invalide',
    then(
      known,
      fill,
      async (p) => editor(p).getByLabel('DLC / DDM').fill('18-06'),
      async (p) => editor(p).getByRole('button', { name: 'Confirmer la ligne' }).click(),
    ),
    { source: L, variantOf: 'complete' },
  );
  add(
    'gs1',
    'Réception',
    'code GS1-128 lu : lot et date préremplis',
    then(work, scanned('010376000000005517260622' + '10FR-2206', editor)),
    { source: `${L}, ${W}`, variantOf: 'reconnu' },
  );
  add(
    'rejete',
    'Réception',
    'code illisible refusé',
    then(work, async (p) => {
      await scan(p, '0103760000000059');
      await p
        .getByText(/refusé|invalide|illisible/i)
        .first()
        .waitFor();
    }),
    { source: W, variantOf: 'reconnu' },
  );
  add('ligne', 'Réception', 'ligne ajoutée à la réception', withLine, {
    source: W,
    next: { stepId: 'validee', click: btn('Valider la réception') },
  });

  add('lot-manquant', 'Réception', 'ligne préemballée sans lot ni date', noLot, {
    section: 'Blocage lot et DLC/DDM',
    source: W,
    next: { stepId: 'bloquee', click: btn('Valider la réception') },
  });
  add(
    'bloquee',
    'Réception',
    'validation bloquée : lot et DLC/DDM obligatoires',
    then(noLot, validate),
    { source: `${W}, ${L}`, reveal: 'text=/ligne\\(s\\) à corriger/' },
  );

  add('recherche', 'Réception', 'recherche par nom', search, {
    section: 'Code inconnu et recherche',
    source: 'features/receiving/NameSearch.tsx',
  });
  add(
    'recherche-resultats',
    'Réception',
    'résultats de la recherche par nom',
    then(search, async (p) => p.getByLabel('Nom du produit').fill('pom')),
    { source: 'features/receiving/NameSearch.tsx', variantOf: 'recherche' },
  );
  add(
    'recherche-vide',
    'Réception',
    'aucun produit trouvé, créer la fiche',
    then(search, async (p) => p.getByLabel('Nom du produit').fill('kiwi')),
    { source: 'features/receiving/NameSearch.tsx', variantOf: 'recherche' },
  );
  add(
    'autre-fournisseur',
    'Réception',
    'produit connu chez un autre fournisseur',
    then(
      work,
      scanned(LENTILLES, (p) => p.getByTestId('reference-form').or(editor(p)).first()),
    ),
    {
      source: 'features/receiving/SupplierReferenceForm.tsx, features/receiving/Workspace.tsx',
      variantOf: 'reconnu',
    },
  );
  add('nouveau-off', 'Réception', 'fiche préremplie par Open Food Facts', unknown(off(OFF_FOUND)), {
    source: F,
    next: { stepId: 'nouveau-erreurs', click: btn('Créer le produit') },
  });
  add(
    'nouveau-introuvable',
    'Réception',
    'code absent d’Open Food Facts',
    unknown(off({ status: 0 }, 404)),
    { source: F, variantOf: 'nouveau-off' },
  );
  add('nouveau-indisponible', 'Réception', 'Open Food Facts en erreur', unknown(off({}, 500)), {
    source: F,
    variantOf: 'nouveau-off',
  });
  add('nouveau-hors-ligne', 'Réception', 'hors ligne, fiche à saisir', unknown(offline), {
    source: F,
    variantOf: 'nouveau-off',
  });
  add(
    'nouveau-erreurs',
    'Réception',
    'champs obligatoires manquants',
    then(unknown(off({ status: 0 }, 404)), async (p) =>
      form(p).getByRole('button', { name: 'Créer le produit' }).click(),
    ),
    { source: F, reveal: 'role=button[name="Créer le produit"]' },
  );

  add('bac-vide', 'Réception', 'bac scanné sans ligne en vrac', then(work, bin), {
    section: 'Bacs',
    source: W,
  });
  add(
    'bac-inconnu',
    'Réception',
    'bac inconnu',
    then(work, async (p) => scan(p, 'KILO-BIN:bac-inconnu')),
    { source: W, variantOf: 'bac-vide' },
  );
  add('bac-verser', 'Réception', 'verser la ligne en vrac dans un bac', then(binLine, bin), {
    source: W,
    next: { stepId: 'bac-verse', click: 'role=button[name=/^Verser dans le bac/]' },
  });
  add(
    'bac-verse',
    'Réception',
    'ligne affectée au bac',
    then(binLine, bin, async (p) => p.getByRole('button', { name: /^Verser dans le bac/ }).click()),
    { source: W },
  );

  add(
    'validee',
    'Réception',
    'réception validée : lots créés, étiquettes en file',
    then(withLine, validate, async (p) =>
      p
        .getByText(/lots créés/)
        .first()
        .waitFor(),
    ),
    { section: 'Validation', source: `${S}, ${W}` },
  );
});
