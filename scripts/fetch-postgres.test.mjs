import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { deflateRawSync } from 'node:zlib';

import {
  download,
  fetchPostgres,
  keepPath,
  LICENCE,
  MANIFEST,
  parseArgs,
  PINS_FILE,
  readZip,
  selectPin,
} from './fetch-postgres.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'kilo-pg-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const tmp = () => mkdtempSync(join(scratch, 'case-'));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const quiet = () => {};

/** Minimal zip writer (stored or deflated, CRC left at zero: the reader relies on SHA-256). */
function zip(files, { method = 8 } = {}) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const packed = method === 8 ? deflateRawSync(data) : data;
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(n.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(method, 10);
    head.writeUInt32LE(packed.length, 20);
    head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(n.length, 28);
    head.writeUInt32LE(offset, 42);
    locals.push(local, n, packed);
    central.push(head, n);
    offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

const WANTED = [
  'bin/postgres.exe',
  'bin/initdb.exe',
  'bin/libpq.dll',
  'lib/plpgsql.dll',
  'share/postgres.bki',
  'share/timezone/Europe/Paris',
];
const UNWANTED = [
  'include/libpq-fe.h',
  'doc/index.html',
  'share/doc/x.html',
  'pgAdmin 4/runtime/pgAdmin4.exe',
  'StackBuilder/bin/stackbuilder.exe',
  'bin/stackbuilder.exe',
  'bin/wxbase32u_vc_x64_custom.dll',
  'symbols/postgres.pdb',
  'bin/postgres.pdb',
  'lib/libpq.lib',
  'installer/setup.txt',
];

const edbZip = (options) =>
  zip(
    Object.fromEntries([...WANTED, ...UNWANTED].map((p) => [`pgsql/${p}`, `content of ${p}`])),
    options,
  );

function fixture(archive, source = 'edb') {
  const pins = {
    'windows-x64': {
      [source]: { version: '16.0', url: 'https://example.invalid/pg', sha256: sha(archive) },
    },
  };
  const calls = [];
  const get = async (url) => {
    calls.push(url);
    return archive;
  };
  return { pins, get, calls, source, log: quiet };
}

const listing = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) =>
      join(e.parentPath, e.name)
        .slice(dir.length + 1)
        .replaceAll('\\', '/'),
    )
    .sort();

test('arguments and defaults', () => {
  const d = parseArgs([]);
  assert.equal(d.platform, 'windows-x64');
  assert.equal(d.source, 'maven');
  assert.ok(d.out.replaceAll('\\', '/').endsWith('server-launcher/src-tauri/resources/postgres'));
  assert.equal(parseArgs(['--source', 'edb', '--out', 'x']).out, 'x');
  assert.throws(() => parseArgs(['--nope', '1']));
  assert.throws(() => parseArgs(['--out']));
});

test('committed pins: maven is PostgreSQL 16 with a SHA-256, unpinned sources are refused', () => {
  const pins = JSON.parse(readFileSync(PINS_FILE, 'utf8'));
  const maven = selectPin(pins, 'windows-x64', 'maven');
  assert.match(maven.version, /^16\./);
  assert.ok(maven.url.includes(`/${maven.version}/`));
  if (!pins['windows-x64'].edb.sha256)
    assert.throws(() => selectPin(pins, 'windows-x64', 'edb'), /missing SHA-256 pin/);
});

test('a missing pin is refused before any download', async () => {
  for (const bad of [undefined, '', 'TODO', 'ab12']) {
    const f = fixture(edbZip());
    f.pins['windows-x64'].edb.sha256 = bad;
    const out = join(tmp(), 'postgres');
    await assert.rejects(fetchPostgres({ out, ...f }), /missing SHA-256 pin/);
    assert.equal(f.calls.length, 0);
    assert.equal(existsSync(out), false);
  }
});

test('a pin mismatch is refused and nothing is written', async () => {
  const f = fixture(edbZip());
  f.pins['windows-x64'].edb.sha256 = 'a'.repeat(64);
  const out = join(tmp(), 'postgres');
  await assert.rejects(fetchPostgres({ out, ...f }), /sha256 mismatch/);
  assert.equal(existsSync(out), false);
});

test('a folder with PG_VERSION is refused and left untouched', async () => {
  for (const where of ['PG_VERSION', 'data/PG_VERSION']) {
    const f = fixture(edbZip());
    const out = tmp();
    mkdirSync(join(out, dirname(where)), { recursive: true });
    writeFileSync(join(out, where), '16\n');
    await assert.rejects(fetchPostgres({ out, ...f }), /PG_VERSION/);
    assert.deepEqual(listing(out), [where]);
    assert.equal(f.calls.length, 0);
  }
});

