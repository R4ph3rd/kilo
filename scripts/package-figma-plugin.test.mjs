import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { digestDifferences, figmaDigest } from './figma-digest.mjs';
import {
  checkGenerated,
  DATA_FILE,
  packageFigmaPlugin,
  PLUGIN_DIR,
} from './package-figma-plugin.mjs';

const skip = process.platform === 'win32' && 'needs the zip and unzip tools';
const CODE = `${PLUGIN_DIR}/code.js`;

/** A miniature kilo-ds.json: one component holding a text and a painted box. */
function data({ text = 'Valider', fill = 'primary', width = 100, date = '2030-01-02' } = {}) {
  return {
    meta: { name: 'Kilo', version: '9.8.7', date, storybook: '/storybook/' },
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
function withRepo(run) {
  const root = mkdtempSync(join(tmpdir(), 'kilo-figma-test-'));
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  try {
    write('package.json', '{"version":"9.8.7"}');
    write(DATA_FILE, json(data()));
    write(CODE, code(data()));
    for (const f of ['manifest.json', 'ui.html']) write(`${PLUGIN_DIR}/${f}`, f);
    const generates = (d, source) => () => {
      write(DATA_FILE, json(d));
      write(CODE, code(d, source));
    };
    run({ root, write, generates, read: (f) => readFileSync(join(root, f), 'utf8') });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const list = (zip) =>
  execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n').sort();

test('the zip holds the three plugin files, with the fresh code.js', { skip }, () => {
  withRepo(({ root, generates, read }) => {
    // Another machine: other widths, the unpainted wrapper collapsed.
    const fresh = data({ width: 103 });
    fresh.nodes[2].c = [[0, 5, 14]];
    const options = { root, outDir: join(root, 'out'), generate: generates(fresh) };
    const zip = packageFigmaPlugin(options);
    assert.equal(zip, join(root, 'out', 'kilo-figma-plugin-9.8.7.zip'));
    // Twice: the archive is replaced, not appended to.
    packageFigmaPlugin(options);
    assert.deepEqual(list(zip), [
      'kilo-figma-plugin/code.js',
      'kilo-figma-plugin/manifest.json',
      'kilo-figma-plugin/ui.html',
    ]);
    const shipped = execFileSync('unzip', ['-p', zip, 'kilo-figma-plugin/code.js']).toString();
    assert.equal(shipped, code(fresh));
    assert.equal(read(CODE), code(data()));
    assert.equal(read(DATA_FILE), json(data()));
  });
});

test('stale files fail, no zip is written and the files are put back', { skip }, () => {
  for (const [fresh, source, message] of [
    [data({ text: 'Annuler' }), undefined, /component Button/],
    [data({ fill: 'danger' }), undefined, /component Button/],
    [data(), 'run(DATA, 2);', /plugin source/],
  ]) {
    withRepo(({ root, generates, read }) => {
      const outDir = join(root, 'out');
      const generate = generates(fresh, source);
      assert.throws(() => packageFigmaPlugin({ root, outDir, generate }), message);
      assert.throws(() => readFileSync(join(outDir, 'kilo-figma-plugin-9.8.7.zip')), /ENOENT/);
      assert.equal(read(CODE), code(data()));
    });
  }
});

test('a code.js that does not embed kilo-ds.json fails', () => {
  withRepo(({ root, write, generates }) => {
    write(CODE, code(data({ width: 90 })));
    assert.throws(() => checkGenerated(root, generates(data())), /not that of kilo-ds\.json/);
  });
});

test('the generator gets the committed date', () => {
  withRepo(({ root }) => {
    let date;
    checkGenerated(root, (_root, env) => (date = env.KILO_FIGMA_DATE));
    assert.equal(date, '2030-01-02');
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
