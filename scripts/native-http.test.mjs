import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('Tauri CSP connect-src allows http:', () => {
  const conf = JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json'));
  const csp = conf.app.security.csp;
  const connect = csp.split(';').find((d) => d.trim().startsWith('connect-src'));
  assert.ok(connect, 'connect-src present');
  assert.ok(connect.trim().split(/\s+/).includes('http:'), 'connect-src lacks http:');
  assert.ok(!csp.includes('unsafe-eval'));
});

test('Capacitor allows cleartext http on Android', () => {
  const cfg = read('apps/desktop/capacitor.config.ts');
  assert.match(cfg, /cleartext:\s*true/);
  assert.match(cfg, /androidScheme:\s*'http'/);
});

test('CI sets the iOS ATS keys', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /NSAppTransportSecurity/);
  assert.match(ci, /NSAllowsArbitraryLoads/);
  assert.match(ci, /NSAllowsLocalNetworking/);
  assert.match(ci, /PlistBuddy/);
});
