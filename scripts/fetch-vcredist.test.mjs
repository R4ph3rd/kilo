import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import {
  DEFAULT_URL,
  fetchVcredist,
  inspectSignature,
  sha256,
  verifyFile,
} from './fetch-vcredist.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'kilo-vcredist-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const out = () => join(mkdtempSync(join(scratch, 'case-')), 'vc.exe');
const get = async () => Buffer.from('runtime');
const hash = sha256(Buffer.from('runtime'));

const microsoft = {
  status: 'Valid',
  subject: 'CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US',
  thumbprint: 'ABCD',
  timestamp: 'CN=Microsoft Time-Stamp Service, O=Microsoft Corporation, C=US',
  chainBuilt: true,
  root: 'CN=Microsoft Root Certificate Authority 2011, O=Microsoft Corporation, C=US',
};

/** A PowerShell that answers `stdout`. */
const powershell = (stdout, extra) => () => ({ status: 0, stdout, stderr: '', ...extra });
const windows = (run, lines = []) => ({
  platform: 'win32',
  inspect: (file) => inspectSignature(file, { run }),
  log: (line) => lines.push(line),
});
const answering = (signature, lines) => windows(powershell(JSON.stringify(signature)), lines);

test('valid Microsoft signature without a pin passes, with a warning and the hash', async () => {
  const lines = [];
  const file = out();
  await fetchVcredist({ out: file, pin: {}, get, ...answering(microsoft, lines) });
  assert.equal(existsSync(file), true);
  const text = lines.join('\n');
  assert.ok(text.includes(`Downloading ${DEFAULT_URL}`));
  assert.ok(text.includes(`WARNING: no SHA-256 pin`) && text.includes(`"sha256": "${hash}"`));
  for (const key of ['status', 'subject', 'thumbprint', 'timestamp'])
    assert.ok(text.includes(`signature ${key}: ${microsoft[key]}`), key);
});

test('a versioned url and a matching pin pass without a warning', async () => {
  const lines = [];
  const asked = [];
  const pin = { url: 'https://example.invalid/14.44/vc.exe', version: '14.44', sha256: hash };
  await fetchVcredist({
    out: out(),
    pin,
    get: async (url) => (asked.push(url), get()),
    ...answering(microsoft, lines),
  });
  assert.deepEqual(asked, [pin.url]);
  assert.ok(lines.join('\n').includes('(version 14.44)'));
  assert.ok(!lines.some((line) => line.startsWith('WARNING')));
});

const refused = {
  'not signed': [{ ...microsoft, status: 'NotSigned', subject: '' }, /status is NotSigned/],
  'hash mismatch': [{ ...microsoft, status: 'HashMismatch' }, /status is HashMismatch/],
  'another signer': [
    { ...microsoft, subject: 'CN=Evil, O=Evil Ltd, C=US' },
    /signer is not Microsoft/,
  ],
  'a lookalike organisation': [
    { ...microsoft, subject: 'CN=x, O=Microsoft Corporation Ltd, C=US' },
    /signer is not Microsoft/,
  ],
  'a name quoting the organisation': [
    { ...microsoft, subject: 'CN="x, O=Microsoft Corporation", O=Evil, C=US' },
    /signer is not Microsoft/,
  ],
  'another root': [{ ...microsoft, root: 'CN=Evil Root CA, O=Evil' }, /Microsoft root/],
  'an unbuilt chain': [{ ...microsoft, chainBuilt: false }, /Microsoft root/],
};

for (const [name, [signature, message]] of Object.entries(refused)) {
  test(`refused, and nothing kept: ${name}`, async () => {
    for (const sum of ['', hash]) {
      const file = out();
      await assert.rejects(
        fetchVcredist({ out: file, pin: { sha256: sum }, get, ...answering(signature) }),
        message,
      );
      assert.equal(existsSync(file), false);
    }
  });
}

test('empty, broken or failing PowerShell output is refused', async () => {
  for (const run of [
    powershell(''),
    powershell(';'),
    powershell('{}'),
    powershell(JSON.stringify(microsoft), { status: 1, stderr: 'module could not be loaded' }),
    powershell('', { error: new Error('spawn powershell ENOENT') }),
  ]) {
    const file = out();
    await assert.rejects(
      fetchVcredist({ out: file, pin: {}, get, ...windows(run) }),
      /Authenticode|signature refused/,
    );
    assert.equal(existsSync(file), false);
  }
});

test('a pin mismatch or a malformed pin fails, even with a Microsoft signature', async () => {
  for (const [sum, message] of [
    ['0'.repeat(64), /sha256 mismatch/],
    ['abc', /64 hexadecimal/],
  ]) {
    const file = out();
    await assert.rejects(
      fetchVcredist({ out: file, pin: { sha256: sum }, get, ...answering(microsoft) }),
      message,
    );
    assert.equal(existsSync(file), false);
  }
});

test('a pin mismatch explains how to re-pin, after printing the signature', async () => {
  const lines = [];
  const pin = { sha256: '0'.repeat(64) };
  await assert.rejects(
    fetchVcredist({ out: out(), pin, get, ...answering(microsoft, lines) }),
    (e) =>
      /new version/.test(e.message) &&
      /signature lines printed above/.test(e.message) &&
      e.message.includes(`Set "sha256": "${hash}" in scripts/vcredist.json`),
  );
  assert.ok(lines.includes(`signature thumbprint: ${microsoft.thumbprint}`));
  const file = out();
  writeFileSync(file, 'runtime');
  assert.throws(
    () => verifyFile(file, pin, { platform: 'linux' }),
    /on Windows, check it with Get-AuthenticodeSignature/,
  );
});

test('outside Windows the pin decides, and PowerShell is not called', () => {
  const file = out();
  writeFileSync(file, 'runtime');
  const inspect = () => assert.fail('no PowerShell outside Windows');
  verifyFile(file, { sha256: hash.toUpperCase() }, { platform: 'linux', inspect });
  assert.throws(() => verifyFile(file, {}, { platform: 'linux', inspect }), /missing SHA-256 pin/);
});

test('the path reaches PowerShell in the environment, never in the command', () => {
  const file = join(scratch, "it's $(calc).exe");
  let call;
  inspectSignature(file, {
    env: { PSModulePath: 'C:\\pwsh7', psmodulepath: 'x', PATH: 'p' },
    run: (command, args, options) => {
      call = { command, args, options };
      return powershell(JSON.stringify(microsoft))();
    },
  });
  assert.equal(call.command, 'powershell');
  assert.deepEqual(call.args.slice(0, 3), ['-NoProfile', '-NonInteractive', '-Command']);
  assert.equal(call.args.length, 4);
  assert.ok(!call.args[3].includes(file) && !call.args[3].includes('"'));
  assert.deepEqual(call.options.env, { PATH: 'p', KILO_FILE: file });
});
