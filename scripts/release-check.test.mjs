import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { changelogErrors, isPublished } from './release-check.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const log = (heading, body) => `# Journal

## [0.2.0]${heading}

${body}

## [0.1.0] - unreleased

- TODO (en cours)
`;

const good = log(
  ' - 2026-12-25 - Commandes',
  '- Commandes en ligne. Une commande en cours reste visible.',
);

test('a finished section passes, whatever the other sections contain', () => {
  assert.deepEqual(changelogErrors(good, '0.2.0'), []);
});

test('an Unreleased section above the version is ignored, and is not a releasable version', () => {
  const text = good.replace('## [0.2.0]', '## [Unreleased]\n\n- TODO (en cours)\n\n## [0.2.0]');
  assert.deepEqual(changelogErrors(text, '0.2.0'), []);
  assert.equal(changelogErrors(text, '0.3.0').length, 1);
});

test('placeholders in the heading or the body are refused', () => {
  for (const [text, label] of [
    [log(' - unreleased', '- Ready'), 'unreleased'],
    [log(' - Unreleased', '- Ready'), 'unreleased'],
    [log(' - 2026-12-25', '- Commandes en ligne (en cours)'), '(en cours)'],
    [log(' - 2026-12-25', '- TODO: notes'), 'TODO'],
    [log(' - unreleased', '- Ready').replace(/\n/g, '\r\n'), 'unreleased'],
  ]) {
    const errors = changelogErrors(text, '0.2.0');
    assert.equal(errors.length, 1, text);
    assert.ok(errors[0].includes(`"${label}"`), errors[0]);
  }
});

test('a missing section is refused', () => {
  assert.equal(changelogErrors(good, '9.9.9').length, 1);
});

test('publication state from gh', () => {
  assert.equal(isPublished({ status: 0, stderr: '' }), true);
  assert.equal(isPublished({ status: 1, stderr: 'gh: Not Found (HTTP 404)\n' }), false);
  assert.throws(() => isPublished({ status: 1, stderr: 'gh: Bad Gateway (HTTP 502)' }), /502/);
  assert.throws(() => isPublished({ error: new Error('ENOENT') }), /Cannot run gh/);
});

/** Runs the script with a fake `gh` first on the PATH. */
function run(changelog, gh) {
  const dir = mkdtempSync(join(tmpdir(), 'kilo-release-check-'));
  try {
    writeFileSync(join(dir, 'CHANGELOG.md'), changelog);
    writeFileSync(join(dir, 'gh'), `#!/bin/sh\n${gh}\n`);
    chmodSync(join(dir, 'gh'), 0o755);
    const script = join(here, 'release-check.mjs');
    return spawnSync(process.execPath, [script, '0.2.0', join(dir, 'CHANGELOG.md')], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const skip = process.platform === 'win32' && 'the fake gh is a shell script';
const notFound = 'echo "gh: Not Found (HTTP 404)" >&2; exit 1';

test('no published release (first run, leftover draft or failed publish) passes', { skip }, () => {
  const r = run(good, notFound);
  assert.equal(r.status, 0, r.stderr);
});

test('a published release is refused', { skip }, () => {
  const r = run(good, 'exit 0');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /v0\.2\.0 is already published/);
});

test('placeholder notes and an API failure are refused', { skip }, () => {
  assert.equal(run(log(' - unreleased', '- Ready'), notFound).status, 1);
  assert.equal(run(good, 'echo "gh: Bad credentials (HTTP 401)" >&2; exit 1').status, 1);
});

test('release.yml runs the check in the meta job, which every build needs', () => {
  const yml = readFileSync(join(here, '..', '.github', 'workflows', 'release.yml'), 'utf8');
  const meta = yml.slice(yml.indexOf('\n  meta:'), yml.indexOf('\n  ci:'));
  assert.match(meta, /if: github\.event_name == 'push' \|\| inputs\.publish/);
  assert.match(meta, /node scripts\/release-check\.mjs "\$VERSION"/);
});
