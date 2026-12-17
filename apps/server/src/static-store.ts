// Serves the built storefront (`apps/store`) at `/boutique/` on the store network (M8, D4), with
// Node built-ins only. SPA fallback to index.html, a generated `/boutique/config.json` when the
// build ships none, path traversal refused, no directory listing.
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';

export const STORE_MOUNT = '/boutique/';
export const STORE_NOT_INSTALLED_TEXT =
  "La boutique en ligne n'est pas installée sur ce serveur (dossier « store » absent).";

/** Contract of `/boutique/config.json` (K-PLT-119 reads it at start). Same origin by default. */
export interface StoreConfig {
  /** Base URL of the Kilo server API, no trailing slash. Empty string: same origin as the page. */
  apiBaseUrl: string;
}
export const DEFAULT_STORE_CONFIG: StoreConfig = { apiBaseUrl: '' };

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/**
 * Candidate directories, first existing one wins: the explicit option, `KILO_STORE_DIR`, `store/`
 * next to the packaged `dist/`, then the dev build `apps/store/dist`. `null` disables the store.
 */
export function storeDirCandidates(
  option: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
  moduleUrl: string = import.meta.url,
): string[] {
  if (option === null) return [];
  const list: string[] = [];
  if (option) list.push(option);
  else if (env.KILO_STORE_DIR) list.push(env.KILO_STORE_DIR);
  // Default locations only when the module is a real file (not under a bundler or jsdom).
  if (!option && !env.KILO_STORE_DIR && moduleUrl.startsWith('file:')) {
    try {
      list.push(fileURLToPath(new URL('../store/', moduleUrl)));
      list.push(fileURLToPath(new URL('../../store/dist/', moduleUrl)));
    } catch {
      // Unusable module URL: no default candidate, the store stays off.
    }
  }
  return list.map((d) => resolve(d));
}

/** The directory to serve now (it must hold an index.html), or undefined. */
export function findStoreDir(candidates: readonly string[]): string | undefined {
  return candidates.find((d) => existsSync(resolve(d, 'index.html')));
}

function sendText(reply: FastifyReply, code: number, text: string): FastifyReply {
  return reply
    .code(code)
    .header('content-type', 'text/plain; charset=utf-8')
    .header('cache-control', 'no-store')
    .send(text);
}

export function registerStaticStore(app: FastifyInstance, candidates: readonly string[]): void {
  async function serve(rel: string, reply: FastifyReply, ifNoneMatch: string | undefined) {
    const dir = findStoreDir(candidates);
    if (!dir) return sendText(reply, 404, STORE_NOT_INSTALLED_TEXT);

    let decoded: string;
    try {
      decoded = decodeURIComponent(rel);
    } catch {
      return sendText(reply, 400, 'Adresse invalide.');
    }
    if (decoded.includes('\0') || decoded.includes('\\'))
      return sendText(reply, 400, 'Adresse invalide.');
    const wanted = decoded === '' ? 'index.html' : decoded;
    const full = resolve(dir, wanted);
    if (full !== dir && !full.startsWith(dir + sep)) return sendText(reply, 404, 'Introuvable.');

    let file = full;
    let isFile: boolean;
    try {
      isFile = statSync(file).isFile();
    } catch {
      isFile = false;
    }
    if (!isFile) {
      if (wanted === 'config.json') {
        return reply
          .header('content-type', TYPES['.json']!)
          .header('cache-control', 'no-cache')
          .header('x-content-type-options', 'nosniff')
          .send(JSON.stringify(DEFAULT_STORE_CONFIG));
      }
      // SPA fallback for client-side routes; a missing asset (has an extension) is a real 404.
      if (extname(wanted) !== '') return sendText(reply, 404, 'Introuvable.');
      file = resolve(dir, 'index.html');
    }

    const st = statSync(file);
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const isIndex = file === resolve(dir, 'index.html');
    const hashedAsset = file.startsWith(resolve(dir, 'assets') + sep);
    reply
      .header('etag', etag)
      .header('x-content-type-options', 'nosniff')
      .header(
        'cache-control',
        isIndex || file.endsWith('config.json')
          ? 'no-cache'
          : hashedAsset
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=3600',
      );
    if (ifNoneMatch === etag) return reply.code(304).send();
    return reply
      .header('content-type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream')
      .send(await readFile(file));
  }

  app.get('/boutique', async (_req, reply) => {
    if (!findStoreDir(candidates)) return sendText(reply, 404, STORE_NOT_INSTALLED_TEXT);
    return reply.redirect(STORE_MOUNT, 301);
  });
  app.get<{ Params: { '*': string } }>('/boutique/*', async (req, reply) =>
    serve(req.params['*'], reply, req.headers['if-none-match']),
  );
}

/** Console lines announcing the store URL on each LAN address (empty when no store is installed). */
export function storeUrlLines(opts: {
  port: number;
  lanAddresses: string[];
  available: boolean;
}): string[] {
  if (!opts.available) return [];
  return [
    'Boutique en ligne (clients du magasin, sur le réseau du magasin):',
    `  http://localhost:${opts.port}${STORE_MOUNT}`,
    ...opts.lanAddresses.map((a) => `  http://${a}:${opts.port}${STORE_MOUNT}`),
  ];
}
