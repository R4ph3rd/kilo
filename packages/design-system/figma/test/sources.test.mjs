import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sourcesFingerprint } from '../lib/sources.mjs';

const roots = [];
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

const INPUTS = ['package.json', 'src'];
const FILES = {
  'package.json': '{"version":"1"}\n',
  'src/a.css': '.a{\n  gap: 8px;\n}\n',
  'src/b/c.tsx': 'export const c = 1;\n',
};

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), 'kilo-sources-'));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}
const print = (files) => sourcesFingerprint(repo(files), INPUTS);

describe('sourcesFingerprint', () => {
  const base = print(FILES);

  it('is the same wherever the checkout is, with LF or CRLF line endings', () => {
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(print(FILES)).toBe(base);
    const crlf = Object.entries(FILES).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]);
    expect(print(Object.fromEntries(crlf))).toBe(base);
  });

  it('ignores tests, dot files and editor leftovers', () => {
    const more = { 'src/a.test.ts': 'x', 'src/.DS_Store': 'x', 'src/a.css~': 'x' };
    expect(print({ ...FILES, ...more })).toBe(base);
  });

  it('changes with a geometry-only edit, a new file and a rename', () => {
    expect(print({ ...FILES, 'src/a.css': '.a{\n  gap: 12px;\n}\n' })).not.toBe(base);
    expect(print({ ...FILES, 'src/d.css': '' })).not.toBe(base);
    const { 'src/a.css': css, ...rest } = FILES;
    expect(print({ ...rest, 'src/z.css': css })).not.toBe(base);
  });

  it('keeps the bytes of binary files', () => {
    expect(print({ ...FILES, 'src/f.woff2': 'a\0\r\n' })).not.toBe(
      print({ ...FILES, 'src/f.woff2': 'a\0\n' }),
    );
  });

  it('fails when an input is missing', () => {
    expect(() => print({ 'package.json': '{}' })).toThrow(/ENOENT/);
  });

  it('is written into the generated data', () => {
    const data = JSON.parse(readFileSync(resolve(import.meta.dirname, '../kilo-ds.json'), 'utf8'));
    expect(data.meta.sources).toMatch(/^[0-9a-f]{64}$/);
  });
});
