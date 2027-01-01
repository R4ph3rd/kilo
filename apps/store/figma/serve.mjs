// Builds the store and the Kilo server, starts the server on localhost with a frozen clock and fills
// it with the e2e seed (apps/store/e2e/seed.ts), as the e2e scenarios of ordering.spec.ts do.
/* global process, fetch, setTimeout, clearTimeout */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer as createVite } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, '..');
const repo = resolve(app, '../..');
const TOKEN = 'store-figma-token';

export const NOW = new Date('2026-06-15T09:30:00+02:00');

const build = (filter) =>
  execFileSync('pnpm', ['--filter', filter, 'build'], {
    cwd: repo,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });

/** Runs `fn` with the wall clock of this process at NOW (the seed stamps and dates its events). */
async function atFixedTime(fn) {
  const Real = globalThis.Date;
  globalThis.Date = class extends Real {
    constructor(...args) {
      if (args.length === 0) super(NOW.getTime());
      else super(...args);
    }
    static now() {
      return NOW.getTime();
    }
  };
  try {
    return await fn();
  } finally {
    globalThis.Date = Real;
  }
}

/** The seed and its transport are TypeScript sources: loaded through Vite, no new dependency. */
async function seed(url) {
  const vite = await createVite({
    configFile: false,
    root: repo,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { conditions: ['source'] },
    ssr: { noExternal: [/@kilo\//], resolve: { conditions: ['source'] } },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { seedStore } = await vite.ssrLoadModule('/apps/store/e2e/seed.ts');
    const { HttpTransport } = await vite.ssrLoadModule('/packages/db/src/sync/transport.ts');
    await atFixedTime(() => seedStore(new HttpTransport(url, TOKEN), { orders: true }));
  } finally {
    await vite.close();
  }
}

export async function serveStore() {
  build('@kilo/store');
  build('@kilo/server');
  // Fixed: the order page prints its own address (« Gardez ce lien »).
  const port = Number(process.env.KILO_FIGMA_STORE_PORT ?? 47610);
  const url = `http://127.0.0.1:${port}`;
  const busy = await fetch(`${url}/health`).then(
    () => true,
    () => false,
  );
  if (busy) throw new Error(`port ${port} is already in use (KILO_FIGMA_STORE_PORT)`);

  const dir = mkdtempSync(join(tmpdir(), 'kilo-figma-'));
  const child = spawn(
    process.execPath,
    ['--import', pathToFileURL(join(here, 'server-clock.mjs')).href, 'dist/main.js'],
    {
      cwd: resolve(repo, 'apps/server'),
      env: {
        PATH: process.env.PATH,
        PORT: String(port),
        KILO_CONFIG: join(dir, 'kilo-server.json'),
        KILO_STORE_DIR: resolve(app, 'dist'),
        KILO_DEVICE_TOKENS: JSON.stringify({ [TOKEN]: { storeId: 'S', deviceId: 'A' } }),
        KILO_FIGMA_NOW: NOW.toISOString(),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const kill = () => child.kill('SIGKILL');
  process.once('exit', kill);

  const stop = async () => {
    process.removeListener('exit', kill);
    if (child.exitCode === null && child.signalCode === null) {
      const gone = new Promise((r) => child.once('exit', r));
      child.kill('SIGTERM');
      const timer = setTimeout(kill, 5_000);
      await gone;
      clearTimeout(timer);
    }
    rmSync(dir, { recursive: true, force: true });
  };

  try {
    // Date is not frozen in this process here.
    for (let i = 0; ; i++) {
      if (child.exitCode !== null) throw new Error(`server exited early:\n${log}`);
      const up = await fetch(`${url}/health`).then(
        (r) => r.ok,
        () => false,
      );
      if (up) break;
      if (i > 300) throw new Error(`server did not start:\n${log}`);
      await new Promise((r) => setTimeout(r, 100));
    }
    await seed(url);
    const read = async (path) => (await fetch(`${url}/v1/public/${path}`)).json();
    const storefront = await read('storefront');
    const ordering = await read('ordering');
    return { url, storefront, ordering, stop };
  } catch (e) {
    await stop();
    throw e;
  }
}
