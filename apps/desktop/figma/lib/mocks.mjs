/* global URL */
// Localhost stand-ins: the sync server (pair, push, pull) and the few routes screens call.
import { SYNC_ORIGIN } from './env.mjs';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-kilo-setup-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-expose-headers': 'retry-after',
};

export function json(route, body, status = 200, headers = {}) {
  return route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

/** A route that never answers: the screen stays in its busy state. */
export const hang = () => new Promise(() => {});

export async function createSyncMock(page) {
  const state = {
    reachable: true,
    identity: { storeId: 'store-kilo', deviceId: 'caisse-01' },
    /** Events handed to a pull (restore). */
    log: [],
    /** `(route, url) => handled` overrides, most recent first. */
    overrides: [],
    pushed: 0,
  };
  await page.route(`${SYNC_ORIGIN}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (!state.reachable) return route.abort('internetdisconnected');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    for (const o of state.overrides) {
      if (o.match(url, req)) return o.handle(route, url, req);
    }
    if (url.pathname === '/pair')
      return json(route, { ...state.identity, token: 'figma-device-token' });
    if (url.pathname.endsWith('/events') && req.method() === 'POST') {
      const events = req.postDataJSON().events;
      state.pushed += events.length;
      return json(route, { accepted: events.length, duplicates: 0, cursor: state.pushed });
    }
    if (url.pathname.endsWith('/events')) {
      const after = Number(url.searchParams.get('after') ?? '0');
      const events = state.log.slice(after, after + 500);
      return json(route, {
        events,
        cursor: after + events.length,
        more: after + events.length < state.log.length,
      });
    }
    if (url.pathname.endsWith('/archives')) return json(route, { archives: [] });
    return json(route, { error: 'not_found' }, 404);
  });
  return {
    state,
    on(match, handle) {
      const m = typeof match === 'string' ? (url) => url.pathname.includes(match) : match;
      state.overrides.unshift({ match: m, handle });
    },
    async offline() {
      state.reachable = false;
      await page.context().setOffline(true);
    },
  };
}
