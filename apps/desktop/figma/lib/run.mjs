/* global console, document, process, window */
// Runs every step of the scenarios in headless Chromium and returns one record per frame:
// screenshot hash, components on screen, whether `next.click` resolves.
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { CHROMIUM_ARGS } from '../../../../packages/design-system/figma/lib/screens/capture.mjs';
import { transitionsOf } from '../../../../packages/design-system/figma/lib/screens/plan.mjs';
import { flows, start } from '../scenarios.mjs';
import { NOW } from './env.mjs';
import { escapeTrap } from './escapes.mjs';

export const OUT = resolve(import.meta.dirname, '..', '.out');

/** `reuse`: one page per worker for all its steps, instead of a fresh context per step. */
export async function run({ name = 'run', reuse = false, only = null, workers = 4 } = {}) {
  const dir = join(OUT, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = {};
  const server = await start(ctx);
  const trap = await escapeTrap();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH,
    args: CHROMIUM_ARGS,
    proxy: trap.proxy,
  });
  const jobs = [];
  for (const f of flows)
    for (const step of f.steps)
      if (!only || new RegExp(only).test(step.id))
        for (const viewport of step.viewports) {
          jobs.push({ step, viewport, theme: 'light' });
          if (step.dark) jobs.push({ step, viewport, theme: 'dark' });
        }
  const records = new Array(jobs.length);
  let at = 0;
  const open = async () => {
    const context = await browser.newContext({
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      serviceWorkers: 'block',
    });
    await context.clock.install({ time: new Date(NOW) });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    return { context, page };
  };
  const worker = async () => {
    let shared = reuse ? await open() : null;
    while (at < jobs.length) {
      const n = at++;
      const { step, viewport, theme } = jobs[n];
      const key = `${step.id}@${viewport.width}x${viewport.height}${theme === 'dark' ? '-dark' : ''}`;
      const session = shared ?? (await open());
      const record = { key, id: step.id, components: [], errors: [] };
      const { page } = session;
      const onError = (e) => record.errors.push(e.message);
      page.on('pageerror', onError);
      try {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await step.go(page, ctx);
        if (theme === 'dark')
          await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
        writeFileSync(join(dir, `${key}.png`), png);
        record.hash = createHash('sha256').update(png).digest('hex');
        record.components = await page.evaluate(() => window.__figmaComponents?.() ?? []);
        for (const { click } of transitionsOf(step))
          if (click && !(await page.locator(click).count()))
            record.errors.push(`next.click finds nothing: ${click}`);
      } catch (e) {
        record.failed = String(e.message).split('\n').slice(0, 4).join(' | ');
        await page
          .screenshot()
          .then((png) => writeFileSync(join(dir, `${key}.FAILED.png`), png))
          .catch(() => {});
      }
      page.off('pageerror', onError);
      records[n] = record;
      if (record.failed) console.log(`FAIL ${key}: ${record.failed}`);
      if (!reuse) await session.context.close();
      else if (record.failed) {
        await shared.context.close();
        shared = await open();
      }
    }
    if (shared) await shared.context.close();
  };
  try {
    await Promise.all(Array.from({ length: workers }, worker));
  } finally {
    await browser.close();
    await server.stop();
    await trap.stop();
  }
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(records, null, 1));
  writeFileSync(join(dir, 'escapes.json'), JSON.stringify(trap.hosts));
  return records;
}
