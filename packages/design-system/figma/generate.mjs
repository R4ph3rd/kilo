#!/usr/bin/env node
/* global process, console, document, window */
// Regenerates kilo-ds.json and plugin/code.js from tokens.json and the Storybook stories.
//   node figma/generate.mjs [--static <built storybook dir>] [--shots <dir>] [--only A,B]
//     [--apps <dir>] [--no-screens] [--allow-screen-failures] [--out <dir>]
//   --out writes kilo-ds.json, code.js and the chunks there instead of over the committed files.
//   KILO_FIGMA_CACHE=<dir> keeps what Chromium rendered there and reuses it, to work on the
//   conversion and the matching alone. Empty it after a change of stories, apps or serialize.mjs.
//   KILO_FIGMA_DATE=AAAA-MM-JJ replaces the date of the inputs (lib/date.mjs).
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import v8 from 'node:v8';
import { chromium } from '@playwright/test';
import prettier from 'prettier';
import { bundle, pluginSource } from './lib/bundle.mjs';
import { generatedDate } from './lib/date.mjs';
import { groupTitle, parseIndex, parseJournal } from './lib/docs.mjs';
import { createBuilder, prune, totals } from './lib/model.mjs';
import { buildScreens, emptyScreens } from './lib/screens/build.mjs';
import { captureScreens, CHROMIUM_ARGS, CHROMIUM_ENV } from './lib/screens/capture.mjs';
import { externalize } from './lib/screens/files.mjs';
import { writeChunks } from './lib/screens/write.mjs';
import { deriveClasses, nestComponents, rootOfStory } from './lib/screens/match.mjs';
import { checkInventory, flowCoverage, INVENTORIES } from './lib/screens/inventory.mjs';
import { loadApps, planScreens } from './lib/screens/plan.mjs';
import { serialize } from './lib/serialize.mjs';
import { sourcesFingerprint, untrackedInputs } from './lib/sources.mjs';
import { buildTokenModel, createMatcher } from './lib/tokens.mjs';
import {
  extractComponents,
  finalizeVariants,
  matrixPlan,
  planVariants,
  propertiesOf,
} from './lib/variants.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = resolve(here, '..');
const repo = resolve(pkg, '../..');
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

/** What `make` returns, kept in KILO_FIGMA_CACHE when it is set. */
async function cached(name, make) {
  const dir = process.env.KILO_FIGMA_CACHE;
  if (!dir) return make();
  const file = join(dir, name);
  if (existsSync(file)) return v8.deserialize(readFileSync(file));
  const value = await make();
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, v8.serialize(value));
  return value;
}

/** Components whose stories live in another component's file. */
const STORY_OVERRIDES = {
  AuditList: (s) => s.id === 'compliance-auditcheckrow--in-audit-list',
  AuditCheckRow: (s) => /AuditCheckRow\.stories/.test(s.importPath) && !/in-audit-list/.test(s.id),
};

function buildStorybook() {
  const given = option('--static');
  if (given) return resolve(given);
  const out = join(pkg, 'storybook-static');
  const res = spawnSync('pnpm', ['run', 'build-storybook'], {
    cwd: pkg,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, STORYBOOK_OUT: out, STORYBOOK_BASE: '/' },
  });
  if (res.status !== 0) throw new Error('storybook build failed');
  return out;
}

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function serve(dir) {
  const server = createServer((req, res) => {
    const path = resolve(dir, '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!path.startsWith(dir + sep) || !existsSync(path) || statSync(path).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
    res.end(readFileSync(path));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }),
    ),
  );
}

// Pictures change what is drawn (skeleton, fade in): wait for them, or the output varies run to run.
const settle = async (page) => {
  await page
    .waitForFunction(
      () =>
        [...document.images].every((i) => i.complete || i.loading === 'lazy') &&
        !document.querySelector('.kl-pimg--loading'),
      null,
      { timeout: 5000 },
    )
    .catch(() => null);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));
    await new Promise((r) => window.setTimeout(r, 60));
  });
};

