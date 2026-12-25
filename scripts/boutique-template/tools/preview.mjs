// Serves _site/ on this computer only, to look at the site before publishing. Run
// `node tools/assemble.mjs` first. Stop with Ctrl+C. Node built-ins only.
// Usage: node tools/preview.mjs [port]   (default 4173)
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../_site', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

if (!existsSync(join(root, 'index.html'))) {
  console.error('Lancez d’abord : node tools/assemble.mjs');
  process.exit(1);
}

/** The file of a request address, or null when it is missing or outside _site/. */
function fileFor(url) {
  try {
    const path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    const file = resolve(root, `.${path.endsWith('/') ? `${path}index.html` : path}`);
    return file.startsWith(root + sep) && statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

const server = createServer((request, response) => {
  const file = fileFor(request.url);
  if (!file) return response.writeHead(404).end('Introuvable');
  response.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  response.end(readFileSync(file));
});
server.listen(Number(process.argv[2] ?? 4173), '127.0.0.1', () =>
  console.log(`Aperçu : http://localhost:${server.address().port} (Ctrl+C pour arrêter)`),
);
