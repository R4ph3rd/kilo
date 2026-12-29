import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import {
  checkGenerated,
  DATA_FILE,
  packageFigmaPlugin,
  PLUGIN_DIR,
} from './package-figma-plugin.mjs';

const skip = process.platform === 'win32' && 'needs the zip and unzip tools';
const CODE = `${PLUGIN_DIR}/code.js`;

/** A committed miniature repository; the generator is replaced by a function. */
function withRepo(run) {
  const root = mkdtempSync(join(tmpdir(), 'kilo-figma-test-'));
  const git = (...a) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...a], { cwd: root });
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  try {
    write('package.json', '{"version":"9.8.7"}');
    write(DATA_FILE, '{"meta":{"date":"2030-01-02"}}');
    write(CODE, 'const DATA = 1;\n');
    for (const f of ['manifest.json', 'ui.html', 'code.src.js']) write(`${PLUGIN_DIR}/${f}`, f);
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'init', '--no-gpg-sign');
    run({ root, write });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const list = (zip) =>
  execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n').sort();

test('the zip holds exactly the three plugin files under one folder', { skip }, () => {
  withRepo(({ root }) => {
    const options = { root, outDir: join(root, 'out'), generate: () => {} };
    const zip = packageFigmaPlugin(options);
    assert.equal(zip, join(root, 'out', 'kilo-figma-plugin-9.8.7.zip'));
    // Twice: the archive is replaced, not appended to.
    packageFigmaPlugin(options);
    assert.deepEqual(list(zip), [
      'kilo-figma-plugin/code.js',
      'kilo-figma-plugin/manifest.json',
      'kilo-figma-plugin/ui.html',
    ]);
  });
});

test('a stale code.js fails and no zip is written', { skip }, () => {
  withRepo(({ root, write }) => {
    const generate = () => write(CODE, 'const DATA = 2;\n');
    const outDir = join(root, 'out');
    assert.throws(() => packageFigmaPlugin({ root, outDir, generate }), /stale[\s\S]*code\.js/);
    assert.throws(() => list(join(outDir, 'kilo-figma-plugin-9.8.7.zip')));
  });
});

test('the generator gets the committed date', () => {
  withRepo(({ root }) => {
    let date;
    checkGenerated(root, (_root, env) => (date = env.KILO_FIGMA_DATE));
    assert.equal(date, '2030-01-02');
  });
});
