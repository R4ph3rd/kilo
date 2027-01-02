// Builds the launcher window and serves it on localhost. The data of the states comes from
// src/mock.ts, loaded here through Vite (no new dependency).
/* global process */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, '..');
const repo = resolve(app, '../..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

/** What `createMockBridge` answers to a start in each of its scenarios. */
export async function mockPayloads() {
  const vite = await createVite({
    configFile: false,
    root: repo,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { createMockBridge } = await vite.ssrLoadModule('/apps/server-launcher/src/mock.ts');
    const answer = async (scenario) => {
      const bridge = createMockBridge({ scenario, delayMs: 0 });
      const first = new Promise((done) =>
        bridge.event.listen('kilo://status', (e) => done(e.payload)),
      );
      await bridge.core.invoke('start_server', { port: 3000 });
      return first;
    };
    return {
      setup: await answer('setup'),
      running: await answer('running'),
      errorPort: await answer('error-port'),
      errorDb: await answer('error-db'),
    };
  } finally {
    await vite.close();
  }
}

export async function serveLauncher() {
  execFileSync('pnpm', ['--filter', '@kilo/server-launcher', 'build'], {
    cwd: repo,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  const dist = join(app, 'dist');
  const server = createServer((req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = resolve(dist, `.${path === '/' ? '/index.html' : path}`);
    if (!file.startsWith(dist + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    stop: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(done);
      }),
  };
}
