/* global window */
// Restoring a register from the server backup.
import { click, createManager, fillPairing, firstRun, signIn } from '../lib/app.mjs';
import { envOf, open, reset } from '../lib/env.mjs';
import { hang, json } from '../lib/mocks.mjs';
import { btn, flow, then } from './common.mjs';

/** The events of another register of the same store, as the server would hand them back. */
async function backup(page, ctx) {
  await reset(page, ctx);
  envOf(page).sync.state.identity = { storeId: 'store-kilo', deviceId: 'caisse-02' };
  await open(page);
  await fillPairing(page);
  await click(page, 'Associer cet appareil');
  await page.getByLabel('Nom du gérant').waitFor();
  await createManager(page);
  await signIn(page);
  await page.waitForFunction(() => !!window.__kiloTest?.kilo);
  await page.evaluate(async () => {
    const k = window.__kiloTest.kilo;
    await k.setSetting('store.name', 'Épicerie du Marché');
    const s = await k.createSupplier({ name: 'Terres du Sud' });
    const p = await k.createProduct({
      name: 'Pommes Gala',
      category: 'Fruits',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
      defaultOrigin: 'France',
    });
    const sp = await k.createSupplierProduct({
      supplierId: s.id,
      productId: p.id,
      packSizeGrams: 10_000,
      purchasePriceHtMicros: 16_000_000,
    });
    const d = await k.openDelivery({ supplierId: s.id, number: 'BL-2026-041', date: '2026-06-12' });
    await k.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 2,
      netWeightGrams: 20_000,
      priceMicros: 16_000_000,
      lotNumber: 'PG-2605',
      expiry: '2026-06-28',
      expiryKind: 'DDM',
      origin: 'France',
    });
    await k.validateDelivery(d.id);
    await k.setManualPrice(p.id, 3_200_000);
    const item = (await k.queries.catalogue())[0];
    await k.completeSale({
      lines: [{ kind: 'weight', productId: p.id, grossGrams: 1000, snapshotId: item.price.id }],
      payments: [{ method: 'card', amountMicros: 3_200_000 }],
    });
  });
  return page.evaluate(() => window.__kiloTest.store.all());
}

const entry = (page, ctx) => firstRun(page, ctx);
const form = then(entry, (p) => click(p, 'Restaurer ce poste depuis la sauvegarde'));
/** A new register paired during the restore, with `log` on the server. */
const restoring =
  ({ log = (e) => e, route = null } = {}) =>
  async (page, ctx) => {
    const events = await backup(page, ctx);
    await form(page, ctx);
    const { sync } = envOf(page);
    sync.state.identity = { storeId: 'store-kilo', deviceId: 'caisse-01' };
    sync.state.log = log(events);
    if (route)
      sync.on((url, req) => url.pathname.endsWith('/events') && req.method() === 'GET', route);
    await fillPairing(page);
    await click(page, 'Associer cet appareil');
  };
const summary = then(restoring(), async (p) => p.getByTestId('restore-summary').waitFor());
const tampered = restoring({
  log: (events) =>
    events.map((e) =>
      e.type === 'supplier.created'
        ? { ...e, payload: { supplier: { ...e.payload.supplier, name: 'Fournisseur modifié' } } }
        : e,
    ),
});
const replace = async (p) => {
  await p.getByLabel(/^Ce poste remplace/).selectOption('caisse-02');
};

const S = 'features/restore/RestoreScreen.tsx';

export default flow('restauration', 'Restauration', S, (add) => {
  add('entree', 'Premier démarrage', 'restaurer depuis la sauvegarde', entry, {
    source: 'features/restore/RestoreEntry.tsx, features/sync/FirstRunScreen.tsx',
    section: 'Restaurer un poste',
    next: { stepId: 'formulaire', click: btn('Restaurer ce poste depuis la sauvegarde') },
  });
  add('formulaire', 'Restauration', 'association au serveur (décision provisoire)', form, {
    source: `${S}, features/sync/PairingForm.tsx`,
    next: { stepId: 'resume', click: btn('Associer cet appareil') },
  });
  add('lecture', 'Restauration', 'récupération en cours', restoring({ route: hang }));
  add(
    'lecture-echec',
    'Restauration',
    'récupération en échec, réessayer',
    then(restoring({ route: (r) => r.abort() }), async (p) =>
      p.getByRole('button', { name: /Réessayer/ }).waitFor(),
    ),
    { variantOf: 'lecture' },
  );
  add(
    'conflit',
    'Restauration',
    'conflit avec le serveur',
    then(restoring({ route: (r) => json(r, { error: 'conflict' }, 409) }), async (p) =>
      p.getByRole('button', { name: /Réessayer/ }).waitFor(),
    ),
    { variantOf: 'lecture' },
  );
  add('resume', 'Restauration', 'contenu récupéré et audit conforme', summary, {
    dark: true,
    next: { stepId: 'remplace', click: 'role=combobox >> nth=0' },
  });
  add(
    'bloque',
    'Restauration',
    'sauvegarde altérée : audit non conforme',
    then(tampered, async (p) => p.getByTestId('restore-summary').waitFor()),
    { variantOf: 'resume' },
  );
  add(
    'remplace',
    'Restauration',
    'poste remplacé noté au journal',
    then(summary, replace, (p) => click(p, 'Enregistrer ce choix')),
    { reveal: 'role=button[name="Enregistrer ce choix"]' },
  );
  add('fin', 'Restauration', 'poste restauré, continuer', summary, {
    reveal: 'role=button[name="Passer à la connexion"]',
  });
});
