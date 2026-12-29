#!/usr/bin/env node
// Downloads the Microsoft Visual C++ 2015-2022 x64 redistributable bundled in the Windows
// installer (K-PLT-162) and checks it.
// Usage: node scripts/fetch-vcredist.mjs [--out <file>]
// On Windows the file must carry a valid Authenticode signature by Microsoft, chained to a
// Microsoft root (K-PLT-162, checklist I-12). A `sha256` in scripts/vcredist.json is enforced
// too; without one the run goes on, with a warning and the observed hash for the next pin.
// Outside Windows the signature cannot be read, so the pin is required.
// The default URL follows Microsoft's latest build, so a new release fails the pin: see
// pinFailure for what to do then.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { download } from './fetch-postgres.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const PIN_FILE = join(here, 'vcredist.json');
export const DEFAULT_OUT = join(here, '..', 'dist', 'installer', 'vc_redist.x64.exe');

export const DEFAULT_URL = 'https://aka.ms/vs/17/release/vc_redist.x64.exe';

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

export function parseArgs(argv) {
  if (argv.length === 0) return { out: DEFAULT_OUT };
  if (argv.length === 2 && argv[0] === '--out' && argv[1]) return { out: argv[1] };
  throw new Error('usage: fetch-vcredist.mjs [--out <file>]');
}

/** The pinned hash, or '' without a pin. A malformed pin is an error, never "no pin". */
export function pinnedHash(pin) {
  const value = String(pin.sha256 ?? '')
    .trim()
    .toLowerCase();
  if (value !== '' && !/^[0-9a-f]{64}$/.test(value))
    throw new Error('sha256 in scripts/vcredist.json must be 64 hexadecimal characters, or empty');
  return value;
}

// No double quote in this script: it goes through the Windows command line.
const INSPECT = `
$ErrorActionPreference = 'Stop'
$s = Get-AuthenticodeSignature -LiteralPath $env:KILO_FILE
$cert = $s.SignerCertificate
$built = $false
$root = $null
if ($cert) {
  $chain = New-Object System.Security.Cryptography.X509Certificates.X509Chain
  $chain.ChainPolicy.RevocationMode = 'NoCheck'
  $chain.ChainPolicy.VerificationFlags = 'IgnoreNotTimeValid'
  $built = $chain.Build($cert)
  $n = $chain.ChainElements.Count
  if ($n -gt 0) { $root = $chain.ChainElements[$n - 1].Certificate }
}
[pscustomobject]@{
  status = [string]$s.Status
  subject = [string]$cert.Subject
  thumbprint = [string]$cert.Thumbprint
  timestamp = [string]$s.TimeStamperCertificate.Subject
  chainBuilt = [bool]$built
  root = [string]$root.Subject
} | ConvertTo-Json -Compress
`;

/**
 * Reads the Authenticode signature of `file`. The path travels in an environment variable:
 * `powershell -Command` would parse a trailing argument as part of the script.
 */
export function inspectSignature(file, { run = spawnSync, env = process.env } = {}) {
  // Inherited from a PowerShell 7 parent (the default shell of Windows CI), PSModulePath keeps
  // Windows PowerShell from loading Get-AuthenticodeSignature.
  const clean = Object.fromEntries(
    Object.entries(env).filter(([key]) => key.toLowerCase() !== 'psmodulepath'),
  );
  const r = run('powershell', ['-NoProfile', '-NonInteractive', '-Command', INSPECT], {
    encoding: 'utf8',
    env: { ...clean, KILO_FILE: resolve(file) },
  });
  const fail = (why) => new Error(`cannot read the Authenticode signature of vc_redist: ${why}`);
  if (r.error) throw fail(r.error.message);
  const detail = (r.stderr || '').trim() || 'no output';
  if (r.status !== 0 || !(r.stdout || '').trim()) throw fail(detail);
  try {
    return JSON.parse(r.stdout);
  } catch {
    throw fail(`unexpected output: ${r.stdout.trim()}`);
  }
}

// Quoted values are blanked, so that a name cannot smuggle in another attribute.
const unquoted = (dn) => String(dn ?? '').replace(/"(?:[^"]|"")*"/g, '""');

