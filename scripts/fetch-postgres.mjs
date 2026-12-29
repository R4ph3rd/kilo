#!/usr/bin/env node
// Fills apps/server-launcher/src-tauri/resources/postgres/ with portable PostgreSQL binaries
// (K-PLT-157): bin/, lib/, share/, the PostgreSQL licence and a manifest.
// Usage: node scripts/fetch-postgres.mjs [--out <dir>] [--platform windows-x64] [--source maven|edb]
// Versions, URLs and SHA-256 pins: scripts/postgres-binaries.json. No npm dependency: the jar and
// zip are read here with node:zlib. Node has no xz decoder, so the .txz inside the Maven jar is
// unpacked by a system tool (tar, or Git's xz / 7-Zip on Windows).
// Behind a proxy, set NODE_USE_ENV_PROXY=1.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_OUT = join(
  here,
  '..',
  'apps',
  'server-launcher',
  'src-tauri',
  'resources',
  'postgres',
);
export const PINS_FILE = join(here, 'postgres-binaries.json');
const LICENCE_SOURCE = join(here, 'postgresql-licence.txt');

export const MANIFEST = 'postgres-manifest.json';
export const LICENCE = 'PostgreSQL-LICENSE.txt';
const PARTS = ['bin', 'lib', 'share'];

export function parseArgs(argv) {
  const out = { out: DEFAULT_OUT, platform: 'windows-x64', source: 'maven' };
  for (let i = 0; i < argv.length; i += 2) {
    const key = { '--out': 'out', '--platform': 'platform', '--source': 'source' }[argv[i]];
    if (!key) throw new Error(`unknown argument ${argv[i]}`);
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`${argv[i]} needs a value`);
    out[key] = value;
  }
  return out;
}

/** The pin for a platform and source. Refuses anything without a complete SHA-256. */
export function selectPin(pins, platform, source) {
  const bySource = pins[platform];
  if (!bySource) throw new Error(`unknown platform ${platform}`);
  const pin = bySource[source];
  if (!pin) throw new Error(`unknown source ${source}`);
  if (!/^[0-9a-f]{64}$/.test(pin.sha256 ?? ''))
    throw new Error(
      `missing SHA-256 pin for ${platform}/${source}: fill scripts/postgres-binaries.json first`,
    );
  if (!pin.url?.startsWith('https://') || !pin.version)
    throw new Error(`incomplete pin for ${platform}/${source} (url and version required)`);
  return pin;
}

/** Reads the central directory of a zip (or jar). Zip64 and encryption are not supported. */
export function readZip(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 0xffff; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip archive');
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('zip64 archives are not supported');
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('corrupt zip central directory');
    const flags = buf.readUInt16LE(at + 8);
    const method = buf.readUInt16LE(at + 10);
    const compressed = buf.readUInt32LE(at + 20);
    const size = buf.readUInt32LE(at + 24);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    entries.push({
      name,
      size,
      data() {
        if (flags & 1) throw new Error(`encrypted zip entry ${name}`);
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const raw = buf.subarray(start, start + compressed);
        if (method !== 0 && method !== 8) throw new Error(`zip method ${method} in ${name}`);
        const data = method === 0 ? raw : inflateRawSync(raw);
        if (data.length !== size) throw new Error(`truncated zip entry ${name}`);
        return data;
      },
    });
  }
  return entries;
}

/** True for a relative path (with "/") that belongs in the bundled PostgreSQL. */
export function keepPath(path) {
  const segments = path.split('/');
  if (segments.length < 2 || !PARTS.includes(segments[0])) return false;
  if (segments.some((s) => s === '' || s === '.' || s === '..' || /[\\:]/.test(s))) return false;
  if (segments.some((s) => /^(docs?|include|symbols|pgadmin.*|stackbuilder)$/i.test(s)))
    return false;
  const file = segments.at(-1);
  // Debug symbols, import libraries, and StackBuilder with its wxWidgets libraries.
  return !/\.(pdb|lib|a)$/i.test(file) && !/^(stackbuilder\.exe|wx(base|msw).*\.dll)$/i.test(file);
}

