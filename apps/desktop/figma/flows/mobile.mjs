/* global window */
// The mobile app: setup by scanning the till's QR, then receiving on the phone.
import { click, firstRun, route, scan, till } from '../lib/app.mjs';
import { envOf, SYNC_ORIGIN } from '../lib/env.mjs';
import { hang, json } from '../lib/mocks.mjs';
import { btn, flow, MOBILE, then } from './common.mjs';

const payload = (url = SYNC_ORIGIN, store = 'store-kilo') =>
  `kilo-setup:1?url=${encodeURIComponent(url)}&code=KXPR4827&store=${store}`;
const phone =
  (flags = {}) =>
  (page, ctx) =>
    firstRun(page, ctx, { capacitor: true, ...flags });
const entry = phone();
const camera = phone({ camera: true });
const panel = (p) => p.getByTestId('mobile-scan');
const paste = (text) => (p) => panel(p).getByLabel('Texte de configuration').fill(text);
const submit = async (p) =>
  panel(p)
    .getByRole('button', { name: /Configurer cet appareil|Association en cours/ })
    .click();
const pairing = (handle) => async (p) => envOf(p).sync.on('/pair', handle);
const failed = (handle, text = payload()) =>
  then(entry, pairing(handle), paste(text), submit, async (p) =>
    panel(p).getByRole('alert').first().waitFor(),
  );
const refused = (text) =>
  then(entry, paste(text), submit, async (p) => panel(p).getByRole('alert').first().waitFor());

/** The phone paired with a store whose till has already sent its catalogue. */
async function paired(page, ctx) {
  await till(page, ctx, { data: 'catalogue', to: null });
  const events = await page.evaluate(() => window.__kiloTest.store.all());
  await phone({ seq: 500 })(page, ctx);
  const { sync } = envOf(page);
  sync.state.identity = { storeId: 'store-kilo', deviceId: 'mobile-01', role: 'mobile' };
  sync.state.log = events;
  await paste(payload())(page);
  await submit(page);
  await page.getByLabel('N° du bon de livraison').waitFor();
  await page
    .getByLabel('Fournisseur', { exact: true })
    .locator('option', { hasText: 'Terres du Sud' })
    .waitFor({ state: 'attached' });
}
const open = then(paired, async (p) => {
  await p.getByLabel('Fournisseur', { exact: true }).selectOption('Terres du Sud');
  await p.getByLabel('N° du bon de livraison').fill('BL-2026-057');
  await click(p, 'Ouvrir la réception');
  await p.getByRole('button', { name: 'Retour aux réceptions' }).waitFor();
});
const editor = (p) => p.getByTestId('line-editor');
const scanned = then(open, async (p) => {
  await scan(p, '3760000000055');
  await editor(p).waitFor();
});
const filled = then(scanned, async (p) => {
  await editor(p).getByLabel('N° de lot').fill('FR-1506');
  await editor(p).getByLabel('DLC / DDM').fill('18/06/2026');
  await editor(p).getByLabel('Prix du colis HT').fill('20,00');
});
const line = then(filled, async (p) => {
  await editor(p).getByRole('button', { name: 'Confirmer la ligne' }).click();
  await editor(p).waitFor({ state: 'hidden' });
});

const S = 'features/installer/MobileScan.tsx';
const R = 'features/receiving/ReceivingScreen.tsx, App.tsx, app/access.ts';

