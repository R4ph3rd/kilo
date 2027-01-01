// Serves the fixture pages, with the design-system styles under /ds/.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const site = resolve(import.meta.dirname, 'site');
const ds = resolve(import.meta.dirname, '../../../src');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2' };

export function start() {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const [root, path] = url.startsWith('/ds/') ? [ds, url.slice(3)] : [site, url];
    const file = join(root, path);
    if (!file.startsWith(root + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({
        baseURL: `http://127.0.0.1:${server.address().port}`,
        stop: () => new Promise((closed) => server.close(closed)),
      }),
    ),
  );
}
