/* global Buffer, navigator */
// Online store administration (Gestion > Boutique en ligne): products, banners, offers, pickup,
// preview.
import { click, kilo, route, synced, till } from '../lib/app.mjs';
import { envOf } from '../lib/env.mjs';
import { hang, json } from '../lib/mocks.mjs';
import { flow, then } from './common.mjs';

const admin =
  (data = 'full') =>
  async (page, ctx) => {
    const r = await till(page, ctx, { data, to: 'management' });
    page.__ids = r.ids;
    await page.getByRole('button', { name: 'Boutique en ligne', exact: true }).click();
    await page.getByTestId('storefront').waitFor();
  };
const full = admin();
const tab = (name) => async (p) =>
  p
    .getByTestId('storefront')
    .getByRole('group', { name: 'Rubriques de la boutique en ligne' })
    .getByRole('button', { name })
    .click();
const publish = (p) => p.getByRole('switch', { name: 'Publier Lentilles vertes 500 g' }).click();
const published = then(full, publish, async (p) =>
  p.getByRole('switch', { name: 'Publier Miel de fleurs 500 g' }).click(),
);
const editProduct = then(published, async (p) =>
  p.getByRole('button', { name: 'Modifier Lentilles vertes 500 g' }).click(),
);
const editor = (id) => (p) => p.getByTestId(id);
const banners = then(full, tab('Bannières'));
const newBanner = then(banners, (p) => click(p, 'Nouvelle bannière'));
const saveBanner = (p) => click(p, 'Enregistrer la bannière');
const fillBanner = (title) => async (p) =>
  editor('banner-editor')(p).getByLabel('Titre').fill(title);
const withBanner = then(newBanner, fillBanner('Cerises de saison, arrivage du mardi'), saveBanner);
const offers = then(published, tab('Offres'));
const newOffer = then(offers, (p) => click(p, 'Nouvelle offre'));
const basket = (price) => async (p) => {
  const e = editor('offer-editor')(p);
  await e.getByLabel('Titre').fill('Panier petit-déjeuner');
  const select = e.getByLabel('Ajouter un produit');
  await select.selectOption({ label: 'Lentilles vertes 500 g' });
  await e.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await select.selectOption({ label: 'Miel de fleurs 500 g' });
  await e.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await e.getByLabel('Lentilles vertes 500 g').first().fill('1');
  await e.getByLabel('Miel de fleurs 500 g').first().fill('1');
  await e.getByLabel(/^Prix du panier/).fill(price);
};
const saveOffer = (p) => click(p, 'Enregistrer l’offre');
const withOffer = then(newOffer, basket('9,90'), saveOffer);
const pickup = then(full, tab('Retrait'));
const preview = then(full, (p) => click(p, 'Aperçu'));
const upload = (status) => async (p) => {
  envOf(p).sync.on('/v1/storefront/images', (r) =>
    status === 0
      ? r.abort()
      : json(r, status === 200 ? { imageId: 'img-1' } : { error: 'x' }, status),
  );
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await p
    .getByTestId('image-file')
    .locator('input[type="file"]')
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: png });
};

/** An unpaired till: the back office stays editable, publication waits. */
const unpaired = then(
  async (page, ctx) => till(page, ctx, { to: 'settings' }),
  (p) => click(p, 'Dissocier'),
  (p) => route(p, 'management'),
  (p) => click(p, 'Boutique en ligne'),
  async (p) => p.getByTestId('storefront').waitFor(),
);
const banner = (title, startsAt, endsAt, active = true) => ({
  title,
  text: '',
  link: { kind: 'none' },
  startsAt,
  endsAt,
  order: 0,
  active,
});
const everyState = then(
  full,
  (p) =>
    kilo(
      p,
      async (k, list) => {
        for (const b of list) await k.saveBanner(b);
      },
      [
        banner('Cerises de saison', '2026-06-01T00:00:00.000Z', '2026-06-30T21:59:00.000Z'),
        banner('Fête de la tomate', '2026-07-01T00:00:00.000Z', '2026-07-14T21:59:00.000Z'),
        banner('Asperges de printemps', '2026-04-01T00:00:00.000Z', '2026-05-31T21:59:00.000Z'),
        banner('Paniers d’été', '2026-06-01T00:00:00.000Z', '2026-06-30T21:59:00.000Z', false),
      ],
    ),
  tab('Bannières'),
);
const retired = then(
  everyState,
  async (p) => p.getByRole('button', { name: 'Retirer la bannière Cerises de saison' }).click(),
  async (p) => p.getByRole('dialog').getByRole('button').last().click(),
  async (p) => p.getByText('Bannière « Cerises de saison » retirée').waitFor(),
);
const copyFails = (p) =>
  p.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new Error('refused');
        },
      },
      configurable: true,
    }),
  );

