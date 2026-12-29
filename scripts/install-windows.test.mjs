import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'install', 'windows.ps1');
const raw = readFileSync(script);
const text = raw.toString('utf8');
const prompt = readFileSync(join(root, 'install', 'PROMPT.md'), 'utf8');
const hosts = (s) => [...s.matchAll(/\bhttps?:\/\/([^/\s'"`)]+)/g)].map((m) => m[1]);

test('windows.ps1 names no host but GitHub and the local server', () => {
  const allowed = [
    'api.github.com',
    'github.com',
    'objects.githubusercontent.com',
    'release-assets.githubusercontent.com',
    '127.0.0.1:$(Get-KiloServerPort',
  ];
  assert.ok(hosts(text).length >= 3);
  for (const host of hosts(text)) assert.ok(allowed.includes(host), `unexpected host ${host}`);
  assert.doesNotMatch(text, /\b(ftp|file):\/\//);
});

test('windows.ps1 keeps a BOM and uses nothing forbidden', () => {
  // Windows PowerShell 5.1 reads a file without BOM as ANSI and breaks the French accents.
  assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const code = text
    .split('\n')
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n');
  assert.doesNotMatch(code, /Set-ExecutionPolicy|Set-MpPreference|Add-MpPreference|Unblock-File/i);
  assert.doesNotMatch(code, /Invoke-Expression|\biex\b|-Verb\s+RunAs|DownloadString/i);
  // Start-Process -Wait would also wait for Kilo Serveur, started by the installer.
  assert.doesNotMatch(code, /Start-Process[^\n]*-Wait/i);
});

test('PROMPT.md: two prompts, official script URL, safety rules', () => {
  const blocks = [...prompt.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 2);
  assert.match(
    blocks[0],
    /raw\.githubusercontent\.com\/R4ph3rd\/kilo\/main\/install\/windows\.ps1/,
  );
  assert.match(blocks[0], /Get-Content \$f/);
  assert.match(blocks[0], /3 lignes/);
  for (const block of blocks) assert.match(block, /Ne (désactive|me demande) jamais/);
});

// ---------------------------------------------------------------- behaviour, when pwsh exists
// ubuntu-latest has pwsh. Elsewhere set KILO_PWSH, or these tests are skipped.
const pwsh = process.env.KILO_PWSH ?? 'pwsh';
const skip =
  spawnSync(pwsh, ['-NoProfile', '-Command', 'exit 0']).status === 0 ? false : 'pwsh not installed';

function ps(body, env = {}) {
  const r = spawnSync(
    pwsh,
    ['-NoProfile', '-NonInteractive', '-Command', `. '${script}'\n${body}`],
    {
      encoding: 'utf8',
      env: { ...process.env, ...env },
    },
  );
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return r.stdout.trim();
}

test('role parsing', { skip }, () => {
  const out = ps(
    `('main','extra','O',' oui ','N','Non','','x','main;rm' | ForEach-Object { "$(ConvertTo-KiloRole $_)" }) -join ','`,
  );
  assert.equal(out, 'main,extra,main,main,extra,extra,,,');
});

// The line format release.yml writes with `sha256sum -- *`.
const sumLine = (name, data) => `${createHash('sha256').update(data).digest('hex')}  ${name}`;
const NAME = 'Kilo-Installer-1.2.3-windows.exe';

test('SHA256SUMS parsing: exact name only', { skip }, () => {
  const sums = [sumLine(`x${NAME}`, 'other'), sumLine(NAME, 'good'), ''].join('\r\n');
  const run = (name, content) =>
    ps(`"$(Get-KiloExpectedHash $env:SUMS '${name}')"`, { SUMS: content });
  assert.equal(run(NAME, sums), createHash('sha256').update('good').digest('hex'));
  assert.equal(run('absent.exe', sums), '');
  assert.equal(run(NAME, `${sums}\n${sumLine(NAME, 'conflict')}`), '');
  assert.equal(
    run(NAME, sumLine(NAME, 'good').toUpperCase().replace(NAME.toUpperCase(), NAME)),
    createHash('sha256').update('good').digest('hex'),
  );
});

const BASE = 'https://github.com/R4ph3rd/kilo/releases/download/v1.2.3/';
const asset = (name, url = BASE + name) => ({ name, browser_download_url: url });
const release = (assets) => JSON.stringify({ tag_name: 'v1.2.3', assets });

test('asset selection', { skip }, () => {
  const pick = (assets) =>
    ps(`"$((Select-KiloAssets ($env:REL | ConvertFrom-Json)).Installer.name)"`, {
      REL: release(assets),
    });
  assert.equal(pick([asset('kilo-1.2.3-windows.msi'), asset(NAME), asset('SHA256SUMS')]), NAME);
  assert.equal(pick([asset(NAME)]), '');
  assert.equal(pick([asset('SHA256SUMS')]), '');
  assert.equal(pick([asset(NAME, `https://example.org/${NAME}`), asset('SHA256SUMS')]), '');
});

// The whole flow with the network, the installer and the Windows parts replaced.
function flow({ tamper = false, installerCode = 0, role = 'extra' }) {
  return ps(
    `
function Get-Process { }
function Get-KiloRelease { $env:REL | ConvertFrom-Json }
function Save-KiloFile($Adresse, $Destination) {
  $value = if ($Adresse.EndsWith('SHA256SUMS')) { $env:SUMS } else { $env:DATA }
  [IO.File]::WriteAllText($Destination, $value)
  $script:dossier = Split-Path $Destination
}
function Start-KiloInstaller($Fichier, $RoleChoisi) { Write-Host "INSTALL $RoleChoisi"; ${installerCode} }
function Wait-KiloReady { $true }
function Get-KiloTillPath { $env:TILL }
function Start-Process { Write-Host 'OPEN' }
$code = Invoke-KiloInstall '${role}'
Write-Host "CODE $code"
if ($script:dossier) { Write-Host "TEMP $(Test-Path $script:dossier)" }
`,
    {
      REL: release([asset(NAME), asset('SHA256SUMS')]),
      SUMS: `${sumLine(NAME, 'good')}\n`,
      DATA: tamper ? 'bad' : 'good',
      TILL: script,
    },
  );
}

test(
  'a matching hash installs with the role, opens Kilo, removes the temp folder',
  { skip },
  () => {
    const out = flow({});
    assert.match(out, /INSTALL extra/);
    assert.match(out, /OPEN/);
    assert.match(out, /CODE 0/);
    assert.match(out, /TEMP False/);
  },
);

test('a different hash never runs the installer', { skip }, () => {
  const out = flow({ tamper: true });
  assert.doesNotMatch(out, /INSTALL|OPEN/);
  assert.match(out, /ARRÊT/);
  assert.match(out, /CODE 1/);
  assert.match(out, /TEMP False/);
});

test('a failed installer and an unknown role are reported', { skip }, () => {
  assert.match(flow({ installerCode: 2 }), /CODE 1/);
  const out = flow({ role: 'both' });
  assert.match(out, /CODE 2/);
  assert.doesNotMatch(out, /INSTALL/);
});