/** Opens a story and returns its initial args; null when it does not render. */
async function openStory(page, base, id) {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`, { waitUntil: 'load' });
  const info = await page
    .waitForFunction(
      () => {
        if (document.body.classList.contains('sb-show-errordisplay')) return { error: true };
        const r = window.__STORYBOOK_PREVIEW__ && window.__STORYBOOK_PREVIEW__.currentRender;
        if (!r || !r.story || !document.body.classList.contains('sb-show-main')) return false;
        if (!document.querySelector('#storybook-root *')) return false;
        const p = r.story.parameters;
        return {
          args: JSON.parse(JSON.stringify(r.story.initialArgs || {})),
          // The size of the story's default viewport, from its own or the preview's list.
          size:
            (p.viewport &&
              p.viewport.viewports &&
              p.viewport.viewports[p.viewport.defaultViewport] &&
              p.viewport.viewports[p.viewport.defaultViewport].styles) ||
            null,
          layout: p.layout || '',
          // The width of the screen area a story stands for, when it is not the viewport.
          width: p.kiloWidth || 0,
        };
      },
      null,
      { timeout: 15000 },
    )
    .then((h) => h.jsonValue())
    .catch(() => null);
  if (!info || info.error) return null;
  if (info.size)
    await page.setViewportSize({
      width: parseInt(info.size.width, 10),
      height: parseInt(info.size.height, 10),
    });
  await settle(page);
  return info;
}

/**
 * Stories are shrunk to their content before being measured, except `layout: 'fullscreen'` ones
 * (pages, hero, header), which keep the viewport. Media that fill whatever holds them get the width
 * of the slot they usually sit in.
 */
const STORY_WIDTHS = {
  CameraPreview: 320,
  CategoryIllustration: 320,
  ProductCard: 280,
  ProductImage: 320,
};

/** The slot given to a `block` or `fullWidth` variant, so that it shows as a filled column. */
const FILL_WIDTH = 360;

/** Without a width: a flex column aligned to the start gives each child its fit-content width. */
const sizeHost = (page, width) =>
  page.evaluate((w) => {
    const host = document.querySelector('#storybook-root > [data-theme]');
    if (!host) return;
    Object.assign(
      host.style,
      w
        ? { width: `${w}px` }
        : { display: 'flex', flexDirection: 'column', alignItems: 'flex-start' },
    );
  }, width);

async function snapshot(page) {
  const take = (theme) =>
    page.evaluate(
      ([source, t]) => {
        document.documentElement.setAttribute('data-theme', t);
        for (const el of document.querySelectorAll('[data-theme]'))
          el.setAttribute('data-theme', t);
        const walk = new Function(`return (${source})`)();
        return walk(document.querySelector('#storybook-root'));
      },
      [serialize.toString(), theme],
    );
  const light = await take('light');
  const dark = await take('dark');
  await take('light');
  return light ? { light, dark } : null;
}

/** Runs the app scenarios; without any, the screens are empty. */
async function screensOf(library, matcher) {
  if (args.includes('--no-screens')) return emptyScreens();
  const apps = await loadApps(resolve(option('--apps') || join(repo, 'apps')));
  if (!apps.length) return emptyScreens();
  const plan = planScreens(apps);
  // Before the browser: a screen or a transition of an inventory without a scenario stops here.
  const missing = apps.flatMap(({ dir }) => {
    const file = join(repo, 'docs/design-system/screens', INVENTORIES[dir] || '');
    // Another `--apps` directory is not what the inventories describe.
    if (option('--apps') || !INVENTORIES[dir] || !existsSync(file)) return [];
    return checkInventory(plan, dir, readFileSync(file, 'utf8'));
  });
  if (missing.length)
    throw new Error(`Inventaire non couvert (${missing.length}) :\n  ${missing.join('\n  ')}`);
  for (const f of flowCoverage(plan))
    console.log(
      `${f.journey} | ${f.title} : ${f.steps} étapes, ${f.states} états, ${f.links} liens` +
        (f.alone.length ? `, sans transition : ${f.alone.join(' ')}` : ''),
    );
  const { shots } = await cached('screens.bin', () => capturedScreens(plan));
  return buildScreens(plan, shots, library, matcher);
}

async function capturedScreens(plan) {
  const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
  const env = { ...process.env, ...CHROMIUM_ENV };
  const browser = await chromium.launch({ args: CHROMIUM_ARGS, executablePath, env });
  try {
    const started = Date.now();
    const { shots, failures } = await captureScreens(browser, plan.runs, {
      executablePath,
      jobs: Number(process.env.KILO_FIGMA_JOBS) || undefined,
    });
    if (failures.length && !args.includes('--allow-screen-failures'))
      throw new Error(`Écrans en échec (${failures.length}) :\n  ${failures.join('\n  ')}`);
    for (const f of failures) console.warn('écran en échec :', f);
    console.log(`écrans capturés en ${Math.round((Date.now() - started) / 1000)} s`);
    return { shots };
  } finally {
    await browser.close();
  }
}

async function main() {
  const untracked = untrackedInputs(repo);
  if (untracked.length)
    console.warn(
      `Fichiers non suivis par git, absents de l'empreinte : ${untracked.join(', ')}. ` +
        "S'ils font partie de la source, « git add » puis relancez.",
    );
  const dir = buildStorybook();
  const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  const stories = Object.values(index.entries).filter((e) => e.type === 'story');
  const tokens = JSON.parse(readFileSync(join(pkg, 'src/tokens/tokens.json'), 'utf8'));
  const version = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version;
  const docs = parseIndex(readFileSync(join(repo, 'docs/design-system/INDEX.md'), 'utf8'));
  const only = option('--only') ? option('--only').split(',') : null;
  const shots = option('--shots');
  if (shots) mkdirSync(shots, { recursive: true });

  const builder = createBuilder(createMatcher(tokens));
  const server = await serve(dir);
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    env: { ...process.env, ...CHROMIUM_ENV },
  });
  const skipped = [];
  const all = extractComponents(join(pkg, 'src/index.ts')).filter(
    (c) => !only || only.includes(c.name),
  );
  const results = new Array(all.length);
  let next = 0;
  const worker = async () => {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    while (next < all.length) {
      const i = next++;
      results[i] = await capture(page, all[i]);
    }
    await page.close();
  };

  function sourceOf(comp) {
    return readFileSync(comp.file, 'utf8');
  }

  async function capture(page, comp) {
    const folder = comp.file.split('/').slice(-2)[0];
    const match =
      STORY_OVERRIDES[comp.name] ||
      ((s) => s.importPath.endsWith(`/components/${folder}/${comp.name}.stories.tsx`));
    const own = [];
    for (const s of stories.filter(match)) {
      const info = await openStory(page, server.url, s.id);
      if (info) own.push({ id: s.id, name: s.name, args: info.args });
      else skipped.push(`${comp.name}: ${s.id} ne s'affiche pas`);
    }
    const variants = [];
    let shot = false;
    const render = async (v) => {
      const info = await openStory(page, server.url, v.story);
      if (!info) return;
      if (v.args) {
        // Wait for the re-render itself: under load it can take longer than any fixed delay.
        await page.evaluate(
          ([storyId, updatedArgs]) =>
            new Promise((done) => {
              const { channel } = window.__STORYBOOK_PREVIEW__;
              channel.once('storyRendered', done);
              window.setTimeout(done, 5000);
              channel.emit('updateStoryArgs', { storyId, updatedArgs });
            }),
          [v.story, v.args],
        );
        await settle(page);
      }
      if (info.width || info.layout !== 'fullscreen') {
        const fills = v.props.block === 'true' || v.props.fullWidth === 'true';
        const width = info.width || STORY_WIDTHS[comp.name] || (fills ? FILL_WIDTH : undefined);
        await sizeHost(page, width);
        await settle(page);
      }
      const snap = await snapshot(page);
      if (!snap) {
        // A closed overlay or another empty value draws nothing: it has no variant.
        if (v.axis) return;
        skipped.push(`${comp.name} ${v.name}: rien de visible`);
        return;
      }
      const root = rootOfStory(snap.light, comp.name, sourceOf(comp));
      variants.push({ ...v, snap, draws: JSON.stringify(snap), root });
      if (shots && !shot) {
        shot = true;
        await page.screenshot({ path: join(shots, `${comp.name}.png`) });
      }
    };
    for (const v of planVariants(own, comp.axes)) await render(v);
    for (const v of matrixPlan(variants.slice(), comp.axes)) await render(v);
    if (!variants.length) {
      skipped.push(`${comp.name}: aucune variante`);
      return null;
    }
    console.log(`${comp.name}: ${variants.length} rendus`);
    return { comp, own, variants };
  }

  let rendered;
  try {
    rendered = await cached('components.bin', async () => {
      await Promise.all(Array.from({ length: 4 }, worker));
      return { results, skipped };
    });
  } finally {
    await browser.close();
    server.close();
  }
  if (rendered.results !== results) {
    results.splice(0, results.length, ...rendered.results);
    skipped.push(...rendered.skipped);
  }

  // Converted afterwards, in export order, so that the output does not depend on the workers.
  const components = [];
  const inert = [];
  const classes = deriveClasses(
    results
      .filter(Boolean)
      .map((r) => ({ name: r.comp.name, variants: r.variants.map((v) => v.root) })),
  );
  for (const result of results.filter(Boolean)) {
    const { comp, own } = result;
    const renders = result.variants.map((v) => ({
      props: v.props,
      name: v.name,
      axis: v.axis,
      cls: v.root ? v.root.cls : [],
      node: builder.add(v.snap.light, v.snap.dark, comp.name),
    }));
    const kept = finalizeVariants(renders);
    if (kept.inert.length) inert.push(`${comp.name}: ${kept.inert.join(', ')}`);
    const properties = propertiesOf(kept.variants);
    const swaps = comp.axes.filter((a) => a.swap).map((a) => a.prop);
    components.push({
      name: comp.name,
      description: docs.summaries[comp.name] || '',
      notes: docs.notes[comp.name] || '',
      storyPath: `/storybook/?path=/story/${own[0].id}`,
      properties,
      match: classes[comp.name] ? { classes: classes[comp.name] } : null,
      ...(swaps.length ? { swaps } : {}),
      variants: kept.variants,
    });
  }
  skipped.sort();

  const names = new Set(components.map((c) => c.name));
  const pages = docs.sections
    .map((s) => ({ name: s.name, components: s.components.filter((n) => names.has(n)) }))
    .filter((p) => p.components.length)
    .map((p) => ({ title: groupTitle(p.name), ...p }));
  const { nodes, svgs } = prune(components, builder.nodes, builder.svgs);
  const ecarts = builder.ecarts();
  nestComponents({ components, nodes, svgs });
  const matcher = createMatcher(tokens);
  const captured = only ? emptyScreens() : await screensOf({ components, nodes, svgs }, matcher);
  const { screens, files } = externalize(captured);
  const data = {
    meta: {
      name: tokens.name,
      // 2: variants are real props and examples apart, layouts fit Figma's rules.
      layout: 2,
      version,
      date: generatedDate(repo, process.env.KILO_FIGMA_DATE),
      storybook: '/storybook/',
      sources: sourcesFingerprint(repo),
    },
    tokens: buildTokenModel(tokens),
    // Read with the version: a release changes both package.json (a fingerprinted input) and it.
    journal: parseJournal(readFileSync(join(repo, 'CHANGELOG.md'), 'utf8')),
    pages,
    components,
    nodes,
    svgs,
    totals: totals(ecarts),
    ecarts,
    skipped,
    screens,
  };
  if (only) {
    console.log('--only: files not written');
    return;
  }
  const json = await prettier.format(JSON.stringify(data), { parser: 'json', printWidth: 100 });
  const out = option('--out') && resolve(option('--out'));
  if (out) {
    mkdirSync(join(out, 'plugin'), { recursive: true });
    copyFileSync(join(here, 'plugin/manifest.json'), join(out, 'plugin/manifest.json'));
  }
  writeFileSync(join(out || here, 'kilo-ds.json'), json);
  writeFileSync(
    join(out || here, 'plugin/code.js'),
    bundle(data, pluginSource(join(here, 'plugin'))),
  );
  await writeChunks(join(out || here, 'plugin'), files);
  const variantCount = components.reduce((a, c) => a + c.variants.length, 0);
  console.log(
    `${components.length} composants, ${variantCount} variantes, ${nodes.length} calques uniques, ` +
      `${data.totals.distinct} écarts distincts (${data.totals.occurrences} occurrences), ` +
      `${skipped.length} ignorés`,
  );
  for (const [kind, t] of Object.entries(data.totals.byKind))
    console.log(`  ${kind}: ${t.distinct} distincts, ${t.occurrences} occurrences`);
  const size = JSON.stringify(captured).length;
  console.log(
    `écrans : ${captured.index.reduce((a, p) => a + p.frames, 0)} cadres, ` +
      `${captured.index.length} flux, ${(size / 1e6).toFixed(2)} Mo, ${files.length} fichiers séparés`,
  );
  const unmatched = components.filter((c) => !c.match).map((c) => c.name);
  console.log('composants sans identification propre :', unmatched.join(', ') || 'aucun');
  for (const s of skipped) console.log('ignoré:', s);
  for (const s of inert) console.log('sans effet sur le rendu:', s);
}

await main();
