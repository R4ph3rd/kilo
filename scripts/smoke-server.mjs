#!/usr/bin/env node
// Starts an unpacked kilo-server-<version>/ folder and checks /health and /setup/status, plus the
// storefront (K-PLT-120): GET /boutique/ must serve the packaged store (200, html) and, on a fresh
// server with no store data, GET /v1/public/storefront must answer 404 {"error":"store_not_found"}.
// GET /storybook/ and its preview frame must serve the packaged Storybook (K-PLT-150).
// Usage: node scripts/smoke-server.mjs <server folder> <expected version>
// Runs on Linux and Windows. Needs no database: the server answers these routes unconfigured.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [dirArg, expected] = process.argv.slice(2);
if (!dirArg || !expected) {
  process.stderr.write('Usage: node scripts/smoke-server.mjs <server folder> <version>\n');
  process.exit(2);
}
const dir = resolve(dirArg);
const version = expected.replace(/^v/, '');

const port = await new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => {
    const { port: p } = s.address();
    s.close(() => res(p));
  });
});

const scratch = mkdtempSync(join(tmpdir(), 'kilo-smoke-'));
const env = { ...process.env, PORT: String(port), KILO_CONFIG: join(scratch, 'none.json') };
for (const k of [
  'KILO_DATABASE_URL',
  'KILO_SOFTWARE_VERSION',
  'KILO_ADMIN_TOKEN',
  'KILO_STORYBOOK',
  'KILO_STORYBOOK_DIR',
]) {
  delete env[k];
}

// stdout holds a one-time setup token: not logged.
const child = spawn('node', ['dist/main.js'], {
  cwd: dir,
  env,
  stdio: ['ignore', 'ignore', 'inherit'],
});
let exited = null;
child.on('exit', (code) => {
  exited = code ?? -1;
});

function fetchJson(path) {
  return new Promise((res, rej) => {
    httpGet({ host: '127.0.0.1', port, path }, (r) => {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (body += c));
      r.on('end', () => {
        try {
          res(JSON.parse(body));
        } catch (e) {
          rej(e);
        }
      });
    }).on('error', rej);
  });
}

async function get(path) {
  for (let i = 0; i < 150; i++) {
    if (exited !== null) throw new Error(`server exited with code ${exited}`);
    try {
      return await fetchJson(path);
    } catch {
      await sleep(200);
    }
  }
  throw new Error(`no answer on ${path}`);
}

function fetchRaw(path) {
  return new Promise((res, rej) => {
    httpGet({ host: '127.0.0.1', port, path }, (r) => {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (body += c));
      r.on('end', () =>
        res({ status: r.statusCode, type: String(r.headers['content-type']), body }),
      );
    }).on('error', rej);
  });
}

let code = 0;
try {
  const health = await get('/health');
  if (health.status !== 'ok') throw new Error(`/health returned ${JSON.stringify(health)}`);
  const status = await get('/setup/status');
  if (status.version !== version) {
    throw new Error(`/setup/status version ${status.version}, expected ${version}`);
  }
  const shop = await fetchRaw('/boutique/');
  if (shop.status !== 200 || !shop.type.startsWith('text/html') || !/<html/i.test(shop.body)) {
    throw new Error(`/boutique/ returned ${shop.status} ${shop.type}, expected 200 text/html`);
  }
  for (const path of ['/storybook/', '/storybook/iframe.html']) {
    const page = await fetchRaw(path);
    if (page.status !== 200 || !page.type.startsWith('text/html') || !/<html/i.test(page.body)) {
      throw new Error(`${path} returned ${page.status} ${page.type}, expected 200 text/html`);
    }
  }
  const sf = await fetchRaw('/v1/public/storefront');
  let sfError;
  try {
    sfError = JSON.parse(sf.body).error;
  } catch {
    sfError = undefined;
  }
  if (sf.status !== 404 || sfError !== 'store_not_found') {
    throw new Error(
      `/v1/public/storefront returned ${sf.status} ${sf.body}, expected 404 store_not_found`,
    );
  }
  process.stdout.write(`smoke ok: version ${status.version} on ${process.platform}\n`);
} catch (e) {
  process.stderr.write(`smoke failed: ${e.message}\n`);
  code = 1;
} finally {
  child.kill();
  rmSync(scratch, { recursive: true, force: true });
}
process.exit(code);
