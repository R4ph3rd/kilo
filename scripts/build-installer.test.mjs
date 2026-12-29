import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import {
  checkVersions,
  findMakensis,
  findSetup,
  installerName,
  makensisArgs,
} from './build-installer.mjs';
import { fetchVcredist, sha256, verifyFile } from './fetch-vcredist.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'kilo-installer-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const tmp = () => mkdtempSync(join(scratch, 'case-'));
const url = 'https://example.invalid/vc_redist.x64.exe';
const get = async () => Buffer.from('runtime');
const log = () => {};
const platform = 'linux';

test('a pinned runtime is written once', async () => {
  const out = join(tmp(), 'vc.exe');
  const pin = { url, sha256: sha256(Buffer.from('runtime')) };
  assert.deepEqual(await fetchVcredist({ out, pin, get, platform, log }), { skipped: false });
  assert.deepEqual(await fetchVcredist({ out, pin, get, platform, log }), { skipped: true });
});

test('without a pin, or with another hash, nothing is kept', async () => {
  for (const [sum, message] of [
    ['', /missing SHA-256 pin/],
    ['0'.repeat(64), /sha256 mismatch/],
  ]) {
    const out = join(tmp(), 'vc.exe');
    await assert.rejects(
      fetchVcredist({ out, pin: { url, sha256: sum }, get, platform, log }),
      (e) => message.test(e.message),
    );
    assert.equal(existsSync(out), false);
  }
});

test('the build refuses a file without a pin', () => {
  const file = join(tmp(), 'vc.exe');
  writeFileSync(file, 'runtime');
  assert.throws(() => verifyFile(file, { sha256: '' }, { platform }), /missing SHA-256 pin/);
});

test('exactly one installer of the version', () => {
  const dir = tmp();
  writeFileSync(join(dir, 'Kilo Serveur_1.2.2_x64-setup.exe'), '');
  assert.throws(() => findSetup(dir, '1.2.3'), /found 0/);
  writeFileSync(join(dir, 'Kilo Serveur_1.2.3_x64-setup.exe'), '');
  assert.equal(findSetup(dir, '1.2.3'), join(dir, 'Kilo Serveur_1.2.3_x64-setup.exe'));
});

test('versions must agree', () => {
  checkVersions('1.2.3', { a: '1.2.3' });
  assert.throws(() => checkVersions('1.2.3', { a: '1.2.2' }), /a has version 1\.2\.2/);
  assert.equal(installerName('1.2.3'), 'Kilo-Installer-1.2.3-windows.exe');
});

const windowsEnv = {
  KILO_MAKENSIS: 'C:\\own\\makensis.exe',
  Path: 'C:\\tools;C:\\more',
  LOCALAPPDATA: 'C:\\l',
};
const windowsOrder = [
  'C:\\own\\makensis.exe',
  'C:\\tools\\makensis.exe',
  'C:\\more\\makensis.exe',
  'C:\\l\\tauri\\NSIS-3.13\\makensis.exe',
  'C:\\l\\tauri\\NSIS-3.13\\Bin\\makensis.exe',
  'C:\\l\\tauri\\NSIS-3.9\\makensis.exe',
  'C:\\l\\tauri\\NSIS-3.9\\Bin\\makensis.exe',
  'C:\\l\\tauri\\NSIS\\makensis.exe',
  'C:\\l\\tauri\\NSIS\\Bin\\makensis.exe',
];
const readdir = () => ['NSIS-3.9', 'WixTools', 'NSIS-3.13', 'NSIS'];

test('makensis: KILO_MAKENSIS, then the PATH, then the Tauri cache', () => {
  windowsOrder.forEach((expected, i) => {
    // Everything from this rank on is installed: the first of them must win.
    const installed = new Set(windowsOrder.slice(i));
    const exists = (path) => installed.has(path);
    assert.equal(findMakensis({ env: windowsEnv, platform: 'win32', exists, readdir }), expected);
  });
});

test('makensis: not found lists every place tried, in order', () => {
  assert.throws(
    () => findMakensis({ env: windowsEnv, platform: 'win32', exists: () => false, readdir }),
    (e) => e.message.endsWith(windowsOrder.map((path) => `  ${path}`).join('\n')),
  );
});

test('makensis: without a Tauri cache folder, the NSIS paths are still tried', () => {
  const missing = () => {
    throw new Error('ENOENT');
  };
  assert.throws(
    () =>
      findMakensis({
        env: { LOCALAPPDATA: 'C:\\l' },
        platform: 'win32',
        exists: () => false,
        readdir: missing,
      }),
    /KILO_MAKENSIS: \(not set\)[^]*tauri\\NSIS\\makensis\.exe\n.*NSIS\\Bin\\makensis\.exe$/,
  );
});

test('makensis: outside Windows, only the override and the PATH', () => {
  const env = { PATH: '/a:/b', LOCALAPPDATA: 'C:\\l' };
  const options = { env, platform: 'linux', readdir: () => assert.fail('no Tauri cache here') };
  assert.equal(findMakensis({ ...options, exists: (p) => p === '/b/makensis' }), '/b/makensis');
  assert.throws(
    () => findMakensis({ ...options, exists: () => false }),
    /Places tried:\n {2}\/a\/makensis\n {2}\/b\/makensis$/,
  );
});

let makensis;
try {
  makensis = findMakensis();
} catch {
  makensis = undefined;
}

test(
  'the installer script compiles without warnings',
  { skip: makensis ? false : 'makensis not installed' },
  () => {
    const dir = tmp();
    const stub = join(dir, 'stub.exe');
    writeFileSync(stub, 'stub');
    const r = spawnSync(
      makensis,
      makensisArgs({
        VERSION: '1.2.3',
        DESKTOP_SETUP: stub,
        SERVER_SETUP: stub,
        VCREDIST: stub,
        OUTFILE: join(dir, 'out.exe'),
      }),
      { encoding: 'utf8' },
    );
    assert.equal(r.status, 0, r.stdout + r.stderr);
  },
);
