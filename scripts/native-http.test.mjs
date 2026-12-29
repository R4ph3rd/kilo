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
});

// Parses a CSP string into a map of directive name -> source tokens.
function parseCsp(csp) {
  const directives = new Map();
  for (const raw of csp.split(';')) {
    const tokens = raw.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const [name, ...sources] = tokens;
    assert.ok(!directives.has(name), `duplicate CSP directive ${name}`);
    directives.set(name, sources);
  }
  return directives;
}

test('Tauri CSP is strict: no unsafe-eval, script-src is exactly self plus wasm-unsafe-eval', () => {
  const conf = JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json'));
  const directives = parseCsp(conf.app.security.csp);

  for (const [name, sources] of directives) {
    assert.ok(
      !sources.includes("'unsafe-eval'"),
      `CSP directive ${name} must not contain 'unsafe-eval'`,
    );
  }

  assert.deepEqual(
    directives.get('script-src'),
    ["'self'", "'wasm-unsafe-eval'"],
    'script-src must be exactly self and wasm-unsafe-eval (no unsafe-inline or remote host)',
  );
  assert.deepEqual(
    directives.get('default-src'),
    ["'self'"],
    'default-src must be exactly self',
  );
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
