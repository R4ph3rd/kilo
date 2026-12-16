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

test('CI sets only NSAllowsArbitraryLoads for iOS ATS, then asserts it', () => {
  // Comment lines are ignored so that a note in the workflow cannot satisfy a check.
  const ci = read('.github/workflows/ci.yml')
    .split('\n')
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n');
  const plistLines = ci.split('\n').filter((line) => line.includes('PlistBuddy'));
  const has = (re) => plistLines.some((line) => re.test(line));
  assert.ok(
    has(/Set :NSAppTransportSecurity:NSAllowsArbitraryLoads true/),
    'PlistBuddy Set of NSAllowsArbitraryLoads missing',
  );
  assert.ok(
    has(/Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true/),
    'PlistBuddy Add of NSAllowsArbitraryLoads missing',
  );
  assert.ok(has(/Print :NSAppTransportSecurity'?"?\s/), 'PlistBuddy Print of the ATS dict missing');
  assert.ok(
    has(/Print :NSAppTransportSecurity:NSAllowsArbitraryLoads/),
    'PlistBuddy Print of NSAllowsArbitraryLoads missing',
  );
  assert.ok(
    !ci.includes('NSAllowsLocalNetworking'),
    'NSAllowsLocalNetworking must not be set (iOS ignores NSAllowsArbitraryLoads when it is present)',
  );
  assert.match(
    ci,
    /"\$ATS" != "true" \][\s\S]*exit 1/,
    'job must fail when the ATS key is not true',
  );
});
