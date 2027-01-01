// Drives the store page to one state. Every step starts from nothing (storage, cookies, routes), so
// steps can run in any order, on a fresh page or on a reused one.
/* global document, window, localStorage, sessionStorage, URL */
import { NOW } from './serve.mjs';

/** Set by `start`. */
export const live = { url: '', storefront: null, ordering: null };

const CART_KEY = 'kilo.store.cart.v1';
const LINKS_KEY = 'kilo.store.orders.v1';

export const ORDER = { number: 'K-4821', token: 'jeton-de-suivi-fictif', id: 'commande-fictive' };
export const PROFILE = {
  customerId: 'client-fictif',
  displayName: 'Camille Fictif',
  email: 'camille.fictif@example.test',
  phone: '06 00 00 00 00',
};

const cartLine = (kind, id, name, quantity, weight) => ({
  key: `${kind === 'product' ? 'p' : 'o'}:${id}`,
  kind,
  id,
  name,
  quantity,
  ...(weight ? { weight } : {}),
});

export const demoCart = {
  lentils: cartLine('product', 'p-lentilles', 'Lentilles vertes du Puy', 1, 1000),
  honey: cartLine('product', 'p-miel', 'Miel de fleurs', 2),
  basket: cartLine('offer', 'o-panier-legumes', 'Panier de légumes de saison', 1),
  soldOut: cartLine('product', 'p-salade', 'Salade batavia', 1),
  gone: cartLine('product', 'p-retire', 'Cerises', 1),
};
export const shopCart = {
  honey: cartLine('product', 'miel', 'Miel de printemps 500 g', 1),
  lentils: cartLine('product', 'len', 'Lentilles vertes en vrac', 1, 500),
  basket: () => cartLine('offer', live.storefront.offers[0].id, 'Panier du jour', 1),
};

// --- fixtures of the personal endpoints (contracts: packages/core/src/orders/api.ts) ---

const slot = { start: '2026-06-15T09:00:00.000Z', end: '2026-06-15T10:00:00.000Z' };
const TIMES = {
  placed: '2026-06-15T07:30:00.000Z',
  accepted: '2026-06-15T07:42:00.000Z',
  ready: '2026-06-15T08:15:00.000Z',
  collected: '2026-06-15T09:05:00.000Z',
  cancelled: '2026-06-15T07:50:00.000Z',
};
const LINES = [
  {
    productId: 'miel',
    kind: 'unit',
    quantity: 1000,
    label: 'Miel de printemps 500 g',
    unitPriceTtcMicros: 7_900_000,
    estimatedTotalMicros: 7_900_000,
    unavailable: false,
  },
  {
    productId: 'len',
    kind: 'weight',
    quantity: 500,
    label: 'Lentilles vertes en vrac',
    unitPriceTtcMicros: 5_600_000,
    estimatedTotalMicros: 2_800_000,
    unavailable: false,
  },
];
const STEPS = {
  placed: ['placed'],
  accepted: ['placed', 'accepted'],
  ready: ['placed', 'accepted', 'ready'],
  collected: ['placed', 'accepted', 'ready', 'collected'],
  cancelled: ['placed', 'cancelled'],
};

export function order(status = 'placed', over = {}) {
  const lines = over.lines ?? LINES;
  const total = (ls) => ls.reduce((s, l) => s + l.estimatedTotalMicros, 0);
  return {
    orderId: ORDER.id,
    orderNumber: ORDER.number,
    statusToken: ORDER.token,
    status,
    slot,
    lines,
    estimatedTotalMicros: total(lines),
    availableTotalMicros: total(lines.filter((l) => !l.unavailable)),
    placedAt: TIMES.placed,
    times: Object.fromEntries(STEPS[status].map((s) => [s, TIMES[s]])),
    guest: true,
    cancellable: status === 'placed',
    ...over,
  };
}
export const unavailableLines = [LINES[0], { ...LINES[1], unavailable: true }];

export const json = (body, status = 200) => ({ status, json: body });
export const empty = { status: 204 };
/** Never answers: the loading state stays on screen. */
export const hang = 'hang';
export const offline = 'offline';

/**
 * `mocks`: `{ 'GET /me': reply }` on `/v1/public`, a reply being `json(...)`, `empty`, `hang`,
 * `offline` or a function returning one of them. `GET /config.json` mocks the site config.
 */
async function route(page, mocks) {
  await page.route('**/*', async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    if (u.origin !== live.url) return r.abort();
    const at = u.pathname.indexOf('/v1/public');
    const path = at >= 0 ? u.pathname.slice(at + '/v1/public'.length) : u.pathname;
    const key = `${req.method()} ${at >= 0 ? path : path.replace('/boutique', '')}`;
    let reply = mocks[key];
    if (typeof reply === 'function') reply = reply();
    // The answers of the seeded server, read once: its frozen clock never ends a rate-limit window.
    if (reply === undefined && key === 'GET /storefront') reply = json(live.storefront);
    if (reply === undefined && key === 'GET /ordering') reply = json(live.ordering);
    // Signed out unless a step says otherwise.
    if (reply === undefined && key === 'GET /me') reply = json({ error: 'unauthorized' }, 401);
    if (reply === undefined) return r.continue();
    if (reply === hang) return;
    if (reply === offline) return r.abort('internetdisconnected');
    return r.fulfill(reply);
  });
}

/** Waits for fonts and pictures without using page timers (the page clock may be paused). */
export async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = 'eager';
        return img.decode().catch(() => undefined);
      }),
    );
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(150);
}

/** Back to the top, for a capture taken after a scroll or a focus move. */
export async function toTop(page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await settle(page);
}

/** Stops the page timers, so that a short-lived confirmation stays on screen. */
export async function freeze(page) {
  await page.clock.pauseAt(new Date(NOW.getTime() + 60_000));
}

/**
 * Opens `hash`. `mode` `demo` is the built-in catalogue (`?demo=1`), `shop` the seeded server.
 * `ready` is a locator string awaited before the step goes on (default: the page heading).
 */
export async function open(
  page,
  { hash = '', mode = 'demo', cart, links, mocks = {}, ready = 'h1' } = {},
) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.context().clearCookies();
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await page.clock.install({ time: NOW });
  await page.goto(`${live.url}/health`);
  await page.evaluate(
    ([cartKey, linksKey, lines, orderLinks]) => {
      localStorage.clear();
      sessionStorage.clear();
      if (lines) localStorage.setItem(cartKey, JSON.stringify({ v: 1, lines }));
      if (orderLinks) localStorage.setItem(linksKey, JSON.stringify(orderLinks));
    },
    [CART_KEY, LINKS_KEY, cart ?? null, links ?? null],
  );
  await route(page, mocks);
  const query = mode === 'demo' ? '?demo=1' : '';
  await page.goto(`${live.url}/boutique/${query}${hash}`);
  await page.locator(ready).first().waitFor();
  await settle(page);
}