function listFiles(dir, prefix = '') {
  const files = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = prefix + e.name;
    if (e.isDirectory()) files.push(...listFiles(join(dir, e.name), `${path}/`));
    else files.push(path);
  }
  return files;
}

function measure(out) {
  let files = 0;
  let bytes = 0;
  for (const part of PARTS) {
    if (!existsSync(join(out, part))) continue;
    for (const f of listFiles(join(out, part))) {
      files += 1;
      bytes += lstatSync(join(out, part, f)).size;
    }
  }
  return { files, bytes };
}

/** Refuses a live data folder, and a folder holding bin/, lib/ or share/ this script did not write. */
export function checkOut(out) {
  if (!existsSync(out)) return;
  if (!statSync(out).isDirectory()) throw new Error(`${out} is not a folder`);
  if (listFiles(out).some((f) => f.split('/').at(-1) === 'PG_VERSION'))
    throw new Error(`${out} contains PG_VERSION: it is a PostgreSQL data folder, refusing`);
  const foreign = PARTS.filter((p) => existsSync(join(out, p)));
  if (foreign.length && !existsSync(join(out, MANIFEST)))
    throw new Error(
      `${out} already has ${foreign.join(', ')} and no ${MANIFEST}: not written by this script, refusing`,
    );
}

function isCurrent(out, wanted) {
  const path = join(out, MANIFEST);
  if (!existsSync(path) || !existsSync(join(out, LICENCE))) return false;
  let found;
  try {
    found = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return false;
  }
  if (Object.entries(wanted).some(([k, v]) => found[k] !== v)) return false;
  const now = measure(out);
  return now.files > 0 && now.files === found.files && now.bytes === found.bytes;
}

function unpackTxz(txz, dest) {
  // On Windows use the system bsdtar first: Git's GNU tar may come first in PATH and reads
  // "C:\..." as a remote host. Older bsdtar builds lack xz, hence the fallbacks.
  const attempts = [];
  const tarball = join(dest, '..', 'inner.tar');
  if (process.platform === 'win32') {
    const system32 = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    const programs = process.env.ProgramFiles ?? 'C:\\Program Files';
    attempts.push(() => spawnSync(system32, ['-xf', txz, '-C', dest]));
    for (const [tool, args] of [
      [join(programs, 'Git', 'mingw64', 'bin', 'xz.exe'), ['-dc', txz]],
      [join(programs, '7-Zip', '7z.exe'), ['e', '-txz', '-so', txz]],
    ]) {
      attempts.push(() => {
        const fd = openSync(tarball, 'w');
        let r;
        try {
          r = spawnSync(tool, args, { stdio: ['ignore', fd, 'pipe'] });
        } finally {
          closeSync(fd);
        }
        return r.status === 0 ? spawnSync(system32, ['-xf', tarball, '-C', dest]) : r;
      });
    }
  } else {
    attempts.push(() => spawnSync('tar', ['-xJf', txz, '-C', dest]));
  }
  const errors = [];
  for (const attempt of attempts) {
    const r = attempt();
    if (r.status === 0) return;
    errors.push(String(r.error?.message ?? r.stderr ?? `exit ${r.status}`).trim());
  }
  throw new Error(`no system tool could unpack the .txz:\n${errors.join('\n')}`);
}

function writeEntry(root, path, data) {
  const target = join(root, ...path.split('/'));
  if (!resolve(target).startsWith(resolve(root) + sep)) throw new Error(`unsafe path ${path}`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data, { mode: 0o755 });
}

