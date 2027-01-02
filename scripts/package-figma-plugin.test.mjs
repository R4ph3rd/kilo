import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { chunkHtml, manifestUi } from '../packages/design-system/figma/lib/screens/files.mjs';
import { sourcesFingerprint } from '../packages/design-system/figma/lib/sources.mjs';
import { digestDifferences, figmaDigest } from './figma-digest.mjs';
import {
  checkGenerated,
  DATA_FILE,
  packageFigmaPlugin,
  PLUGIN_DIR,
} from './package-figma-plugin.mjs';

const skip = process.platform === 'win32' && 'needs the zip and unzip tools';
const CODE = `${PLUGIN_DIR}/code.js`;
const VERIFY = `${PLUGIN_DIR}/verify.src.js`;
const CSS = 'packages/design-system/src/styles/kilo.css';
const MANIFEST = `${PLUGIN_DIR}/manifest.json`;
const chunkFile = (name) => `${PLUGIN_DIR}/${name}.html`;
const manifest = (names) => json({ name: 'Kilo', main: 'code.js', ui: manifestUi(names) });

/** One screen page with two linked frames, as a chunk holds it; `w` stands for the geometry. */
const page = (key, { w = 100, name = `${key} vide`, to = `${key}/b` } = {}) => ({
  key,
  title: `10 ${key}`,
  app: 'Caisse',
  flow: key,
  sections: [
    {
      title: key,
      frames: [
        { key: `${key}/a`, name, node: w, link: { to, path: [w] } },
        { key: `${key}/b`, name: `${key} plein`, node: 0 },
      ],
    },
  ],
});

/** Writes kilo-ds.json, code.js, manifest.json and one chunk file per page. */
function writeChunked(write, made, pages) {
  const names = pages.map((_, i) => `screens-${i + 1}`);
  const d = made();
  d.screens = { chunks: [], files: names };
  write(DATA_FILE, json(d));
  write(CODE, code(d));
  write(MANIFEST, manifest(names));
  pages.forEach((p, i) =>
    write(chunkFile(names[i]), chunkHtml({ pages: [p], nodes: [], svgs: [] }, i)),
  );
}
const chunkFiles = (root) =>
  readdirSync(join(root, PLUGIN_DIR))
    .filter((f) => f.startsWith('screens-'))
    .sort();

/** One file per input of the fingerprint, besides package.json. */
const SOURCES = {
  'docs/design-system/INDEX.md': '# Index',
  [CSS]: '.kl-btn { padding: 8px; }',
  'packages/design-system/.storybook/main.ts': 'export default {};',
  'packages/design-system/figma/generate.mjs': '// generator',
  'packages/design-system/figma/lib/model.mjs': '// model',
  [`${PLUGIN_DIR}/code.src.js`]: 'run(DATA);',
  [VERIFY]: 'verify(DATA);',
};

/** A miniature kilo-ds.json: one component holding a text and a painted box. */
function data({
  text = 'Valider',
  fill = 'primary',
  width = 100,
  date = '2030-01-02',
  sources,
} = {}) {
  return {
    meta: { name: 'Kilo', version: '9.8.7', date, storybook: '/storybook/', sources },
    tokens: {},
    pages: [],
    components: [{ name: 'Button', variants: [{ props: { story: 'Base' }, node: 2 }] }],
    nodes: [
      { t: 'T', s: text, w: width - 20, h: 20, ff: 'Figtree', fs: 16 },
      { t: 'F', n: 'div', w: width - 10, h: 20, c: [[0, 0, 0]] },
      { t: 'F', n: 'kl-btn', w: width, h: 48, f: { v: fill }, l: { m: 'H' }, c: [[1, 5, 14]] },
    ],
    svgs: [],
    skipped: [],
  };
}
const json = (d) => JSON.stringify(d);
const code = (d, source = 'run(DATA);') =>
  `// header\nconst DATA = ${JSON.stringify(d)};\n${source}\n`;

