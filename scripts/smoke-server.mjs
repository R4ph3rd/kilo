#!/usr/bin/env node
// Starts an unpacked kilo-server-<version>/ folder and checks /health and /setup/status.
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
for (const k of ['KILO_DATABASE_URL', 'KILO_SOFTWARE_VERSION', 'KILO_ADMIN_TOKEN']) delete env[k];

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

let code = 0;
try {
  const health = await get('/health');
  if (health.status !== 'ok') throw new Error(`/health returned ${JSON.stringify(health)}`);
  const status = await get('/setup/status');
  if (status.version !== version) {
    throw new Error(`/setup/status version ${status.version}, expected ${version}`);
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