/** A trial greengrocer store whose published fruit still have no photo on the server. */
const trialPhotos = (images) => async (page, ctx) => {
  await till(page, ctx, { data: 'none', to: null });
  envOf(page).sync.on('/v1/storefront/images', images);
  await kilo(page, async (k) => {
    await k.setSetting('store.trial', 'pilot:greengrocer:1');
    for (const name of ['Abricots', 'Pommes Gala', 'Figues']) {
      const product = await k.createProduct({
        name,
        category: 'Fruits',
        kind: 'produce',
        saleUnit: 'kg',
        vatBps: 550,
        allergens: [],
        defaultOrigin: 'France',
      });
      await k.saveProductOnline({ productId: product.id, published: true });
    }
  });
  await synced(page);
  await route(page, 'management');
  await click(page, 'Boutique en ligne');
  await page.getByTestId('trial-photos').waitFor();
};
const send = (p) =>
  p
    .getByTestId('trial-photos')
    .getByRole('button', { name: /Envoyer/ })
    .click();
const accepted = (r) => json(r, { imageId: 'img-1' });

const S = 'features/storefront/StorefrontScreen.tsx';
const P = 'features/storefront/ProductsTab.tsx';
const B = 'features/storefront/BannersTab.tsx, features/storefront/period.tsx';
const O = 'features/storefront/OffersTab.tsx';
const K = 'features/storefront/PickupTab.tsx';
const T = 'features/settings/TrialPhotosSender.tsx, features/settings/trialPhotos.ts';
const V = 'features/storefront/PreviewPanel.tsx';
const I = 'features/storefront/ImagePicker.tsx';

