// K-PLT-173: the licence notice of zxing-cpp (Apache-2.0, compiled inside zxing-wasm) and of
// zxing-wasm (MIT) ships with the apps. The static file lives in apps/desktop/public, so Vite
// copies it to apps/desktop/dist, which Tauri (frontendDist) and Capacitor (webDir) package.
// The test runs the web build, then checks the built file byte for byte and the texts it contains.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { describe, it } from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const desktop = join(root, 'apps/desktop');
const sourcePath = join(desktop, 'public/THIRD-PARTY-NOTICES.txt');
const builtPath = join(desktop, 'dist/THIRD-PARTY-NOTICES.txt');
const shell = process.platform === 'win32';

// SHA-256 of apache-2.0 text fetched from zxing-cpp at commit 16f1d281f280700abb73ea14b16f6af197a98a09
// (https://raw.githubusercontent.com/zxing-cpp/zxing-cpp/<commit>/LICENSE, 202 lines).
const APACHE_SHA256 = 'c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08';
const APACHE_START =
  '--- Texte de la licence Apache License, Version 2.0 (zxing-cpp/LICENSE) ---\n\n';
const APACHE_END = '--- Fin de la licence Apache License, Version 2.0 ---';
const MIT_START = '--- Texte de la licence MIT (zxing-wasm/LICENSE) ---\n\n';
const MIT_END = '--- Fin de la licence MIT ---';

const requireDesktop = createRequire(join(desktop, 'package.json'));
const sliceBetween = (text, start, end) => {
  const from = text.indexOf(start);
  assert.notEqual(from, -1, `marker missing: ${start.trim()}`);
  const body = from + start.length;
  const to = text.indexOf(end, body);
  assert.notEqual(to, -1, `end marker missing: ${end}`);
  return text.slice(body, to);
};
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

describe('third-party notice', () => {
  const notice = readFileSync(sourcePath, 'utf8');

  it('reproduces the Apache-2.0 text of zxing-cpp unchanged', () => {
    const apache = sliceBetween(notice, APACHE_START, APACHE_END);
    assert.equal(sha256(apache), APACHE_SHA256);
    assert.match(apache, /^\s*Apache License\n\s*Version 2\.0, January 2004/);
  });

  it('reproduces the MIT text of zxing-wasm unchanged', () => {
    const pkgDir = join(desktop, 'node_modules/zxing-wasm');
    const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
    assert.equal(version, '3.1.9', 'zxing-wasm version changed: update the notice');
    const mit = readFileSync(join(pkgDir, 'LICENSE'), 'utf8');
    assert.equal(sliceBetween(notice, MIT_START, MIT_END), `${mit}\n`);
  });

  it('names the zxing-cpp commit that zxing-wasm 3.1.9 was built from', () => {
    const { ZXING_CPP_COMMIT, ZXING_WASM_VERSION } = requireDesktop('zxing-wasm');
    assert.equal(ZXING_WASM_VERSION, '3.1.9');
    assert.match(notice, new RegExp(`zxing-cpp, commit ${ZXING_CPP_COMMIT}\\b`));
    assert.match(notice, /zxing-wasm 3\.1\.9/);
  });

  it('gives the copyright holder of zxing-cpp', () => {
    assert.match(notice, /Copyright 2019 Axel Waggershauser/);
    assert.match(notice, /Copyright 2026 Axel Waggershauser/);
  });
});

describe('third-party notice in the web build output', () => {
  it('is copied byte for byte into dist, which Tauri and Capacitor package', () => {
    const build = spawnSync('pnpm', ['--filter', '@kilo/desktop', 'build:web'], {
      cwd: root,
      shell,
      encoding: 'utf8',
    });
    assert.equal(build.status, 0, `web build failed\n${build.stdout}\n${build.stderr}`);
    assert.ok(existsSync(join(desktop, 'dist/index.html')), 'web build produced index.html');
    assert.ok(existsSync(builtPath), 'THIRD-PARTY-NOTICES.txt missing from apps/desktop/dist');
    assert.ok(
      readFileSync(builtPath).equals(readFileSync(sourcePath)),
      'built notice differs from source',
    );
  });

  it('is the folder the shells package: Tauri frontendDist and Capacitor webDir', () => {
    const tauri = JSON.parse(readFileSync(join(desktop, 'src-tauri/tauri.conf.json'), 'utf8'));
    assert.equal(tauri.build.frontendDist, '../dist');
    const capacitor = readFileSync(join(desktop, 'capacitor.config.ts'), 'utf8');
    assert.match(capacitor, /webDir:\s*'dist'/);
  });
});
