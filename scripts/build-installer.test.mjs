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

test('makensis: override, Tauri copy, PATH', () => {
  assert.equal(findMakensis({ MAKENSIS: '/x/makensis' }), '/x/makensis');
  assert.equal(
    findMakensis({ LOCALAPPDATA: '/l' }, () => true),
    join('/l', 'tauri', 'NSIS', 'makensis.exe'),
  );
  assert.equal(
    findMakensis({}, () => false),
    'makensis',
  );
});

const hasMakensis = !spawnSync('makensis', ['-VERSION']).error;

test(
  'the installer script compiles without warnings',
  { skip: hasMakensis ? false : 'makensis not installed' },
  () => {
    const dir = tmp();
    const stub = join(dir, 'stub.exe');
    writeFileSync(stub, 'stub');
    const r = spawnSync(
      'makensis',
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
