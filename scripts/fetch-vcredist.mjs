#!/usr/bin/env node
// Downloads the Microsoft Visual C++ 2015-2022 x64 redistributable bundled in the Windows
// installer (K-PLT-162) and checks it against the SHA-256 pinned in scripts/vcredist.json.
// Usage: node scripts/fetch-vcredist.mjs [--out <file>]
// Without a pin it downloads nothing usable: it prints what it observed (hash, final URL, and
// on Windows the Authenticode signature) so that a person can pin it, then exits 1.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { download } from './fetch-postgres.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const PIN_FILE = join(here, 'vcredist.json');
export const DEFAULT_OUT = join(here, '..', 'dist', 'installer', 'vc_redist.x64.exe');

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const isPinned = (pin) => /^[0-9a-f]{64}$/.test(pin.sha256 ?? '');

export function parseArgs(argv) {
  if (argv.length === 0) return { out: DEFAULT_OUT };
  if (argv.length === 2 && argv[0] === '--out' && argv[1]) return { out: argv[1] };
  throw new Error('usage: fetch-vcredist.mjs [--out <file>]');
}

/** Throws unless `file` is the pinned redistributable. */
export function verifyFile(file, pin) {
  if (!isPinned(pin))
    throw new Error('missing SHA-256 pin for vc_redist: fill scripts/vcredist.json first');
  const actual = sha256(readFileSync(file));
  if (actual !== pin.sha256)
    throw new Error(
      `sha256 mismatch for vc_redist: ${actual} != ${pin.sha256} (Microsoft may have published a new version: check and update scripts/vcredist.json)`,
    );
}

function signature(file) {
  if (process.platform !== 'win32') return '(signature check needs Windows)';
  const script =
    '$s = Get-AuthenticodeSignature -LiteralPath $env:KILO_FILE; "$($s.Status); $($s.SignerCertificate.Subject)"';
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    env: { ...process.env, KILO_FILE: file },
  });
  return (r.stdout || r.stderr || 'unknown').trim();
}

export async function fetchVcredist({
  out = DEFAULT_OUT,
  pin = JSON.parse(readFileSync(PIN_FILE, 'utf8')),
  get = download,
  log = (line) => process.stdout.write(`${line}\n`),
} = {}) {
  const file = resolve(out);
  if (!pin.url?.startsWith('https://')) throw new Error('vc_redist url must be https');
  if (isPinned(pin) && existsSync(file) && sha256(readFileSync(file)) === pin.sha256) {
    log(`vc_redist already in ${file}`);
    return { skipped: true };
  }
  log(`Downloading ${pin.url}`);
  const data = await get(pin.url);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  try {
    if (!isPinned(pin)) {
      log(`observed sha256 ${sha256(data)} (${data.length} bytes)`);
      log(`signature: ${signature(file)}`);
    }
    verifyFile(file, pin);
  } catch (e) {
    rmSync(file, { force: true });
    throw e;
  }
  log(`sha256 ok ${pin.sha256}`);
  return { skipped: false };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  Promise.resolve()
    .then(() => fetchVcredist(parseArgs(process.argv.slice(2))))
    .catch((e) => {
      process.stderr.write(`${e.message}\n`);
      process.exit(1);
    });
}
