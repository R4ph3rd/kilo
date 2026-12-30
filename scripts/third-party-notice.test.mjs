// K-PLT-173: the licence notice of zxing-cpp (Apache-2.0 and the BSD-3-Clause and DFA notices of its
// core/src files), of the zxing-wasm wrapper (Apache-2.0) and of zxing-wasm (MIT) ships with the apps.
// The static file lives in apps/desktop/public, so Vite copies it to apps/desktop/dist, which Tauri
// (frontendDist) and Capacitor (webDir) package. The test builds the web app into its own temporary
// folder (never apps/desktop/dist, which may hold a built Storybook), then checks the built file byte
// for byte and the texts it contains.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { describe, it } from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const desktop = join(root, 'apps/desktop');
const sourcePath = join(desktop, 'public/THIRD-PARTY-NOTICES.txt');
const shell = process.platform === 'win32';

// SHA-256 of the Apache-2.0 text: LICENSE of zxing-cpp at commit 16f1d281f280700abb73ea14b16f6af197a98a09
// (https://raw.githubusercontent.com/zxing-cpp/zxing-cpp/<commit>/LICENSE, 202 lines).
const APACHE_SHA256 = 'c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08';
// Clause 3 of the BSD-3-Clause text (standard text, notice section 3).
const BSD_CLAUSE = 'Neither the name of the copyright holder nor the names of its contributors';
const APACHE_START =
  '--- Texte de la licence Apache License, Version 2.0 (zxing-cpp/LICENSE) ---\n\n';
const APACHE_END = '--- Fin de la licence Apache License, Version 2.0 ---';
const MIT_START = '--- Texte de la licence MIT (zxing-wasm/LICENSE) ---\n\n';
const MIT_END = '--- Fin de la licence MIT ---';

// Copyright lines of the files of zxing-cpp core/src compiled by the reader build (ZXING_READERS on,
// ZXING_WRITERS off; 208 files, read from core/CMakeLists.txt at the pinned commit).
const READER_COPYRIGHTS = [
  'Copyright (C) 2022 gitlost',
  'Copyright (c) 2008-2009 Bjoern Hoehrmann <bjoern@hoehrmann.de>',
  'Copyright 2006 Jeremias Maerki',
  'Copyright 2006 Jeremias Maerki in part, and ZXing Authors in part',
  'Copyright 2016 Huy Cuong Nguyen',
  'Copyright 2016 Nu-book Inc.',
  'Copyright 2016 ZXing authors',
  'Copyright 2017 Axel Waggershauser',
  'Copyright 2017 Huy Cuong Nguyen',
  'Copyright 2017-2026 Axel Waggershauser',
  'Copyright 2018 Axel Waggershauser',
  'Copyright 2019 Axel Waggershauser',
  'Copyright 2020 Axel Waggersauser',
  'Copyright 2020 Axel Waggershauser',
  'Copyright 2020-2026 Axel Waggershauser',
  'Copyright 2021 Axel Waggershauser',
  'Copyright 2021 gitlost',
  'Copyright 2022 Axel Waggershauser',
  'Copyright 2022 gitlost',
  'Copyright 2023 Antoine Mérino',
  'Copyright 2023 Axel Waggershauser',
  'Copyright 2023 gitlost',
  'Copyright 2023 siiky',
  'Copyright 2024 Axel Waggershauser',
  'Copyright 2025 Axel Waggershauser',
  'Copyright 2025 gitlost',
  'Copyright 2025 wooyechan',
  'Copyright 2026 Axel Waggershauser',
];
// Copyright lines of src/cpp/ZXingWasm.cpp in zxing-wasm 3.1.9 (tag v3.1.9), compiled into the reader.
const WRAPPER_COPYRIGHTS = [
  'Copyright 2016 Nu-book Inc.',
  'Copyright 2023 Axel Waggershauser',
  'Copyright 2023 Ze-Zheng Wu',
];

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
    assert.match(apache, /Apache License\n\s*Version 2\.0, January 2004/);
  });

  it('reproduces the MIT text of zxing-wasm unchanged', () => {
    const pkgDir = join(desktop, 'node_modules/zxing-wasm');
    const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
    assert.equal(version, '3.1.9', 'zxing-wasm version changed: update the notice');
    const mit = readFileSync(join(pkgDir, 'LICENSE'), 'utf8');
    assert.equal(sliceBetween(notice, MIT_START, MIT_END), mit);
  });

  it('names the zxing-cpp commit that zxing-wasm 3.1.9 was built from', () => {
    // Read from the built package (dist/es/share.js exports ZXING_CPP_COMMIT).
    const share = readFileSync(join(desktop, 'node_modules/zxing-wasm/dist/es/share.js'), 'utf8');
    const commit = share.match(/"3\.1\.9",\s*\w+\s*=\s*"([0-9a-f]{40})"/)?.[1];
    assert.equal(commit, '16f1d281f280700abb73ea14b16f6af197a98a09', 'zxing-wasm commit changed');
    assert.match(notice, /zxing-cpp, commit 16f1d281f280700abb73ea14b16f6af197a98a09/);
    assert.match(notice, /zxing-wasm 3\.1\.9/);
  });

  it('lists every copyright line of the reader files of zxing-cpp and of the wrapper', () => {
    for (const line of [...READER_COPYRIGHTS, ...WRAPPER_COPYRIGHTS]) {
      assert.ok(
        notice.split('\n').some((l) => l.trim() === line),
        `missing: ${line}`,
      );
    }
  });

  it('reproduces the BSD-3-Clause clauses of libzueci and the DFA notice of Hoehrmann', () => {
    assert.match(notice, /Copyright \(C\) 2022 gitlost/);
    assert.ok(notice.includes(BSD_CLAUSE), 'BSD-3-Clause clause 3 missing');
    assert.ok(
      notice.includes('Permission is hereby granted, free of charge'),
      'DFA permission text missing',
    );
    assert.ok(notice.includes('See https://bjoern.hoehrmann.de/utf-8/decoder/dfa/ for details.'));
  });
});

describe('third-party notice in the web build output', () => {
  it('is copied byte for byte into the build output, which Tauri and Capacitor package', () => {
    // A folder of its own, removed afterwards: the build neither writes nor empties apps/desktop/dist.
    const outDir = mkdtempSync(join(tmpdir(), 'kilo-notice-'));
    try {
      const build = spawnSync(
        'pnpm',
        ['--filter', '@kilo/desktop', 'exec', 'vite', 'build', '--outDir', outDir, '--emptyOutDir'],
        { cwd: root, shell, encoding: 'utf8' },
      );
      assert.equal(build.status, 0, `web build failed\n${build.stdout}\n${build.stderr}`);
      assert.ok(existsSync(join(outDir, 'index.html')), 'web build produced index.html');
      const built = join(outDir, 'THIRD-PARTY-NOTICES.txt');
      assert.ok(existsSync(built), 'THIRD-PARTY-NOTICES.txt missing from the build output');
      assert.ok(
        readFileSync(built).equals(readFileSync(sourcePath)),
        'built notice differs from source',
      );
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('is in the folder the shells package: Tauri frontendDist and Capacitor webDir', () => {
    const tauri = JSON.parse(readFileSync(join(desktop, 'src-tauri/tauri.conf.json'), 'utf8'));
    assert.equal(tauri.build.frontendDist, '../dist');
    const capacitor = readFileSync(join(desktop, 'capacitor.config.ts'), 'utf8');
    assert.match(capacitor, /webDir:\s*'dist'/);
  });
});
