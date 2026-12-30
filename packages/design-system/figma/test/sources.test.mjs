/* global process */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generatedDate } from '../lib/date.mjs';
import { sourcesFingerprint, untrackedInputs } from '../lib/sources.mjs';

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
const write = (root, path, text) => writeFileSync(join(root, path), text);
const git = (root, args, env) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.invalid',
      '-c',
      'commit.gpgsign=false',
    ].concat(args),
    { cwd: root, env: { ...process.env, ...env }, stdio: 'ignore' },
  );
/** A repository with everything committed, authored on `date`. */
function committed(files, date = '2030-01-02') {
  const root = repo(files);
  git(root, ['init', '-q']);
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'x'], { GIT_AUTHOR_DATE: `${date}T12:00:00` });
  return root;
}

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
    const root = committed({ 'package.json': '{}' });
    expect(() => sourcesFingerprint(root, INPUTS)).toThrow(/ENOENT/);
  });

  it('counts only the version of the root package.json (F5)', () => {
    const scripted = '{ "scripts": { "a": "b" }, "version": "1" }';
    expect(print({ ...FILES, 'package.json': scripted })).toBe(base);
    expect(print({ ...FILES, 'package.json': '{"version":"2"}' })).not.toBe(base);
  });

  it('lists tracked files only, and walks the directories without git (F4)', () => {
    const root = committed(FILES);
    expect(sourcesFingerprint(root, INPUTS)).toBe(base);
    write(root, 'src/notes.md', 'x');
    expect(sourcesFingerprint(root, INPUTS)).toBe(base);
    expect(untrackedInputs(root, INPUTS)).toEqual(['src/notes.md']);
    // An edit counts before it is committed, a new file once it is added.
    write(root, 'src/a.css', '.a{}');
    expect(sourcesFingerprint(root, INPUTS)).not.toBe(base);
    write(root, 'src/a.css', FILES['src/a.css']);
    git(root, ['add', 'src/notes.md']);
    expect(sourcesFingerprint(root, INPUTS)).not.toBe(base);
    expect(untrackedInputs(root, INPUTS)).toEqual([]);
    // A deletion that is not staged yet.
    rmSync(join(root, 'src/notes.md'));
    expect(sourcesFingerprint(root, INPUTS)).toBe(base);
    // No git directory: every file of the inputs.
    write(root, 'src/notes.md', 'x');
    rmSync(join(root, '.git'), { recursive: true });
    expect(sourcesFingerprint(root, INPUTS)).not.toBe(base);
    expect(untrackedInputs(root, INPUTS)).toEqual([]);
  });

  it('is written into the generated data', () => {
    const data = JSON.parse(readFileSync(resolve(import.meta.dirname, '../kilo-ds.json'), 'utf8'));
    expect(data.meta.sources).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('generatedDate (F9)', () => {
  const src = 'packages/design-system/src';
  const touch = (root, path, date) => {
    const at = new Date(`${date}T12:00:00`);
    utimesSync(join(root, path), at, at);
  };

  it('is the last input commit on a clean tree, whatever the file times are', () => {
    const root = committed({ [`${src}/a.css`]: 'a' });
    touch(root, `${src}/a.css`, '2040-05-05');
    expect(generatedDate(root)).toBe('2030-01-02');
  });

  it('is the day of a newer uncommitted change to a tracked input', () => {
    const root = committed({ [`${src}/a.css`]: 'a', [`${src}/b.css`]: 'b' });
    write(root, `${src}/a.css`, 'aa');
    touch(root, `${src}/a.css`, '2030-02-03');
    expect(generatedDate(root)).toBe('2030-02-03');
    // Never older than the history; untracked files and deletions do not count.
    touch(root, `${src}/a.css`, '2029-01-01');
    write(root, `${src}/new.css`, 'x');
    touch(root, `${src}/new.css`, '2040-05-05');
    rmSync(join(root, `${src}/b.css`));
    expect(generatedDate(root)).toBe('2030-01-02');
  });
});
