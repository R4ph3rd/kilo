import assert from 'node:assert/strict';
import { test } from 'node:test';
import { injectBoot, normalizeBase } from './build-pages.mjs';

test('normalizeBase gives one leading and one trailing slash', () => {
  for (const raw of ['kilo', '/kilo', '/kilo/']) assert.equal(normalizeBase(raw), '/kilo/');
  assert.equal(normalizeBase('/'), '/');
});

test('injectBoot puts the boot script in the head, before the bundle', () => {
  const html = '<head><title>Kilo</title><script type="module" src="/a.js"></script></head>';
  const out = injectBoot(html, '/kilo/');
  assert.ok(out.indexOf('/kilo/pages-boot.js') < out.indexOf('/a.js'));
  assert.throws(() => injectBoot('<head></head>', '/kilo/'));
});
