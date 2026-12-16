import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { pushFilterErrors } from './check-workflows.mjs';

test('push with only tags-ignore is rejected', () => {
  const wf = { on: { push: { 'tags-ignore': ['v*'] } } };
  assert.equal(pushFilterErrors('ci.yml', wf).length, 1);
});

test('push with only tags is rejected (YAML 1.1 true key too)', () => {
  assert.equal(pushFilterErrors('x.yml', { true: { push: { tags: ['v*'] } } }).length, 1);
});

test('release.yml may be tag-only', () => {
  assert.deepEqual(pushFilterErrors('/w/release.yml', { on: { push: { tags: ['v*'] } } }), []);
});

test('push with branches, or no filter, or list form passes', () => {
  assert.deepEqual(pushFilterErrors('a', { on: { push: { branches: ['**'] } } }), []);
  assert.deepEqual(
    pushFilterErrors('a', { on: { push: { branches: ['main'], tags: ['v*'] } } }),
    [],
  );
  assert.deepEqual(pushFilterErrors('a', { on: { push: null } }), []);
  assert.deepEqual(pushFilterErrors('a', { on: ['push'] }), []);
});

test('the repository workflows pass', () => {
  const r = spawnSync(
    process.execPath,
    [fileURLToPath(import.meta.url).replace('.test.mjs', '.mjs')],
    {
      encoding: 'utf8',
    },
  );
  assert.equal(r.status, 0, r.stderr);
});
