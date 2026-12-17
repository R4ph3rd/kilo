#!/usr/bin/env node
// Fills apps/server-launcher/src-tauri/resources/ before `tauri build` (K-PLT-103):
//   resources/server/  <- contents of an unpacked kilo-server-<v>/ folder
//   resources/node/    <- the node executable of an official Node release (nodejs.org),
//                         verified against that release's SHASUMS256.txt
// Usage: node scripts/prepare-launcher-resources.mjs --server <dir> --platform win-x64|darwin-arm64|darwin-x64
//          [--node-version 22.x.y] [--out <resources dir>]
//        node scripts/prepare-launcher-resources.mjs --print-node-version
// linux-x64 is accepted for local dry runs only (never shipped).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The single place where the bundled Node 22 LTS version is pinned.
export const NODE_VERSION = '22.24.0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = join(root, 'apps', 'server-launcher', 'src-tauri', 'resources');

const PLATFORMS = {
  'win-x64': { ext: 'zip', exe: 'node.exe', inner: (base) => `${base}/node.exe` },
  'darwin-arm64': { ext: 'tar.gz', exe: 'node', inner: (base) => `${base}/bin/node` },
  'darwin-x64': { ext: 'tar.gz', exe: 'node', inner: (base) => `${base}/bin/node` },
  'linux-x64': { ext: 'tar.xz', exe: 'node', inner: (base) => `${base}/bin/node` },
};

export function nodeAsset(version, platform) {
  const p = PLATFORMS[platform];
  if (!p)
    throw new Error(`unknown platform ${platform} (expected ${Object.keys(PLATFORMS).join(', ')})`);
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`invalid node version ${version}`);
  const base = `node-v${version}-${platform}`;
  const name = `${base}.${p.ext}`;
  const dist = `https://nodejs.org/dist/v${version}`;
  return {
    base,
    name,
    url: `${dist}/${name}`,
    shasumsUrl: `${dist}/SHASUMS256.txt`,
    innerPath: p.inner(base),
    exe: p.exe,
  };
}

/** Returns the sha256 (hex) listed for `name` in a SHASUMS256.txt body, or throws. */
export function parseShasums(text, name) {
  for (const line of text.split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})[ \t]+\*?(\S+)$/i.exec(line.trim());
    if (m && m[2] === name) return m[1].toLowerCase();
  }
  throw new Error(`${name} not found in SHASUMS256.txt`);
}

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--print-node-version') out.printNodeVersion = true;
    else if (['--server', '--node-version', '--platform', '--out'].includes(a)) {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value`);
      out[a.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = v;
    } else throw new Error(`unknown argument ${a}`);
  }
  return out;
}

async function download(url) {
  const res = await globalThis.fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function extract(archive, member, dest) {
  // On Windows use the system bsdtar (reads zip); Git's GNU tar may come first in PATH.
  const tar =
    process.platform === 'win32'
      ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
      : 'tar';
  const r = spawnSync(tar, ['-xf', archive, '-C', dest, member], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`tar failed extracting ${member} (exit ${r.status})`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.printNodeVersion) {
    process.stdout.write(`${NODE_VERSION}\n`);
    return;
  }
  if (!args.server || !args.platform) throw new Error('--server and --platform are required');
  const version = args.nodeVersion ?? NODE_VERSION;
  const asset = nodeAsset(version, args.platform);
  const server = resolve(args.server);
  for (const f of ['dist/main.js', 'package.json', 'node_modules']) {
    if (!existsSync(join(server, f)))
      throw new Error(`${server} is not a packaged server: ${f} missing`);
  }
  const out = resolve(args.out ?? DEFAULT_OUT);

  const scratch = mkdtempSync(join(tmpdir(), 'kilo-node-'));
  try {
    process.stdout.write(`Downloading ${asset.url}\n`);
    const [sums, archive] = await Promise.all([download(asset.shasumsUrl), download(asset.url)]);
    const expected = parseShasums(sums.toString('utf8'), asset.name);
    const actual = createHash('sha256').update(archive).digest('hex');
    if (actual !== expected)
      throw new Error(`sha256 mismatch for ${asset.name}: ${actual} != ${expected}`);
    process.stdout.write(`sha256 ok ${actual}\n`);
    const file = join(scratch, asset.name);
    writeFileSync(file, archive);
    extract(file, asset.innerPath, scratch);

    // Replace the generated parts, keep PLACEHOLDER.txt files.
    const nodeDir = join(out, 'node');
    const serverDir = join(out, 'server');
    for (const d of [nodeDir, serverDir]) {
      mkdirSync(d, { recursive: true });
      for (const e of readdirSync(d)) {
        if (e !== 'PLACEHOLDER.txt') rmSync(join(d, e), { recursive: true, force: true });
      }
    }
    const dest = join(nodeDir, asset.exe);
    cpSync(join(scratch, asset.innerPath), dest);
    if (asset.exe === 'node') chmodSync(dest, 0o755);
    cpSync(server, serverDir, { recursive: true, dereference: true });
    process.stdout.write(`resources ready in ${out}\n`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  });
}
