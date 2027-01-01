/* global URL, process */
// Builds the till once and serves it on a free localhost port. Nothing else is reachable.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const FIGMA_DIR = resolve(import.meta.dirname, '..');
const DIST = join(FIGMA_DIR, 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

/** `KILO_FIGMA_SKIP_BUILD=1` reuses the previous build (local iteration only). */
export function build() {
  if (process.env.KILO_FIGMA_SKIP_BUILD === '1' && existsSync(join(DIST, 'index.html'))) return;
  execFileSync('pnpm', ['exec', 'vite', 'build', '--config', 'figma/vite.config.mjs'], {
    cwd: resolve(FIGMA_DIR, '..'),
    env: { ...process.env, VITE_KILO_SIM: '1' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

export async function serve() {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // A blank page of the same origin: used to clear and prepare storage before the app loads.
    if (path === '/__blank') {
      res.writeHead(200, { 'content-type': TYPES['.html'] });
      return res.end('<!doctype html><title>blank</title>');
    }
    let file = resolve(DIST, `.${path}`);
    if (!file.startsWith(DIST + sep) || !existsSync(file) || statSync(file).isDirectory())
      file = join(DIST, 'index.html');
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    // `localhost` keeps the page a secure context (WebCrypto) and matches the app's own rules.
    baseURL: `http://localhost:${server.address().port}`,
    stop: () =>
      new Promise((ok) => {
        server.closeAllConnections();
        server.close(ok);
      }),
  };
}