export default flow('boutique', 'Boutique en ligne', S, (add) => {
  add('produits', 'Boutique en ligne', 'produits, rien de publié', full, {
    section: 'Produits',
    source: P,
    dark: true,
    next: { stepId: 'publie', click: 'role=switch[name="Publier Lentilles vertes 500 g"]' },
  });
  add('publie', 'Boutique en ligne', 'produits publiés', published, {
    source: P,
    next: { stepId: 'fiche', click: 'role=button[name="Modifier Lentilles vertes 500 g"]' },
  });
  add('fiche', 'Boutique en ligne', 'fiche en ligne d’un produit', editProduct, {
    source: `${P}, ${I}`,
    reveal: '[data-testid="product-editor"]',
  });
  add(
    'fiche-photo',
    'Boutique en ligne',
    'photo envoyée',
    then(editProduct, upload(200), async (p) => p.getByText(/^Photo envoyée/).waitFor()),
    { source: I, variantOf: 'fiche', reveal: '[data-testid="image-picker"]' },
  );
  add(
    'fiche-photo-erreur',
    'Boutique en ligne',
    'envoi de photo en échec',
    then(editProduct, upload(0)),
    { source: I, variantOf: 'fiche', reveal: '[data-testid="image-picker"]' },
  );
  add(
    'recherche-vide',
    'Boutique en ligne',
    'aucun produit trouvé',
    then(full, async (p) => p.getByRole('searchbox').fill('kiwi')),
    { source: P, variantOf: 'produits' },
  );
  add('produits-vide', 'Boutique en ligne', 'aucun produit au catalogue', admin('none'), {
    source: P,
    variantOf: 'produits',
  });

  add('photos', 'Boutique en ligne', 'magasin d’essai : photos à envoyer', trialPhotos(accepted), {
    source: T,
    variantOf: 'produits',
  });
  add(
    'photos-envoi',
    'Boutique en ligne',
    'magasin d’essai : envoi des photos en cours',
    then(trialPhotos(hang), send),
    { source: T, variantOf: 'produits' },
  );
  add(
    'photos-echec',
    'Boutique en ligne',
    'magasin d’essai : envoi arrêté par une erreur',
    then(
      trialPhotos((r) => json(r, { error: 'forbidden' }, 403)),
      send,
      async (p) => p.getByTestId('trial-photos').getByRole('alert').first().waitFor(),
    ),
    { source: T, variantOf: 'produits' },
  );

  add('bannieres-vide', 'Boutique en ligne', 'aucune bannière', banners, {
    section: 'Bannières',
    source: B,
    next: { stepId: 'banniere', click: 'role=button[name="Nouvelle bannière"]' },
  });
  add('banniere', 'Boutique en ligne', 'nouvelle bannière', newBanner, {
    source: `${B}, ${I}`,
    reveal: '[data-testid="banner-editor"]',
  });
  add('banniere-erreur', 'Boutique en ligne', 'titre manquant', then(newBanner, saveBanner), {
    source: B,
    variantOf: 'banniere',
    reveal: '[data-testid="banner-editor"]',
  });
  add('bannieres', 'Boutique en ligne', 'bannière en ligne', withBanner, { source: B });
  add(
    'banniere-retirer',
    'Boutique en ligne',
    'retirer une bannière (dialogue)',
    then(withBanner, async (p) => p.getByRole('button', { name: /^Retirer la bannière/ }).click()),
    { source: B },
  );

  add(
    'bannieres-etats',
    'Boutique en ligne',
    'bannières en ligne, programmée, terminée et inactive',
    everyState,
    { source: B, variantOf: 'bannieres' },
  );
  add(
    'banniere-retiree',
    'Boutique en ligne',
    'bannière retirée, gardée dans l’historique',
    retired,
    { source: B, variantOf: 'bannieres' },
  );

  add('offres-vide', 'Boutique en ligne', 'aucune offre (décision provisoire)', offers, {
    section: 'Offres',
    source: `${O}, features/Provisional.tsx`,
    next: { stepId: 'offre', click: 'role=button[name="Nouvelle offre"]' },
  });
  add('offre', 'Boutique en ligne', 'nouvelle offre panier', newOffer, {
    source: O,
    reveal: '[data-testid="offer-editor"]',
  });
  add(
    'offre-remise',
    'Boutique en ligne',
    'nouvelle offre en pourcentage',
    then(newOffer, async (p) =>
      editor('offer-editor')(p)
        .getByRole('button', { name: /pourcentage|Remise/i })
        .first()
        .click(),
    ),
    { source: O, variantOf: 'offre', reveal: '[data-testid="offer-editor"]' },
  );
  add('offre-erreur', 'Boutique en ligne', 'champs manquants', then(newOffer, saveOffer), {
    source: O,
    variantOf: 'offre',
    reveal: '[data-testid="offer-editor"]',
  });
  add(
    'offre-marge',
    'Boutique en ligne',
    'alerte de marge sous l’objectif',
    then(newOffer, basket('3,00')),
    { source: O, variantOf: 'offre', reveal: '[data-testid="margin-warning"]' },
  );
  add('offres', 'Boutique en ligne', 'offre enregistrée', withOffer, { source: O });
  add(
    'offre-retirer',
    'Boutique en ligne',
    'retirer une offre (dialogue)',
    then(withOffer, async (p) => p.getByRole('button', { name: /^Retirer l’offre/ }).click()),
    { source: O },
  );

  add('retrait', 'Boutique en ligne', 'informations de retrait préremplies', pickup, {
    section: 'Retrait et aperçu',
    source: K,
  });
  add(
    'retrait-erreur',
    'Boutique en ligne',
    'nom obligatoire',
    then(
      pickup,
      async (p) => p.getByTestId('storefront-pickup').getByRole('textbox').first().fill(''),
      (p) => click(p, 'Enregistrer les informations'),
    ),
    { source: K, variantOf: 'retrait' },
  );
  add(
    'retrait-enregistre',
    'Boutique en ligne',
    'informations enregistrées',
    then(pickup, (p) => click(p, 'Enregistrer les informations')),
    { source: K, variantOf: 'retrait', reveal: 'role=button[name="Enregistrer les informations"]' },
  );
  add('non-associe', 'Boutique en ligne', 'caisse non associée : rien n’est publié', unpaired, {
    source: S,
    variantOf: 'produits',
  });
  add(
    'apercu-non-associe',
    'Boutique en ligne',
    'aperçu sans adresse publique',
    then(unpaired, (p) => click(p, 'Aperçu')),
    { source: V, variantOf: 'apercu' },
  );
  add(
    'apercu-copie-echec',
    'Boutique en ligne',
    'copie du lien impossible',
    then(preview, copyFails, (p) => click(p, 'Copier le lien')),
    { source: V, variantOf: 'apercu' },
  );
  add('apercu', 'Boutique en ligne', 'aperçu et adresse du site (décision provisoire)', preview, {
    source: `${V}, features/storefront/serverLinks.ts`,
  });
});
