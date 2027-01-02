/* global Event, HashChangeEvent, document, history, location, setTimeout, window */
// Driving the till: first run, sign in, navigation and the scale. Mirrors e2e/helpers.ts and
// e2e/register.ts without the Playwright test runner.
import { envOf, NOW, open, reset, SYNC_ORIGIN } from './env.mjs';
import { seedStore } from './seed.mjs';

export const MANAGER = { name: 'Gérante', pin: '246802' };
export const CASHIER = { name: 'Camille Durand', pin: '135790' };

export const button = (scope, name, exact = true) => scope.getByRole('button', { name, exact });
export const click = (scope, name, exact = true) => button(scope, name, exact).click();
export const dialog = (page) => page.getByRole('dialog');

export async function at(page, iso) {
  await page.clock.setFixedTime(new Date(iso));
}

export async function pressPin(page, pin) {
  for (const d of pin) await click(page, d);
}

export async function scan(page, code) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.type(code);
  await page.keyboard.press('Enter');
}

export async function fillPairing(page, code = 'ABCD-EFGH', url = SYNC_ORIGIN) {
  await page.getByLabel('Adresse du serveur').fill(url);
  await page.getByLabel('Code d’association').fill(code);
}

/** Unpaired device, first-run screen. */
export async function firstRun(page, ctx, flags) {
  await reset(page, ctx, flags);
  await open(page);
  await page.getByLabel('Code d’association').waitFor();
}

/** Paired, no user yet: the manager account screen. */
export async function paired(page, ctx, flags) {
  await firstRun(page, ctx, flags);
  await fillPairing(page);
  await click(page, 'Associer cet appareil');
  await page.getByLabel('Nom du gérant').waitFor();
}

export async function createManager(page) {
  await page.getByLabel('Nom du gérant').fill(MANAGER.name);
  await click(page, 'Continuer');
  await pressPin(page, MANAGER.pin);
  await click(page, 'Continuer');
  await pressPin(page, MANAGER.pin);
  await click(page, 'Créer le compte');
  await page.getByTestId('user-list').waitFor();
}

export async function signIn(page, user = MANAGER) {
  await page
    .getByTestId('user-list')
    .getByRole('button', { name: new RegExp(user.name) })
    .click();
  await pressPin(page, user.pin);
  await click(page, 'Se connecter');
  await button(page, 'Se déconnecter').waitFor();
}

export async function signOut(page) {
  await click(page, 'Se déconnecter');
  await page.getByTestId('user-list').waitFor();
}

export async function hook(page) {
  await page.waitForFunction(() => !!window.__kiloTest?.kilo);
}

export async function kilo(page, fn, arg) {
  await hook(page);
  return page.evaluate(
    ([src, a]) => new Function(`return (${src})`)()(window.__kiloTest.kilo, a, window.__kiloTest),
    [fn.toString(), arg],
  );
}

/** Opens a section through the hash, remounting it when it is already the current one. */
export async function route(page, target) {
  await page.evaluate((to) => {
    const set = (h) => {
      location.hash = h;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    if (location.hash === `#/${to}`) set(to === 'stock' ? '/register' : '/stock');
    set(`/${to}`);
  }, target);
}

/** Drops `?sim=1`, so the development scale simulator is never on screen. */
export async function hideSimulator(page) {
  await page.evaluate(() => history.replaceState(null, '', `${location.pathname}${location.hash}`));
}

export async function addStaff(page, user = CASHIER, role = 'cashier') {
  await route(page, 'settings');
  await click(page, 'Nouvel utilisateur');
  const form = page.getByTestId('user-form');
  await form.getByLabel('Nom').fill(user.name);
  await form.getByLabel('Rôle').selectOption(role);
  await pressPin(page, user.pin);
  await form.getByRole('button', { name: /^Créer/ }).click();
  await form.waitFor({ state: 'hidden' });
}

/**
 * The Vente screen writes the opening grid on its own, as soon as the store is named. Wait for it:
 * written in the middle of the seed, it moves every later event id, hash and signature.
 */
async function openingGrid(page) {
  for (let i = 0; i < 200; i++) {
    const due = await page.evaluate(() => window.__kiloTest.kilo.queries.needsNightlyRecompute());
    if (!due) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('the opening grid was never computed');
}

/**
 * A signed-in till. `data`: 'none' (no catalogue), 'catalogue' or 'full' (history, closures,
 * today's sales). `named` false keeps the till closed (no store name).
 */
export async function till(page, ctx, opts = {}) {
  const { data = 'full', named = true, to = 'sale', flags, as = MANAGER, role = 'cashier' } = opts;
  await paired(page, ctx, flags);
  // The history is written backwards in time from here: the journal stays in order.
  if (data === 'full') await at(page, '2026-05-26T07:00:00+02:00');
  await createManager(page);
  await signIn(page);
  await hook(page);
  if (named) {
    await kilo(page, async (k) => {
      for (const [key, value] of [
        ['store.name', 'Épicerie du Marché'],
        ['store.address', '12 place du Marché, 34000 Montpellier'],
        ['store.siret', '552 100 554 00013'],
        ['store.vatNumber', 'FR 40 552100554'],
        ['store.receiptFooter', 'Merci de votre visite'],
        ['store.vatMention', 'Prix TTC, TVA incluse'],
        ['store.returnsNotice', 'Les produits alimentaires ne sont ni repris ni échangés.'],
        ['store.softwareMention', 'Logiciel de caisse Kilo, version {version}'],
      ])
        await k.setSetting(key, value);
    });
    await openingGrid(page);
  }
  let ids = null;
  if (data !== 'none') ids = await seedStore(page, data, opts);
  await at(page, NOW);
  if (as !== MANAGER) {
    await addStaff(page, as, role);
    await signOut(page);
    await signIn(page, as);
  }
  await hideSimulator(page);
  if (to) await route(page, to);
  await synced(page);
  return { ids, env: envOf(page) };
}

/** Waits until the server holds every local event, so no screen depends on the sync timer. */
export async function synced(page) {
  const { state } = envOf(page).sync;
  for (let i = 0; i < 300; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const local = await page.evaluate(async () => (await window.__kiloTest.store.all()).length);
    // A moment more for the engine to store what it sent and refresh its count.
    if (state.pushed >= local) return new Promise((r) => setTimeout(r, 150));
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('the till never finished synchronising');
}

export async function weigh(page, grams, stable = true) {
  await page.evaluate(
    ([g, s]) => {
      const scale = window.__kiloTest.scale;
      scale.setStatus('connected');
      scale.setWeight(g);
      if (s) scale.settle();
      else scale.unsettle();
    },
    [grams, stable],
  );
}

export const scaleOff = (page) =>
  page.evaluate(() => window.__kiloTest.scale.setStatus('disconnected'));

export const tile = (page, ids, key) =>
  page.getByTestId('catalogue-grid').getByTestId(`tile-${ids[key]}`);

export async function reveal(locator) {
  await locator.first().scrollIntoViewIfNeeded();
}