export default flow('mobile', 'Mobile', S, (add) => {
  const on = (id, title, state, go, opts = {}) =>
    add(id, title, state, go, { viewports: MOBILE, ...opts });
  on('premier', 'Configuration du mobile', 'sans caméra : texte à coller', entry, {
    section: 'Associer le téléphone',
    dark: true,
    source: `${S}, features/sync/FirstRunScreen.tsx`,
  });
  on('camera', 'Configuration du mobile', 'caméra disponible', camera, {
    next: { stepId: 'visee', click: btn('Scanner le QR de configuration') },
  });
  on(
    'visee',
    'Configuration du mobile',
    'caméra ouverte, visée du QR',
    then(
      camera,
      (p) => click(p, 'Scanner le QR de configuration'),
      async (p) => p.locator('[data-testid="mobile-scan"] video').waitFor({ state: 'attached' }),
    ),
    { next: { stepId: 'saisi', click: btn('Arrêter la caméra') } },
  );
  on(
    'camera-refusee',
    'Configuration du mobile',
    'accès à la caméra refusé',
    then(
      phone({ camera: 'refused' }),
      (p) => click(p, 'Scanner le QR de configuration'),
      async (p) => panel(p).getByRole('alert').first().waitFor(),
    ),
    { variantOf: 'visee' },
  );
  on(
    'saisi',
    'Configuration du mobile',
    'texte de configuration collé',
    then(entry, paste(payload())),
    { next: { stepId: 'reception', click: btn('Configurer cet appareil') } },
  );
  on(
    'attente',
    'Configuration du mobile',
    'association en cours',
    then(entry, pairing(hang), paste(payload()), submit),
    { variantOf: 'saisi' },
  );
  on(
    'lan',
    'Configuration du mobile',
    'serveur en http sur le réseau du magasin, avertissement provisoire',
    then(entry, pairing(hang), paste(payload('http://192.168.1.20:3000')), submit),
    { source: `${S}, app/LanHttpNotice.tsx`, variantOf: 'saisi' },
  );
  on('qr-invalide', 'Configuration du mobile', 'code illisible', refused('bonjour'), {
    variantOf: 'saisi',
  });
  on(
    'non-securise',
    'Configuration du mobile',
    'adresse non sécurisée refusée',
    refused(payload('http://sync.kilo.test')),
    { variantOf: 'saisi' },
  );
  on(
    'code-refuse',
    'Configuration du mobile',
    'code expiré ou déjà utilisé',
    failed((r) => json(r, { error: 'invalid' }, 400)),
    { variantOf: 'saisi' },
  );
  on(
    'bloque',
    'Configuration du mobile',
    'trop de tentatives',
    failed((r) => json(r, { error: 'locked' }, 429)),
    { variantOf: 'saisi' },
  );
  on(
    'injoignable',
    'Configuration du mobile',
    'serveur injoignable',
    failed((r) => r.abort()),
    { variantOf: 'saisi' },
  );
  on(
    'autre-magasin',
    'Configuration du mobile',
    'QR d’un autre magasin',
    failed(
      (r) => json(r, { storeId: 'store-kilo', deviceId: 'mobile-01', role: 'mobile', token: 't' }),
      payload(SYNC_ORIGIN, 'store-autre'),
    ),
    { variantOf: 'saisi' },
  );

  on('reception', 'Réception', 'accueil du téléphone : seule la réception est ouverte', paired, {
    section: 'Réceptionner au téléphone',
    source: R,
    dark: true,
    next: { stepId: 'livraison', click: btn('Ouvrir la réception') },
  });
  on(
    'refus',
    'Accès refusé',
    'autre section demandée depuis un téléphone',
    then(paired, (p) => route(p, 'sale')),
    { source: R, variantOf: 'reception' },
  );
  on('livraison', 'Réception', 'livraison ouverte, en attente d’un scan', open, { source: R });
  on('ligne', 'Réception', 'article scanné, ligne à compléter', scanned, { source: R });
  on('ligne-saisie', 'Réception', 'lot, date et prix saisis', filled, {
    source: R,
    next: { stepId: 'ligne-ajoutee', click: btn('Confirmer la ligne') },
  });
  on('ligne-ajoutee', 'Réception', 'ligne ajoutée à la livraison', line, {
    source: R,
    next: { stepId: 'validee', click: btn('Valider la réception') },
  });
  on(
    'validee',
    'Réception',
    'livraison validée',
    then(line, (p) => click(p, 'Valider la réception')),
    { source: R },
  );
});
