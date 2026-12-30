// K-PLT-145: the packaged server survives the install step of a hosting platform. Builds the
// package, copies it, runs `npm ci` / `npm install` / `pnpm install` on the copy (with and without
// its node_modules) and starts it against PostgreSQL. Slow (about a minute) and needs the npm
// registry. Skipped, with a reason, without pnpm or without a reachable KILO_TEST_DATABASE_URL.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, URL } from 'node:url';
import { productionClosure } from './pnpm-lockfile.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const shell = process.platform === 'win32';
const databaseUrl = process.env.KILO_TEST_DATABASE_URL;
const storybookBuilt = existsSync(join(root, 'apps/desktop/dist/storybook/index.html'));

async function skipReason() {
  if (!databaseUrl) return 'KILO_TEST_DATABASE_URL is not set';
  if (spawnSync('pnpm', ['--version'], { shell }).status !== 0) return 'pnpm is not available';
  const url = new URL(databaseUrl);
  const reachable = await new Promise((resolve) => {
    const socket = connect({ host: url.hostname, port: Number(url.port || 5432) });
    socket.setTimeout(3000, () => resolve(false));
    socket.once('connect', () => resolve(true));
    socket.once('error', () => resolve(false));
    socket.once('close', () => resolve(false));
    socket.once('connect', () => socket.destroy());
  });
  return reachable ? false : `PostgreSQL is not reachable at ${url.host}`;
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, shell, encoding: 'utf8' });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const skip = await skipReason();

describe('packaged server after a hosting install', { skip }, () => {
  let work;
  let pkg;
  before(() => {
    work = mkdtempSync(join(tmpdir(), 'kilo-pkg-install-'));
    run('node', ['apps/server/scripts/package.mjs', '--out', join(work, 'out')], root);
    pkg = join(work, 'out', `kilo-server-${version}`);
  });
  after(() => {
    if (work) rmSync(work, { recursive: true, force: true });
  });

  it('ships exactly the versions of pnpm-lock.yaml', () => {
    const { packages } = productionClosure(
      readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'),
      'apps/server',
    );
    const locked = [...packages].sort();
    const shipped = new Set();
    // Every manifest under node_modules/, nested ones and scopes included.
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.name.startsWith('@')) {
          walk(path);
          continue;
        }
        const { name, version: v } = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
        if (name !== '@kilo/core') shipped.add(`${name}@${v}`);
        if (existsSync(join(path, 'node_modules'))) walk(join(path, 'node_modules'));
      }
    };
    walk(join(pkg, 'node_modules'));
    assert.deepEqual([...shipped].sort(), locked, 'node_modules differs from pnpm-lock.yaml');

    const lock = JSON.parse(readFileSync(join(pkg, 'package-lock.json'), 'utf8'));
    const listed = new Set();
    for (const [path, entry] of Object.entries(lock.packages)) {
      if (!path.startsWith('node_modules/') || entry.link) continue;
      const name = path.split('node_modules/').pop();
      if (name !== '@kilo/core') listed.add(`${name}@${entry.version}`);
    }
    assert.deepEqual([...listed].sort(), locked, 'package-lock.json differs from pnpm-lock.yaml');
  });

  it('ships the built Storybook in storybook/', () => {
    assert.equal(existsSync(join(pkg, 'storybook', 'index.html')), storybookBuilt);
    assert.equal(existsSync(join(pkg, 'storybook', 'iframe.html')), storybookBuilt);
  });

  /** Starts the folder on an empty schema and uses the database through it. */
  async function boots(dir, label, entry = ['dist/main.js']) {
    const pg = createRequire(join(dir, 'package.json'))('pg');
    const schema = `kilo_pkg_${label}_${process.pid}`;
    const admin = new pg.Client({ connectionString: databaseUrl });
    await admin.connect();
    let child;
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      const url = new URL(databaseUrl);
      url.searchParams.set('options', `-c search_path=${schema}`);
      const port = await freePort();
      const env = {
        ...process.env,
        PORT: String(port),
        KILO_CONFIG: join(work, 'none.json'),
        KILO_DATABASE_URL: url.href,
        KILO_ADMIN_TOKEN: 'package-test-token',
      };
      delete env.KILO_MIGRATION_DATABASE_URL;
      delete env.KILO_SOFTWARE_VERSION;
      delete env.KILO_STORYBOOK;
      delete env.KILO_STORYBOOK_DIR;
      child = spawn('node', entry, { cwd: dir, env });
      let log = '';
      child.stdout.on('data', (d) => (log += d));
      child.stderr.on('data', (d) => (log += d));
      const base = `http://127.0.0.1:${port}`;
      let health;
      for (let i = 0; i < 150 && !health; i++) {
        assert.equal(child.exitCode, null, `server exited\n${log}`);
        health = await globalThis.fetch(`${base}/health`).catch(() => undefined);
        if (!health) await sleep(200);
      }
      assert.ok(health, `no answer on /health\n${log}`);
      assert.deepEqual(await health.json(), { status: 'ok' });
      // K-PLT-150: served from the package folder when the build was there to be copied.
      const storybook = await globalThis.fetch(`${base}/storybook/`);
      assert.equal(storybook.status, storybookBuilt ? 200 : 404, log);
      assert.match(log, /PostgreSQL ready, migrations applied: [1-9]/);
      const paired = await globalThis.fetch(`${base}/admin/pairing-codes`, {
        method: 'POST',
        headers: {
          authorization: 'Bearer package-test-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ storeId: 'store-1' }),
      });
      assert.equal(paired.status, 200, log);
    } finally {
      if (child && child.exitCode === null) {
        const exited = new Promise((resolve) => child.once('exit', resolve));
        child.kill();
        await exited;
      }
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  }

  const cases = [
    ['ci', 'npm ci, node_modules removed', false, 'npm', ['ci', '--omit=dev']],
    ['install', 'npm install, node_modules removed', false, 'npm', ['install', '--omit=dev']],
    ['kept', 'npm install, node_modules kept', true, 'npm', ['install', '--omit=dev']],
    ['pnpm', 'pnpm install, node_modules removed', false, 'pnpm', ['install', '--prod']],
  ];
  for (const [label, name, keep, cmd, args] of cases) {
    it(name, { timeout: 180_000 }, async () => {
      const dir = join(work, label);
      cpSync(pkg, dir, { recursive: true });
      if (!keep) rmSync(join(dir, 'node_modules'), { recursive: true, force: true });
      run(cmd, args, dir);
      assert.ok(existsSync(join(dir, 'node_modules', '@kilo', 'core', 'dist', 'index.js')));
      await boots(dir, label);
    });
  }

  it('starts as shipped (unzipped, no install)', { timeout: 60_000 }, async () => {
    const dir = join(work, 'shipped');
    cpSync(pkg, dir, { recursive: true });
    await boots(dir, 'shipped');
  });

  it('starts through require() of app.cjs', { timeout: 60_000 }, async () => {
    const dir = join(work, 'required');
    cpSync(pkg, dir, { recursive: true });
    await boots(dir, 'required', ['-e', "require('./app.cjs')"]);
  });
});