/** A repository root; the generator is replaced by a function that writes the given files. */
async function withRepo(run) {
  const root = mkdtempSync(join(tmpdir(), 'kilo-figma-test-'));
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  try {
    write('package.json', '{"version":"9.8.7"}');
    for (const [file, text] of Object.entries(SOURCES)) write(file, text);
    write(`${PLUGIN_DIR}/ui.html`, 'ui.html');
    write(MANIFEST, manifest([]));
    const sources = sourcesFingerprint(root);
    /** kilo-ds.json and code.js as committed or generated for these sources. */
    const made = (options) => data({ sources, ...options });
    write(DATA_FILE, json(made()));
    write(CODE, code(made()));
    const generates = (d, source) => () => {
      write(DATA_FILE, json(d));
      write(CODE, code(d, source));
    };
    await run({ root, write, made, generates, read: (f) => readFileSync(join(root, f), 'utf8') });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const list = (zip) =>
  execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n').sort();

test('the zip holds the three plugin files, with the fresh code.js', { skip }, async () => {
  await withRepo(async ({ root, made, generates, read }) => {
    // Another machine: other widths, the unpainted wrapper collapsed.
    const fresh = made({ width: 103 });
    fresh.nodes[2].c = [[0, 5, 14]];
    const options = { root, outDir: join(root, 'out'), generate: generates(fresh) };
    const zip = await packageFigmaPlugin(options);
    assert.equal(zip, join(root, 'out', 'kilo-figma-plugin-9.8.7.zip'));
    // Twice: the archive is replaced, not appended to.
    await packageFigmaPlugin(options);
    assert.deepEqual(list(zip), [
      'kilo-figma-plugin/code.js',
      'kilo-figma-plugin/manifest.json',
      'kilo-figma-plugin/ui.html',
    ]);
    const shipped = execFileSync('unzip', ['-p', zip, 'kilo-figma-plugin/code.js']).toString();
    assert.equal(shipped, code(fresh));
    assert.equal(read(CODE), code(made()));
    assert.equal(read(DATA_FILE), json(made()));
  });
});

test('a chunked plugin is zipped with its chunks and put back', { skip }, async () => {
  await withRepo(async ({ root, write, made, read }) => {
    writeChunked(write, made, [page('vente'), page('retour')]);
    const committed = read(chunkFile('screens-1'));
    // Another machine: other geometry, and the chunks cut elsewhere.
    const generate = () =>
      writeChunked(write, made, [
        page('vente', { w: 103 }),
        page('retour', { w: 7 }),
        { ...page('vente'), sections: [] },
      ]);
    await assert.rejects(checkGenerated(root, generate), /screen page 10 vente/);
    const fresh = () =>
      writeChunked(write, made, [page('vente', { w: 103 }), page('retour', { w: 7 })]);
    const zip = await packageFigmaPlugin({ root, outDir: join(root, 'out'), generate: fresh });
    assert.deepEqual(
      list(zip),
      ['code.js', 'manifest.json', 'screens-1.html', 'screens-2.html', 'ui.html'].map(
        (f) => `kilo-figma-plugin/${f}`,
      ),
    );
    assert.deepEqual(chunkFiles(root), ['screens-1.html', 'screens-2.html']);
    assert.equal(read(chunkFile('screens-1')), committed);
  });
});

test('chunks are compared by content, and new ones are removed', async () => {
  await withRepo(async ({ root, write, made, read }) => {
    writeChunked(write, made, [page('vente'), page('retour')]);
    const committed = [read(MANIFEST), read(chunkFile('screens-2'))];
    for (const changed of [
      [page('vente'), page('retour', { name: 'autre' })],
      [page('vente'), page('retour', { to: 'vente/a' })],
      [page('retour'), page('vente')],
      [page('vente'), page('retour'), page('prix')],
    ]) {
      const generate = () => writeChunked(write, made, changed);
      await assert.rejects(checkGenerated(root, generate), /screen page/);
      assert.deepEqual(chunkFiles(root), ['screens-1.html', 'screens-2.html']);
      assert.deepEqual([read(MANIFEST), read(chunkFile('screens-2'))], committed);
    }
  });
});

test('a committed chunk file or manifest entry that does not match fails', async () => {
  for (const [file, text, message] of [
    [chunkFile('screens-3'), 'leftover', /not the chunk files/],
    [MANIFEST, manifest([]), /`ui` does not list/],
  ]) {
    await withRepo(async ({ root, write, made }) => {
      const pages = [page('vente'), page('retour')];
      writeChunked(write, made, pages);
      write(file, text);
      const generate = () => writeChunked(write, made, pages);
      await assert.rejects(checkGenerated(root, generate), message);
    });
  }
});

test('stale files fail, no zip is written and the files are put back', { skip }, async () => {
  for (const [change, source, message] of [
    [{ text: 'Annuler' }, undefined, /component Button/],
    [{ fill: 'danger' }, undefined, /component Button/],
    [{}, 'run(DATA, 2);', /plugin source/],
  ]) {
    await withRepo(async ({ root, made, generates, read }) => {
      const outDir = join(root, 'out');
      const generate = generates(made(change), source);
      await assert.rejects(packageFigmaPlugin({ root, outDir, generate }), message);
      assert.throws(() => readFileSync(join(outDir, 'kilo-figma-plugin-9.8.7.zip')), /ENOENT/);
      assert.equal(read(CODE), code(made()));
    });
  }
});

test('a code.js that does not embed kilo-ds.json fails', async () => {
  await withRepo(async ({ root, write, made, generates }) => {
    write(CODE, code(made({ width: 90 })));
    await assert.rejects(checkGenerated(root, generates(made())), /not that of kilo-ds\.json/);
  });
});

test('the generator gets the committed date', async () => {
  await withRepo(async ({ root }) => {
    let date;
    await checkGenerated(root, (_root, env) => (date = env.KILO_FIGMA_DATE));
    assert.equal(date, '2030-01-02');
  });
});

test('a CSS-only edit fails before the generator runs', async () => {
  await withRepo(async ({ root, write }) => {
    write(CSS, '.kl-btn { padding: 12px; }');
    const generate = () => assert.fail('the generator ran');
    await assert.rejects(checkGenerated(root, generate), /sources changed, regenerate/);
  });
});

test('an edit to verify.src.js makes the check stale before the generator runs', async () => {
  await withRepo(async ({ root, write }) => {
    // The « Vérifier » part of the plugin is bundled into code.js like code.src.js is.
    write(VERIFY, 'verify(DATA, 2);');
    const generate = () => assert.fail('the generator ran');
    await assert.rejects(checkGenerated(root, generate), /sources changed, regenerate/);
  });
});

test('a kilo-ds.json without meta.sources fails', async () => {
  await withRepo(async ({ root, write }) => {
    write(DATA_FILE, json(data()));
    write(CODE, code(data()));
    const generate = () => assert.fail('the generator ran');
    await assert.rejects(checkGenerated(root, generate), /sources changed, regenerate/);
  });
});

test('the digest ignores measured geometry and keeps order, texts and bindings', () => {
  const differs = (b) => digestDifferences(figmaDigest(data()), figmaDigest(b));
  const moved = data({ width: 140, date: '2031-01-01' });
  Object.assign(moved.nodes[2], { l: { m: 'V', hug: [1, 1] }, wv: 'size-touch', ml: 1 });
  assert.deepEqual(differs(moved), []);
  const version = data();
  version.meta.version = '10.0.0';
  assert.deepEqual(differs(version), ['meta']);
  const added = data();
  added.nodes[2].c.push([0, 0, 0]);
  assert.deepEqual(differs(added), ['component Button']);
});

test('the digest covers the screen structure, not their geometry, variants or écarts', () => {
  const withScreens = (pages, more = {}) => {
    const d = data();
    d.screens = { chunks: [{ pages, nodes: [], svgs: [] }], ...more };
    return figmaDigest(d);
  };
  const base = withScreens([page('vente'), page('retour')]);
  const differs = (b) => digestDifferences(base, b);
  const moved = withScreens([page('vente', { w: 5 }), page('retour')], {
    variants: { sets: { Button: [] }, nodes: [1], svgs: [] },
    ecarts: [{ kind: 'x' }],
  });
  assert.deepEqual(differs(moved), []);
  assert.deepEqual(differs(withScreens([page('vente'), page('retour', { name: 'x' })])), [
    'screen page 10 retour',
  ]);
  assert.deepEqual(differs(withScreens([page('vente', { to: 'x' }), page('retour')])), [
    'screen page 10 vente',
  ]);
  assert.deepEqual(differs(withScreens([page('retour'), page('vente')])), ['screen page order']);
  const title = page('vente');
  title.title = '11 vente';
  assert.deepEqual(differs(withScreens([title, page('retour')])), ['screen page 10 vente']);
  const order = page('vente');
  order.sections[0].frames.reverse();
  assert.deepEqual(differs(withScreens([order, page('retour')])), ['screen page 10 vente']);
});

/** One page whose first frame has three transitions, and the flow index. */
function linked(change = () => {}) {
  const made = page('vente');
  made.journey = 'Caisse — Vente et retours';
  const [frame] = made.sections[0].frames;
  Object.assign(frame, { col: 0, row: 0, viewport: 'Till', theme: 'light' });
  frame.more = [
    { to: 'vente/dialog', path: [1], overlay: true },
    { to: 'vente/a', path: [], back: true },
  ];
  const flow = { key: 'vente', journey: made.journey, steps: 2, states: 3, links: 3, frames: 2 };
  const index = [flow, { ...flow, key: 'retour' }];
  change({ page: made, frame, index });
  const d = data();
  d.screens = { index, chunks: [{ pages: [made], nodes: [], svgs: [] }] };
  return figmaDigest(d);
}

test('the digest covers every transition, not the layer it sits on', () => {
  const differs = (change) => digestDifferences(linked(), linked(change));
  assert.deepEqual(
    differs(({ frame }) => {
      frame.link.path = [9];
      frame.more[0].path = [4, 2];
    }),
    [],
  );
  for (const change of [
    ({ frame }) => (frame.link.to = 'x'),
    ({ frame }) => (frame.link.overlay = true),
    ({ frame }) => (frame.more[0].to = 'x'),
    ({ frame }) => delete frame.more[0].overlay,
    ({ frame }) => delete frame.more[1].back,
    ({ frame }) => frame.more.pop(),
    ({ frame }) => frame.more.reverse(),
    ({ frame }) => delete frame.more,
  ]) {
    assert.deepEqual(differs(change), ['screen page 10 vente'], String(change));
  }
});

test('the digest covers the journey grouping and the flow starting points', () => {
  const differs = (change) => digestDifferences(linked(), linked(change));
  assert.deepEqual(
    differs(({ page }) => (page.journey = 'Caisse — Stocks')),
    ['screen page 10 vente'],
  );
  // The starting point of a flow is its light frame in the first column and row, per viewport.
  for (const [key, value] of [
    ['col', 1],
    ['row', 1],
    ['viewport', 'Mobile'],
    ['theme', 'dark'],
  ]) {
    assert.deepEqual(
      differs(({ frame }) => (frame[key] = value)),
      ['screen page 10 vente'],
      key,
    );
  }
  for (const change of [
    ({ index }) => index.reverse(),
    ({ index }) => (index[1].journey = 'Caisse — Stocks'),
    ({ index }) => (index[0].links = 2),
    ({ index }) => index.pop(),
  ]) {
    assert.deepEqual(differs(change), ['screen flow index'], String(change));
  }
});

/** The files the script needs to run from a copy of the repository. */
const SCRIPT_FILES = [
  'scripts/package-figma-plugin.mjs',
  'scripts/figma-digest.mjs',
  'packages/design-system/figma/lib/sources.mjs',
  'packages/design-system/figma/lib/date.mjs',
  'packages/design-system/figma/lib/bundle.mjs',
  'packages/design-system/figma/lib/screens/files.mjs',
];

/**
 * Stands in for `pnpm`: overwrites the generated files, then leaves the work to a child of its own
 * that writes them again later, as the real generator below pnpm would.
 */
const SLOW_PNPM = `#!/usr/bin/env node
const { spawn } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const files = ${JSON.stringify([
  DATA_FILE,
  CODE,
  MANIFEST,
  chunkFile('screens-1'),
  chunkFile('screens-2'),
  // One more than committed: it has to go.
  chunkFile('screens-3'),
])};
const late = \`setTimeout(() => {
  for (const f of \${JSON.stringify(files)}) require('node:fs').writeFileSync(f, 'late');
}, 2000);\`;
spawn(process.execPath, ['-e', late], { stdio: 'ignore' }).on('spawn', () => {
  for (const f of files) writeFileSync(f, 'half generated');
  writeFileSync('generating', '');
});
setTimeout(() => {}, 30_000);
`;

const posixOnly = process.platform === 'win32' && 'needs POSIX signals';

for (const [signal, status] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
]) {
  test(`--check restores the files on ${signal}`, { skip: posixOnly }, async () => {
    await withRepo(async ({ root: temp, write, read }) => {
      // Resolved: the script compares its own real path with the one it is started with.
      const root = realpathSync(temp);
      const here = dirname(fileURLToPath(import.meta.url));
      for (const file of SCRIPT_FILES) {
        mkdirSync(dirname(join(root, file)), { recursive: true });
        copyFileSync(join(here, '..', file), join(root, file));
      }
      // The copies are sources of the fingerprint: commit the files again for this tree.
      const sources = sourcesFingerprint(root);
      writeChunked(write, () => data({ sources }), [page('vente'), page('retour')]);
      const files = [DATA_FILE, CODE, MANIFEST, chunkFile('screens-1'), chunkFile('screens-2')];
      const committed = files.map((file) => read(file));
      mkdirSync(join(root, 'bin'));
      writeFileSync(join(root, 'bin', 'pnpm'), SLOW_PNPM);
      chmodSync(join(root, 'bin', 'pnpm'), 0o755);

      const child = spawn(process.execPath, [join(root, SCRIPT_FILES[0]), '--check'], {
        env: { ...process.env, PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH}` },
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let stderr = '';
      child.stderr.on('data', (d) => (stderr += d));
      const closed = new Promise((done) => child.on('close', (c, s) => done([c, s])));
      try {
        for (let i = 0; !existsSync(join(root, 'generating')); i++) {
          assert.ok(i < 500 && child.exitCode === null, `the generator did not start\n${stderr}`);
          await sleep(20);
        }
        assert.equal(read(CODE), 'half generated');
        child.kill(signal);
        assert.deepEqual(await closed, [status, null], stderr);
        assert.match(stderr, new RegExp(`interrupted by ${signal}`));
        // Longer than the delay of the late write: nothing of the generator survived.
        await sleep(2500);
        assert.deepEqual(
          files.map((file) => read(file)),
          committed,
        );
        assert.deepEqual(chunkFiles(root), ['screens-1.html', 'screens-2.html']);
      } finally {
        child.kill('SIGKILL');
      }
    });
  });
}
