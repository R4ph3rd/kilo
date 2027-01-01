/* global Event, window */
// Synchronisation state: up to date, offline, failure, pairing removed.
import { click, route, till } from '../lib/app.mjs';
import { envOf } from '../lib/env.mjs';
import { json } from '../lib/mocks.mjs';
import { flow, then } from './common.mjs';

const settings = (page, ctx) => till(page, ctx, { to: 'settings' });
const syncNow = (p) => click(p, 'Synchroniser maintenant');
const change = (p) =>
  p.evaluate(() => window.__kiloTest.kilo.setSetting('store.receiptFooter', 'À bientôt au marché'));
const pendingShown = async (p) => p.getByText(/État : hors ligne, [1-9]\d* en attente/).waitFor();
const offline = then(
  settings,
  async (p) => {
    await envOf(p).sync.offline();
    await change(p);
    await syncNow(p);
  },
  pendingShown,
);
const sellOffline = then(
  (page, ctx) => till(page, ctx),
  async (p) => {
    await envOf(p).sync.offline();
    await change(p);
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.getByText(/Hors ligne · [1-9]\d* en attente/).waitFor();
  },
);
const failing = then(
  settings,
  async (p) => {
    envOf(p).sync.on('/events', (r) => json(r, { error: 'boom' }, 500));
    await change(p);
    await syncNow(p);
  },
  pendingShown,
);
const unpaired = then(settings, (p) => click(p, 'Dissocier'));

const S = 'features/sync/SyncPanel.tsx';

export default flow('synchronisation', 'Synchronisation', S, (add) => {
  add('a-jour', 'Réglages', 'synchronisation à jour', settings, {
    section: 'État de synchronisation',
    reveal: 'role=button[name="Synchroniser maintenant"]',
    dark: true,
  });
  add(
    'vente-hors-ligne',
    'Vente',
    'hors ligne, événements en attente (la vente continue)',
    sellOffline,
    {
      source: `App.tsx, app/sync.tsx`,
      next: { stepId: 'hors-ligne', click: 'role=navigation >> role=button[name="Réglages"]' },
    },
  );
  add('hors-ligne', 'Réglages', 'hors ligne', offline, {
    reveal: 'role=button[name="Synchroniser maintenant"]',
  });
  add('echec', 'Réglages', 'envoi en échec', failing, {
    reveal: 'role=button[name="Synchroniser maintenant"]',
    variantOf: 'hors-ligne',
  });
  add('dissocie', 'Réglages', 'appareil dissocié, formulaire d’association', unpaired, {
    source: `${S}, features/sync/PairingForm.tsx`,
    reveal: 'role=button[name="Associer cet appareil"]',
  });
  add(
    'non-configure',
    'Vente',
    'vente sur un appareil dissocié',
    then(unpaired, (p) => route(p, 'sale')),
    { variantOf: 'vente-hors-ligne', source: 'App.tsx' },
  );
});
