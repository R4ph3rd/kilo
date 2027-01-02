// Self-check of a scenarios module: runs every step at every viewport twice (a fresh page per step,
// then one page reused in reverse order) and compares the screenshots. Also verifies that the
// declared components are on screen and that each `next.click` finds its element.
//   PW_CHROMIUM_PATH=... node apps/store/figma/check.mjs [scenarios.mjs] [--shots <dir>] [--only id]
/* global process, console, URL */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { transitionsOf } from '../../../packages/design-system/figma/lib/screens/plan.mjs';

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const modulePath = args[0]?.endsWith('.mjs')
  ? resolve(args[0])
  : new URL('./scenarios.mjs', import.meta.url).pathname;

const mod = await import(pathToFileURL(modulePath).href);
const { markers } = await import(new URL('./markers.mjs', pathToFileURL(modulePath)).href);
const shots = option('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const only = option('--only');
const steps = mod.flows.flatMap((f) => f.steps).filter((s) => !only || s.id.includes(only));
const ids = new Set(mod.flows.flatMap((f) => f.steps).map((s) => s.id));
const runs = steps.flatMap((step) => step.viewports.map((viewport) => ({ step, viewport })));
const failures = [];

const server = await mod.start({});
// Without partial raster, a reused page paints icons exactly like a new one.
const browser = await chromium.launch({
  args: ['--disable-partial-raster', '--disable-skia-runtime-opts'],
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
});
const context = () =>
  browser.newContext({
    deviceScaleFactor: 1,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    serviceWorkers: 'block',
  });

async function capture(page, { step, viewport }) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await step.go(page, {});
  const png = await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
  return { png, hash: createHash('sha256').update(png).digest('hex') };
}

async function pass(reuse) {
  const hashes = new Map();
  const shared = reuse ? await context() : null;
  const page = shared ? await shared.newPage() : null;
  for (const run of reuse ? [...runs].reverse() : runs) {
    const key = `${run.step.id}@${run.viewport.name}`;
    const own = reuse ? null : await context();
    const p = page ?? (await own.newPage());
    p.setDefaultTimeout(8_000);
    try {
      const { png, hash } = await capture(p, run);
      hashes.set(key, hash);
      if (reuse && shots) writeFileSync(join(shots, `${key}.run2.png`), png);
      if (!reuse) {
        if (shots) writeFileSync(join(shots, `${key}.png`), png);
        for (const name of run.step.screens) {
          if (!markers[name]) failures.push(`${key}: no marker for « ${name} »`);
          else if (!(await markers[name](p))) failures.push(`${key}: « ${name} » not on screen`);
        }
        for (const next of transitionsOf(run.step)) {
          if (!ids.has(next.stepId)) failures.push(`${key}: unknown next step ${next.stepId}`);
          if (!next.click) continue;
          const found = await p.locator(next.click).count();
          if (found !== 1) failures.push(`${key}: ${found} matches for ${next.click}`);
        }
      }
    } catch (e) {
      failures.push(`${key}: ${e.message.split('\n').slice(0, 4).join(' | ')}`);
    }
    await own?.close();
  }
  await shared?.close();
  return hashes;
}

try {
  const first = await pass(false);
  const second = await pass(true);
  let same = 0;
  for (const [key, hash] of first) {
    if (second.get(key) === hash) same++;
    else failures.push(`${key}: screenshots differ between the two runs`);
  }
  console.log(
    `${mod.app.id}: ${steps.length} steps, ${runs.length} screens, run 1 ${first.size}, ` +
      `run 2 ${second.size}, identical ${same}`,
  );
} finally {
  await browser.close();
  await server.stop();
}
for (const f of failures) console.log(`FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