/** Throws unless the signature is valid, by Microsoft, and chained to a Microsoft root. */
export function checkSignature(signature) {
  const { status, subject, chainBuilt, root } = signature ?? {};
  const fail = (why) => new Error(`vc_redist signature refused: ${why}`);
  if (status !== 'Valid') throw fail(`status is ${status || 'empty'}, not Valid`);
  if (!/(^|, )O=Microsoft Corporation(,|$)/.test(unquoted(subject)))
    throw fail(`signer is not Microsoft Corporation: ${subject || 'empty'}`);
  if (
    chainBuilt !== true ||
    !/^CN=Microsoft (\w+ )*?(Root Certificate Authority|Root Authority)( 20\d\d)?(,|$)/.test(
      unquoted(root),
    )
  )
    throw fail(`the chain does not end in a Microsoft root: ${root || 'empty'}`);
}

/** A pin failure is expected after each Microsoft release: say so, and how to re-pin. */
function pinFailure(actual, pinned, platform) {
  const check =
    platform === 'win32'
      ? 'Check the signature lines printed above (status Valid, signer O=Microsoft Corporation, Microsoft root)'
      : 'The signature cannot be read here: on Windows, check it with Get-AuthenticodeSignature (status Valid, signer O=Microsoft Corporation, Microsoft root)';
  return new Error(
    [
      `sha256 mismatch for vc_redist: ${actual} != ${pinned}`,
      'Microsoft has most likely published a new version: the download URL follows its latest build.',
      `To re-pin: 1. ${check}.`,
      `2. Set "sha256": "${actual}" in scripts/vcredist.json and update the date and facts in its note.`,
      'If the signature is not as described, do not re-pin.',
    ].join('\n'),
  );
}

const print = (line) => process.stdout.write(`${line}\n`);

/** Throws unless `file` passes the checks of this platform (see the header). */
export function verifyFile(
  file,
  pin,
  { platform = process.platform, inspect = inspectSignature, log = print } = {},
) {
  const pinned = pinnedHash(pin);
  if (!pinned && platform !== 'win32')
    throw new Error('missing SHA-256 pin for vc_redist: fill scripts/vcredist.json first');
  const actual = sha256(readFileSync(file));
  const mismatch = pinned && actual !== pinned;
  if (platform !== 'win32') {
    if (mismatch) throw pinFailure(actual, pinned, platform);
    return;
  }
  // The signature first: re-pinning after a mismatch starts from what it prints.
  const signature = inspect(file);
  for (const key of ['status', 'subject', 'thumbprint', 'timestamp', 'root'])
    log(`signature ${key}: ${signature?.[key] || '(none)'}`);
  checkSignature(signature);
  if (mismatch) throw pinFailure(actual, pinned, platform);
  if (!pinned)
    log(
      `WARNING: no SHA-256 pin for vc_redist, accepted on its Microsoft signature only. To pin it, set "sha256": "${actual}" in scripts/vcredist.json`,
    );
}

export async function fetchVcredist({
  out = DEFAULT_OUT,
  pin = JSON.parse(readFileSync(PIN_FILE, 'utf8')),
  get = download,
  platform = process.platform,
  inspect = inspectSignature,
  log = print,
} = {}) {
  const file = resolve(out);
  const url = pin.url || DEFAULT_URL;
  if (!url.startsWith('https://')) throw new Error('vc_redist url must be https');
  const pinned = pinnedHash(pin);
  const checks = { platform, inspect, log };
  if (pinned && existsSync(file) && sha256(readFileSync(file)) === pinned) {
    verifyFile(file, pin, checks);
    log(`vc_redist already in ${file}`);
    return { skipped: true };
  }
  log(`Downloading ${url}${pin.version ? ` (version ${pin.version})` : ''}`);
  const data = await get(url);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  try {
    log(`observed sha256 ${sha256(data)} (${data.length} bytes)`);
    verifyFile(file, pin, checks);
  } catch (e) {
    rmSync(file, { force: true });
    throw e;
  }
  log('vc_redist ok');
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
