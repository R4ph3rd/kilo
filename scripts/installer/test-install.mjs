#!/usr/bin/env node
// Windows end-to-end check of Kilo-Installer.exe (K-PLT-162), for a throwaway CI machine:
// it installs, sets the store up, reinstalls, uninstalls, and never deletes anything itself.
// Usage: node scripts/installer/test-install.mjs <Kilo-Installer-x-windows.exe>
// Refuses to run when a Kilo data folder already exists (never on a real store's computer).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const installer = resolve(process.argv[2] ?? '');
if (process.platform !== 'win32' || !process.argv[2] || !existsSync(installer)) {
  process.stderr.write('usage (Windows): test-install.mjs <installer.exe>\n');
  process.exit(2);
}
const { APPDATA, LOCALAPPDATA, USERPROFILE } = process.env;
const data = join(APPDATA, 'fr.kilo.serveur');
if (existsSync(data)) {
  process.stderr.write(`${data} exists: this test only runs on a clean machine\n`);
  process.exit(2);
}
const suite = join(LOCALAPPDATA, 'Kilo Installation');
const log = join(suite, 'install.log');
const till = join(LOCALAPPDATA, 'Kilo', 'kilo.exe');
const server = join(LOCALAPPDATA, 'Kilo Serveur', 'kilo-serveur.exe');
const rules = ['Kilo Serveur (TCP)', 'Kilo Serveur (mDNS)', 'Kilo Caisse (mDNS)'];
const answers = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'ci-answers.json'));

const step = (text) => process.stdout.write(`== ${text}\n`);
function check(ok, what) {
  if (!ok) throw new Error(`check failed: ${what}`);
  process.stdout.write(`ok ${what}\n`);
}
// No pipes: the installer starts Kilo Serveur, which would keep them open.
function run(file, args, options = {}) {
  const r = spawnSync(file, args, { stdio: 'ignore', timeout: 600_000, ...options });
  if (r.error) throw r.error;
  return r.status;
}
const ruleExists = (name) =>
  run('netsh', ['advfirewall', 'firewall', 'show', 'rule', `name=${name}`]) === 0;
// Only processes run from the installed Kilo Serveur: the runner has other node.exe (this one).
const serverProcesses = () =>
  spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "Get-Process node,postgres -ErrorAction SilentlyContinue | Where-Object { $_.Path -like (Join-Path $env:LOCALAPPDATA 'Kilo Serveur\\*') } | ForEach-Object { $_.Name }",
    ],
    { encoding: 'utf8' },
  ).stdout.trim();
const hasRunValue = (name) =>
  run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', name]) ===
  0;

function port() {
  try {
    return JSON.parse(readFileSync(join(data, 'launcher.json'), 'utf8')).port ?? 3000;
  } catch {
    return 3000;
  }
}
const api = (path, init) =>
  globalThis.fetch(`http://127.0.0.1:${port()}${path}`, {
    signal: globalThis.AbortSignal.timeout(30_000),
    ...init,
  });

async function waitFor(what, probe, seconds = 180) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) {
    try {
      if (await probe()) return check(true, what);
    } catch {
      // not yet
    }
  }
  throw new Error(`timeout after ${seconds} s: ${what}`);
}
const healthy = async () => (await api('/health')).ok;

async function status() {
  const res = await api('/setup/status');
  check(res.ok, `GET /setup/status ${res.status}`);
  return res.json();
}

// The secret is read from the file and never printed.
const setupAuto = (secret) =>
  api('/setup/auto', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
    body: answers,
  });

async function main() {
  step('silent install, main till');
  check(run(installer, ['/S', '/ROLE=main']) === 0, 'installer exit code 0');
  for (const file of [till, server, join(suite, 'uninstall.exe')])
    check(existsSync(file), `installed ${file}`);
  check(existsSync(join(USERPROFILE, 'Desktop', 'Kilo.lnk')), 'desktop shortcut Kilo');
  for (const name of rules) check(ruleExists(name), `firewall rule ${name}`);
  check(hasRunValue('Kilo'), 'till starts at login');

  step('first start');
  await waitFor('GET /health answers', healthy);
  check(existsSync(join(data, 'pgdata', 'PG_VERSION')), 'embedded database created');
  check(hasRunValue('Kilo Serveur'), 'Kilo Serveur starts at login');
  const secretFile = join(data, 'setup-secret');
  await waitFor('setup secret written', () => existsSync(secretFile), 60);
  const secret = readFileSync(secretFile, 'utf8').trim();
  const set = await setupAuto(secret);
  check(set.status === 200, `POST /setup/auto ${set.status}`);
  check(typeof (await set.json()).storeId === 'string', 'store created');
  check((await status()).configured === true, 'status: configured');
  check((await setupAuto(secret)).status === 403, 'a second setup is refused');
  check(!existsSync(secretFile), 'setup secret retired');

  step('reinstall while running (upgrade path)');
  check(run(installer, ['/S']) === 0, 'installer exit code 0');
  await waitFor('GET /health answers again', healthy);
  check((await status()).configured === true, 'the store is still there');
  check(!existsSync(secretFile), 'still set up');

  step('silent uninstall');
  // `_?=` keeps the uninstaller in place so that we really wait for it. NSIS wants it last and
  // unquoted, so Node must not quote the arguments.
  const uninstaller = join(suite, 'uninstall.exe');
  const code = run(uninstaller, ['/S', `_?=${suite}`], {
    windowsVerbatimArguments: true,
    argv0: `"${uninstaller}"`,
  });
  check(code === 0, 'uninstaller exit code 0');
  check(!existsSync(till), 'till removed');
  check(!existsSync(server), 'Kilo Serveur removed');
  for (const name of rules) check(!ruleExists(name), `firewall rule ${name} removed`);
  check(!hasRunValue('Kilo') && !hasRunValue('Kilo Serveur'), 'start at login removed');
  await waitFor('server and database stopped', () => serverProcesses() === '', 30);
  check(existsSync(join(data, 'pgdata', 'PG_VERSION')), 'the database folder is still there');
  check(existsSync(join(data, 'kilo-server.json')), 'the server configuration is still there');
}

main().then(
  () => process.stdout.write('install test ok\n'),
  (e) => {
    process.stderr.write(`${e.message}\n`);
    if (existsSync(log))
      process.stderr.write(`--- install.log ---\n${readFileSync(log, 'utf16le')}\n`);
    process.exit(1);
  },
);
