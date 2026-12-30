import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app';
import {
  STORYBOOK_NOT_INSTALLED_TEXT,
  STORYBOOK_SWITCH_MESSAGE,
  parseStorybookSwitch,
  storybookDirCandidates,
} from './static-storybook';

const FIXTURE = fileURLToPath(new URL('./__fixtures__/storybook/', import.meta.url));
const STORE = fileURLToPath(new URL('./__fixtures__/store/', import.meta.url));
const withStorybook = () => buildApp({ storybookDir: FIXTURE, storeDir: STORE });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Storybook at /storybook/', () => {
  it('serves the manager, the preview frame and the story index, always revalidated', async () => {
    const app = withStorybook();
    for (const [url, type] of [
      ['/storybook/', 'text/html; charset=utf-8'],
      ['/storybook/?path=/story/actions-button--primary', 'text/html; charset=utf-8'],
      ['/storybook/iframe.html?id=actions-button--primary', 'text/html; charset=utf-8'],
      ['/storybook/index.json', 'application/json; charset=utf-8'],
      ['/storybook/sb-manager/runtime.js', 'text/javascript; charset=utf-8'],
    ] as const) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(200);
      expect(res.headers['content-type'], url).toBe(type);
      expect(res.headers['cache-control'], url).toBe('no-cache');
      expect(res.headers['x-content-type-options'], url).toBe('nosniff');
      // No CSP: Storybook needs inline scripts and eval.
      expect(res.headers['content-security-policy'], url).toBeUndefined();
    }
    const frame = await app.inject({ method: 'GET', url: '/storybook/iframe.html' });
    expect(frame.body).toContain('<div id="storybook-root">');
  });

  it('serves hashed assets as immutable and answers 304', async () => {
    const app = withStorybook();
    const url = '/storybook/assets/iframe-abc123.js';
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const again = await app.inject({
      method: 'GET',
      url,
      headers: { 'if-none-match': String(res.headers.etag) },
    });
    expect(again.statusCode).toBe(304);
  });

  it('redirects /storybook, 404s a missing file and refuses path traversal', async () => {
    const app = withStorybook();
    const bare = await app.inject({ method: 'GET', url: '/storybook' });
    expect(bare.statusCode).toBe(301);
    expect(bare.headers.location).toBe('/storybook/');
    for (const url of [
      '/storybook/assets/nope.js',
      '/storybook/..%2fstore%2findex.html',
      '/storybook/..%5cstore%5cindex.html',
      '/storybook/%00',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect([400, 404], url).toContain(res.statusCode);
    }
  });

  it('generates no config.json', async () => {
    const res = await withStorybook().inject({ method: 'GET', url: '/storybook/config.json' });
    expect(res.statusCode).toBe(404);
  });

  it('answers 404 when the build is absent, leaving the store and the API alone', async () => {
    for (const app of [
      buildApp({ storybookDir: null, storeDir: STORE }),
      buildApp({
        storybookDir: fileURLToPath(new URL('./__fixtures__/absent/', import.meta.url)),
        storeDir: STORE,
      }),
      buildApp({ storybookDir: FIXTURE, storybook: false, storeDir: STORE }),
    ]) {
      for (const url of ['/storybook/', '/storybook', '/storybook/iframe.html']) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, url).toBe(404);
        expect(res.body).toBe(STORYBOOK_NOT_INSTALLED_TEXT);
      }
      expect((await app.inject({ method: 'GET', url: '/boutique/' })).statusCode).toBe(200);
      expect((await app.inject({ method: 'GET', url: '/health' })).json()).toEqual({
        status: 'ok',
      });
    }
  });

  it('is served in hosted mode and opens no CORS access', async () => {
    const app = buildApp({ storybookDir: FIXTURE, hosted: true });
    const res = await app.inject({
      method: 'GET',
      url: '/storybook/',
      headers: { origin: 'https://elsewhere.example' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('is hidden by KILO_STORYBOOK=0', async () => {
    vi.stubEnv('KILO_STORYBOOK', '0');
    const res = await withStorybook().inject({ method: 'GET', url: '/storybook/' });
    expect(res.statusCode).toBe(404);
  });

  it('takes its directory from KILO_STORYBOOK_DIR', async () => {
    vi.stubEnv('KILO_STORYBOOK_DIR', FIXTURE);
    const res = await buildApp().inject({ method: 'GET', url: '/storybook/iframe.html' });
    expect(res.statusCode).toBe(200);
  });
});

describe('Storybook switch and directory resolution', () => {
  it('turns KILO_STORYBOOK on, also when unset or empty', () => {
    for (const v of [undefined, '', '  ', '1', 'true', 'on', 'oui', 'yes', ' TRUE ', '\tOui\n']) {
      expect(parseStorybookSwitch(v), String(v)).toBe(true);
    }
  });

  it('turns KILO_STORYBOOK off', () => {
    for (const v of ['0', 'false', 'off', 'non', 'no', ' OFF ', 'Non\n']) {
      expect(parseStorybookSwitch(v), v).toBe(false);
    }
  });

  it('rejects any other KILO_STORYBOOK value with the French message', () => {
    for (const v of ['2', 'vrai', 'enabled', 'o', 'on off']) {
      expect(() => parseStorybookSwitch(v), v).toThrow(STORYBOOK_SWITCH_MESSAGE);
    }
    expect(STORYBOOK_SWITCH_MESSAGE).toContain('KILO_STORYBOOK');
    expect(STORYBOOK_SWITCH_MESSAGE).toContain('1, true, on, oui, yes');
    expect(STORYBOOK_SWITCH_MESSAGE).toContain('0, false, off, non, no');
    expect(STORYBOOK_SWITCH_MESSAGE).not.toContain('\n');
  });

  it('prefers the option, then KILO_STORYBOOK_DIR, then the package and the dev build', () => {
    expect(storybookDirCandidates('/a', { KILO_STORYBOOK_DIR: '/b' })).toEqual(['/a']);
    expect(storybookDirCandidates(undefined, { KILO_STORYBOOK_DIR: '/b' })).toEqual(['/b']);
    expect(storybookDirCandidates(null, { KILO_STORYBOOK_DIR: '/b' })).toEqual([]);
    const dflt = storybookDirCandidates(undefined, {});
    expect(dflt).toHaveLength(2);
    expect(dflt[0]).toMatch(/apps\/server\/storybook$/);
    expect(dflt[1]).toMatch(/apps\/desktop\/dist\/storybook$/);
    expect(storybookDirCandidates(undefined, {}, 'http://localhost/x.ts')).toEqual([]);
  });
});
