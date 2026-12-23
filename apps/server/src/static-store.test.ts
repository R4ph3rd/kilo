import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { setupModeBanner } from './setup-banner';
import {
  DEFAULT_STORE_CONFIG,
  STORE_NOT_INSTALLED_TEXT,
  findStoreDir,
  storeDirCandidates,
  storeUrlLines,
} from './static-store';

const FIXTURE = fileURLToPath(new URL('./__fixtures__/store/', import.meta.url));
const withStore = () => buildApp({ storeDir: FIXTURE });

describe('static store at /boutique/', () => {
  it('serves index.html at /boutique/ without caching it', async () => {
    const res = await withStore().inject({ method: 'GET', url: '/boutique/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).toContain('<div id="root">');
  });

  it('redirects /boutique to /boutique/', async () => {
    const res = await withStore().inject({ method: 'GET', url: '/boutique' });
    expect(res.statusCode).toBe(301);
    expect(res.headers.location).toBe('/boutique/');
  });

  it('falls back to index.html for client routes, 404 for a missing file with an extension', async () => {
    const app = withStore();
    const spa = await app.inject({ method: 'GET', url: '/boutique/produit/42' });
    expect(spa.statusCode).toBe(200);
    expect(spa.body).toContain('<div id="root">');
    const missing = await app.inject({ method: 'GET', url: '/boutique/assets/nope.js' });
    expect(missing.statusCode).toBe(404);
  });

  it('serves hashed assets as immutable with the right type, and answers 304', async () => {
    const app = withStore();
    const res = await app.inject({ method: 'GET', url: '/boutique/assets/app-abc123.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const again = await app.inject({
      method: 'GET',
      url: '/boutique/assets/app-abc123.js',
      headers: { 'if-none-match': String(res.headers.etag) },
    });
    expect(again.statusCode).toBe(304);
    const svg = await app.inject({ method: 'GET', url: '/boutique/favicon.svg' });
    expect(svg.headers['content-type']).toBe('image/svg+xml');
    expect(svg.headers['cache-control']).toBe('public, max-age=3600');
  });

  it('generates config.json for the same origin when the build ships none', async () => {
    const res = await withStore().inject({ method: 'GET', url: '/boutique/config.json' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.json()).toEqual({ apiBaseUrl: '' });
    expect(res.json()).toEqual(DEFAULT_STORE_CONFIG);
  });

  it('refuses path traversal', async () => {
    const app = withStore();
    for (const url of [
      '/boutique/..%2f..%2fpackage.json',
      '/boutique/%2e%2e/%2e%2e/package.json',
      '/boutique/..%5c..%5cpackage.json',
      '/boutique/%00',
      '/boutique/%zz',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect([400, 404], url).toContain(res.statusCode);
      expect(res.body, url).not.toContain('"name"');
    }
  });

  it('answers 404 with a short French text when no store is installed', async () => {
    for (const app of [
      buildApp({ storeDir: null }),
      buildApp({ storeDir: fileURLToPath(new URL('./__fixtures__/absent/', import.meta.url)) }),
    ]) {
      for (const url of ['/boutique/', '/boutique', '/boutique/config.json', '/boutique/x']) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, url).toBe(404);
        expect(res.body).toBe(STORE_NOT_INSTALLED_TEXT);
        expect(res.headers['content-type']).toBe('text/plain; charset=utf-8');
      }
    }
  });

  it('does not touch the API routes', async () => {
    const res = await withStore().inject({ method: 'GET', url: '/health' });
    expect(res.json()).toEqual({ status: 'ok' });
  });
});

describe('store directory resolution and banner', () => {
  it('prefers the option, then KILO_STORE_DIR, then store/ next to dist and apps/store/dist', () => {
    expect(storeDirCandidates('/a', { KILO_STORE_DIR: '/b' })).toEqual(['/a']);
    expect(storeDirCandidates(undefined, { KILO_STORE_DIR: '/b' })).toEqual(['/b']);
    expect(storeDirCandidates(null, { KILO_STORE_DIR: '/b' })).toEqual([]);
    const dflt = storeDirCandidates(undefined, {});
    expect(dflt).toHaveLength(2);
    expect(dflt[1]).toMatch(/apps\/store\/dist$/);
    expect(findStoreDir([FIXTURE])).toBeDefined();
    expect(findStoreDir(['/nonexistent-kilo-store'])).toBeUndefined();
  });

  it('never throws when the module URL is not a file: URL (jsdom, bundlers)', () => {
    expect(storeDirCandidates(undefined, {}, 'http://localhost/src/static-store.ts')).toEqual([]);
    expect(storeDirCandidates(undefined, {}, 'not a url')).toEqual([]);
    expect(storeDirCandidates(undefined, { KILO_STORE_DIR: '/b' }, 'http://x/')).toEqual(['/b']);
    const app = buildApp({});
    return app
      .inject({ method: 'GET', url: '/health' })
      .then((r) => expect(r.statusCode).toBe(200));
  });

  it('prints the LAN store URL only when a store is installed', () => {
    expect(storeUrlLines({ port: 3000, lanAddresses: ['192.168.1.20'], available: false })).toEqual(
      [],
    );
    const lines = storeUrlLines({ port: 3000, lanAddresses: ['192.168.1.20'], available: true });
    expect(lines).toContain('  http://192.168.1.20:3000/boutique/');
    const banner = setupModeBanner({
      port: 3000,
      token: 't',
      addresses: ['192.168.1.20', '100.64.0.2'],
      storeAvailable: true,
    });
    expect(banner).toContain('  http://192.168.1.20:3000/boutique/');
    expect(banner.join('\n')).not.toContain('100.64.0.2:3000/boutique');
    expect(
      setupModeBanner({ port: 3000, token: 't', addresses: ['192.168.1.20'] }).join('\n'),
    ).not.toContain('/boutique/');
  });
});
