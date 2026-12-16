import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { test } from 'node:test';
import { extractSection } from './release-notes.mjs';

const log = `# Changelog

## [0.2.0] - 2026-12-20

- Second
- More

### Fixed

- A fix

## [0.1.0] - 2026-12-01

- First
`;

test('extracts the requested section with its sub-headings, without the heading', () => {
  assert.equal(extractSection(log, '0.2.0'), '- Second\n- More\n\n### Fixed\n\n- A fix');
});

test('extracts the last section', () => {
  assert.equal(extractSection(log, '0.1.0'), '- First');
});

test('returns null for a missing version, and does not match prefixes', () => {
  assert.equal(extractSection(log, '0.3.0'), null);
  assert.equal(extractSection(log, '0.2'), null);
});

test('returns null for an empty section and handles CRLF', () => {
  assert.equal(extractSection('## [1.0.0]\n\n## [0.9.0]\n- x\n', '1.0.0'), null);
  assert.equal(extractSection('## [1.0.0]\r\n- x\r\n', '1.0.0'), '- x');
});

test('CLI prints the notes, accepts a leading v and fails on a missing section', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kilo-notes-'));
  try {
    const file = join(dir, 'CHANGELOG.md');
    writeFileSync(file, log);
    const script = join(import.meta.dirname, 'release-notes.mjs');
    const ok = spawnSync('node', [script, 'v0.1.0', file], { encoding: 'utf8' });
    assert.equal(ok.status, 0);
    assert.equal(ok.stdout, '- First\n');
    const missing = spawnSync('node', [script, '9.9.9', file], { encoding: 'utf8' });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /9\.9\.9/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