/** Lays bin/, lib/ and share/ out of the verified archive into `tree`. */
function layOut(archive, source, work, tree) {
  const entries = readZip(archive);
  if (source === 'edb') {
    for (const e of entries) {
      const path = e.name.replace(/^pgsql\//, '');
      if (e.name.startsWith('pgsql/') && !e.name.endsWith('/') && keepPath(path))
        writeEntry(tree, path, e.data());
    }
    return;
  }
  const inner = entries.filter((e) => e.name.endsWith('.txz'));
  if (inner.length !== 1) throw new Error(`expected one .txz in the jar, found ${inner.length}`);
  const txz = join(work, 'inner.txz');
  const unpacked = join(work, 'unpacked');
  writeFileSync(txz, inner[0].data());
  mkdirSync(unpacked);
  unpackTxz(txz, unpacked);
  for (const path of listFiles(unpacked)) {
    if (!keepPath(path)) continue;
    const target = join(tree, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    // Keeps symbolic links and their relative targets (none in the Windows archive).
    cpSync(join(unpacked, ...path.split('/')), target, { verbatimSymlinks: true });
  }
}

/** Downloads with retries: Maven Central answers 429 to shared CI and proxy addresses. */
export async function download(url, { delays = [15, 45, 90, 180], wait = sleep } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await globalThis.fetch(url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const retriable = res.status === 429 || res.status >= 500;
    if (!retriable || attempt >= delays.length) throw new Error(`GET ${url} -> ${res.status}`);
    const after = Number(res.headers.get('retry-after'));
    const seconds = after > 0 ? Math.min(after, 300) : delays[attempt];
    process.stderr.write(`GET ${url} -> ${res.status}, retrying in ${seconds} s\n`);
    await wait(seconds * 1000);
  }
}

export async function fetchPostgres({
  out = DEFAULT_OUT,
  platform = 'windows-x64',
  source = 'maven',
  pins = JSON.parse(readFileSync(PINS_FILE, 'utf8')),
  get = download,
  log = (line) => process.stdout.write(`${line}\n`),
} = {}) {
  const pin = selectPin(pins, platform, source);
  const dir = resolve(out);
  checkOut(dir);
  const wanted = { version: pin.version, platform, source, url: pin.url, sha256: pin.sha256 };
  if (isCurrent(dir, wanted)) {
    const size = measure(dir);
    log(`PostgreSQL ${pin.version} already in ${dir} (${describe(size)}), nothing to do`);
    return { skipped: true, ...size };
  }

  log(`Downloading ${pin.url}`);
  const archive = await get(pin.url);
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== pin.sha256)
    throw new Error(`sha256 mismatch for ${pin.url}: ${actual} != ${pin.sha256}`);
  log(`sha256 ok ${actual}`);

  mkdirSync(dir, { recursive: true });
  const work = mkdtempSync(join(dir, '.staging-'));
  try {
    const tree = join(work, 'tree');
    mkdirSync(tree);
    layOut(archive, source, work, tree);
    for (const part of PARTS) {
      if (!existsSync(join(tree, part))) throw new Error(`the archive has no ${part}/ folder`);
    }
    if (!['postgres.exe', 'postgres'].some((f) => existsSync(join(tree, 'bin', f))))
      throw new Error('the archive has no bin/postgres');
    // The manifest goes first and without counts: an interrupted run is redone, not refused.
    writeFileSync(join(dir, MANIFEST), `${JSON.stringify({ ...wanted, state: 'installing' })}\n`);
    for (const part of PARTS) {
      rmSync(join(dir, part), { recursive: true, force: true });
      renameSync(join(tree, part), join(dir, part));
    }
    copyFileSync(LICENCE_SOURCE, join(dir, LICENCE));
    const size = measure(dir);
    writeFileSync(join(dir, MANIFEST), `${JSON.stringify({ ...wanted, ...size }, null, 2)}\n`);
    log(`PostgreSQL ${pin.version} (${source}) in ${dir}: ${describe(size)}`);
    return { skipped: false, ...size };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function describe({ files, bytes }) {
  return `${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  Promise.resolve()
    .then(() => fetchPostgres(parseArgs(process.argv.slice(2))))
    .catch((e) => {
      process.stderr.write(`${e.message}\n`);
      process.exit(1);
    });
}