test('a folder with a foreign bin/ is refused', async () => {
  const out = tmp();
  mkdirSync(join(out, 'bin'));
  writeFileSync(join(out, 'bin', 'mine'), 'x');
  await assert.rejects(fetchPostgres({ out, ...fixture(edbZip()) }), /no postgres-manifest\.json/);
  assert.deepEqual(listing(out), ['bin/mine']);
});

test('path filter', () => {
  for (const p of WANTED) assert.equal(keepPath(p), true, p);
  for (const p of UNWANTED) assert.equal(keepPath(p), false, p);
  for (const p of ['bin/../../x', 'bin\\x', '/bin/x', 'bin', 'bin/', 'share/c:/x'])
    assert.equal(keepPath(p), false, p);
});

test('layout from a synthetic archive (deflated and stored), other files kept', async () => {
  for (const method of [8, 0]) {
    const out = tmp();
    writeFileSync(join(out, 'PLACEHOLDER.txt'), 'keep');
    const result = await fetchPostgres({ out, ...fixture(edbZip({ method })) });
    assert.equal(result.skipped, false);
    assert.equal(result.files, WANTED.length);
    assert.deepEqual(listing(out), [...WANTED, LICENCE, MANIFEST, 'PLACEHOLDER.txt'].sort());
    assert.equal(
      readFileSync(join(out, 'bin', 'postgres.exe'), 'utf8'),
      'content of bin/postgres.exe',
    );
    assert.match(readFileSync(join(out, LICENCE), 'utf8'), /PostgreSQL Global Development Group/);
    const manifest = JSON.parse(readFileSync(join(out, MANIFEST), 'utf8'));
    assert.equal(manifest.version, '16.0');
    assert.equal(manifest.source, 'edb');
    assert.match(manifest.sha256, /^[0-9a-f]{64}$/);
  }
});

test('idempotent: skips when the manifest matches, redoes when it does not', async () => {
  const out = tmp();
  const f = fixture(edbZip());
  await fetchPostgres({ out, ...f });
  assert.equal((await fetchPostgres({ out, ...f })).skipped, true);
  assert.equal(f.calls.length, 1);

  rmSync(join(out, 'bin', 'libpq.dll'));
  assert.equal((await fetchPostgres({ out, ...f })).skipped, false);
  assert.ok(existsSync(join(out, 'bin', 'libpq.dll')));

  const next = fixture(
    zip({ 'pgsql/bin/postgres.exe': 'v2', 'pgsql/lib/a.dll': 'a', 'pgsql/share/b': 'b' }),
  );
  assert.equal((await fetchPostgres({ out, ...next })).skipped, false);
  assert.equal(next.calls.length, 1);
  assert.deepEqual(
    listing(out),
    ['bin/postgres.exe', 'lib/a.dll', 'share/b', LICENCE, MANIFEST].sort(),
  );
});

test('an archive without the server is refused', async () => {
  const out = tmp();
  const archive = zip({ 'pgsql/bin/psql.exe': 'x', 'pgsql/lib/a.dll': 'a', 'pgsql/share/b': 'b' });
  await assert.rejects(fetchPostgres({ out, ...fixture(archive) }), /no bin\/postgres/);
  assert.deepEqual(listing(out), []);
});

test('maven jar: the inner .txz is unpacked and filtered', async (t) => {
  const src = tmp();
  for (const p of [...WANTED, 'include/libpq-fe.h', 'share/doc/x.html']) {
    mkdirSync(join(src, dirname(p)), { recursive: true });
    writeFileSync(join(src, p), p);
  }
  const txz = join(tmp(), 'postgres-windows-x86_64.txz');
  const r = spawnSync('tar', ['-cJf', txz, '-C', src, 'bin', 'lib', 'share', 'include']);
  if (r.status !== 0) return t.skip('no system tar with xz support');
  const jar = zip({
    'META-INF/MANIFEST.MF': 'm',
    'postgres-windows-x86_64.txz': readFileSync(txz),
  });
  const out = join(tmp(), 'postgres');
  await fetchPostgres({ out, ...fixture(jar, 'maven') });
  assert.deepEqual(listing(out), [...WANTED, LICENCE, MANIFEST].sort());
});

test('not a zip', () => {
  assert.throws(() => readZip(Buffer.from('Your ip has exceeded rate limits.')), /not a zip/);
});

test('download retries on 429 and gives up on 404', async (t) => {
  const answers = [429, 503, 200];
  const waits = [];
  t.mock.method(globalThis, 'fetch', async () => {
    const status = answers.shift();
    return new globalThis.Response('ok', {
      status,
      headers: status === 429 ? { 'retry-after': '7' } : {},
    });
  });
  t.mock.method(process.stderr, 'write', () => true);
  const body = await download('https://example.invalid/x', { wait: async (ms) => waits.push(ms) });
  assert.equal(String(body), 'ok');
  assert.deepEqual(waits, [7000, 45000]);
  answers.push(404);
  await assert.rejects(download('https://example.invalid/x', { wait: async () => {} }), /404/);
});
