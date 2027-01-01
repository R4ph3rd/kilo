/* global document, indexedDB, localStorage, performance, requestAnimationFrame, sessionStorage, setTimeout, window */
// One page, one state: `reset()` clears the origin, fixes the clock, installs the page
// preparation and the localhost stand-ins of the servers, then loads the app.
import { initScript } from './init.mjs';
import { createSyncMock } from './mocks.mjs';

/** Monday 15 June 2026, 09:30 in Paris. */
export const NOW = '2026-06-15T09:30:00+02:00';
export const SYNC_ORIGIN = 'https://sync.kilo.test';

let baseURL = null;
export const setBaseURL = (url) => {
  baseURL = url;
};

const pages = new WeakMap();
export const envOf = (page) => pages.get(page);

export async function reset(page, ctx = {}, flags = {}) {
  const base = ctx.baseURL ?? baseURL;
  if (!base) throw new Error('call start(ctx) before a scenario');
  let env = pages.get(page);
  if (!env) {
    env = { base };
    pages.set(page, env);
    await page.addInitScript(initScript);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setLocaleOverride', { locale: 'fr-FR' }).catch(() => {});
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Paris' }).catch(() => {});
    env.cdp = cdp;
    await page.clock.setFixedTime(new Date(NOW));
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
  env.base = base;
  await page.context().setOffline(false);
  // Leave the app before dropping its mocks, so that nothing it still sends gets out.
  await page.goto(`${base}/__blank`);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await env.cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' });
  await page.evaluate((f) => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem('figma.flags', JSON.stringify(f));
    // `seq` moves the random sequence on, for a second device whose ids must differ from the first.
    if (f.seq) sessionStorage.setItem('figma.load', String(f.seq));
  }, flags);
  // A database from a newer version: the app cannot open it (storage error screen).
  if (flags.idb === 'fail')
    await page.evaluate(
      () =>
        new Promise((ok) => {
          const request = indexedDB.open('kilo-events', 99);
          request.onsuccess = () => {
            request.result.close();
            ok();
          };
        }),
    );
  await page.clock.setFixedTime(new Date(NOW));
  // Nothing leaves the machine: every other origin is refused, the servers are stand-ins.
  await page.route(
    (url) => !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => route.abort('internetdisconnected'),
  );
  env.sync = await createSyncMock(page);
  return env;
}

export async function open(page, hash = '#/sale') {
  const { base } = envOf(page);
  await page.goto(`${base}/?sim=1${hash}`);
}

/** Waits until the screen stops changing: fonts, images, sync and DOM. */
export async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const deadline = performance.now() + 8000;
    let last = '';
    let still = 0;
    while (still < 5 && performance.now() < deadline) {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 90)));
      const now = document.documentElement.outerHTML;
      const loading = [...document.images].some((i) => !i.complete);
      still = now === last && !loading ? still + 1 : 0;
      last = now;
    }
  });
}

/** The next `window.print()` leaves the paper on screen. */
export const keepPaper = (page) => page.evaluate(() => (window.__figmaKeepPrint = true));

/** Back to the top of every scrolling area outside dialogs, so frames start from the same place. */
export async function scrollTop(page) {
  await page.evaluate(() => {
    for (const el of [document.scrollingElement, ...document.querySelectorAll('*')])
      if (el && el.scrollTop && !el.closest('[role="dialog"]')) el.scrollTop = 0;
  });
}
