// Runs the scenarios in Chromium: one fresh browser context per step and viewport, the app started
// once. Each screen is serialized like a component story, in the light and the dark theme.
/* global console, document, window */
import { serialize } from '../serialize.mjs';
import { transitionsOf } from './plan.mjs';

/** Without them a glyph or an icon can rasterize differently from one run to the next. */
export const CHROMIUM_ARGS = ['--disable-partial-raster', '--disable-skia-runtime-opts'];

/**
 * Native date and time fields follow the language of the browser process, not the locale of the
 * context. Linux reads it from these variables; Windows and macOS keep the system language.
 */
export const CHROMIUM_ENV = { LANG: 'fr_FR.UTF-8', LANGUAGE: 'fr_FR', LC_ALL: 'fr_FR.UTF-8' };

/** 2026-06-15T09:30:00 Europe/Paris. */
export const FIXED_TIME = new Date('2026-06-15T07:30:00.000Z');

const LOCAL =
  /^(data:|blob:|about:|(https?|wss?):\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$))/;

// A scenario may leave the page clock paused: nothing here waits on page timers or frames.
export async function settleScreen(page) {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => null);
  const ready = () =>
    page.evaluate(() => {
      for (const i of document.images) i.loading = 'eager';
      return (
        [...document.images].every((i) => i.complete) &&
        !document.querySelector('.kl-pimg:not(.kl-pimg--empty).kl-pimg--loading')
      );
    });
  for (let i = 0; i < 20 && !(await ready()); i++) await page.waitForTimeout(100);
  await page.evaluate(async () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    for (const animation of document.getAnimations()) {
      try {
        animation.finish();
      } catch {
        // Endless animations cannot finish.
      }
    }
    await document.fonts.ready;
  });
  await page.waitForTimeout(150);
}

async function snapshot(page, viewport) {
  // An overlay covers the viewport only: its screen is the viewport, not the whole page.
  const height = await page.evaluate(() =>
    document.querySelector('[aria-modal="true"]') ? 0 : document.documentElement.scrollHeight,
  );
  const screen = { w: viewport.width, h: Math.max(viewport.height, height) };
  const take = (theme) =>
    page.evaluate(
      ([source, t, size]) => {
        const marked = [document.documentElement, ...document.querySelectorAll('[data-theme]')];
        const before = marked.map((el) => el.getAttribute('data-theme'));
        for (const el of marked) el.setAttribute('data-theme', t);
        const walk = new Function(`return (${source})`)();
        const tree = walk(document.body, { screen: size });
        marked.forEach((el, i) =>
          before[i] === null
            ? el.removeAttribute('data-theme')
            : el.setAttribute('data-theme', before[i]),
        );
        return tree;
      },
      [serialize.toString(), theme, screen],
    );
  const light = await take('light');
  const dark = await take('dark');
  return { light, dark };
}

const JOBS = 4;

async function runOne(browser, handle, run, executablePath) {
  const viewport = { width: run.window.width, height: run.window.height };
  const context = await browser.newContext({
    viewport,
    baseURL: handle.baseURL,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    reducedMotion: 'reduce',
    colorScheme: 'light',
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  try {
    await context.route(
      (url) => !LOCAL.test(url.href),
      (route) => route.abort(),
    );
    // A scenario may install the page clock again, or pause it.
    await context.clock.install({ time: FIXED_TIME });
    const page = await context.newPage();
    const ctx = {
      ...handle,
      context,
      viewport,
      viewportName: run.viewport,
      flow: run.flow,
      step: run.step,
      fixedTime: FIXED_TIME,
      executablePath,
    };
    await run.step.go(page, ctx);
    if (page.url() === 'about:blank') throw new Error('go n’a ouvert aucune page');
    await settleScreen(page);
    const clicks = [];
    for (const next of transitionsOf(run.step)) {
      let click = null;
      if (next.click) {
        const target = page.locator(next.click).first();
        const box = await target.boundingBox({ timeout: 2000 }).catch(() => null);
        if (box) click = { x: box.x, y: box.y, w: box.width, h: box.height };
      }
      clicks.push(click);
    }
    const overlay = await page.evaluate(
      (selector) => !!document.querySelector(selector),
      '[role="alertdialog"], [role="dialog"]:not(.kl-drawer--inline), dialog[open]',
    );
    return { ...(await snapshot(page, viewport)), clicks, overlay };
  } finally {
    await context.close();
  }
}

/**
 * @returns {{shots: Map<string, object>, failures: string[]}} one shot per run id
 */
export async function captureScreens(
  browser,
  runs,
  { executablePath, log = console.log, jobs = JOBS } = {},
) {
  const shots = new Map();
  const failures = [];
  const apps = new Map();
  for (const run of runs) {
    if (!apps.has(run.entry)) apps.set(run.entry, []);
    apps.get(run.entry).push(run);
  }
  for (const [entry, own] of apps) {
    const handle = await entry.start({
      fixedTime: FIXED_TIME,
      executablePath,
      appDir: entry.dir,
      log,
    });
    try {
      let next = 0;
      const worker = async () => {
        while (next < own.length) {
          const run = own[next++];
          try {
            shots.set(run.id, await runOne(browser, handle, run, executablePath));
            log(`écran ${shots.size}/${runs.length} ${run.id}`);
          } catch (error) {
            failures.push(`${run.id} : ${error.message.split('\n')[0]}`);
          }
        }
      };
      // Each run has its own context and page; `app.parallel: 1` if the server's state forbids it.
      await Promise.all(Array.from({ length: entry.app.parallel || jobs }, worker));
    } finally {
      await handle.stop();
    }
  }
  return { shots, failures: failures.sort() };
}
