#!/usr/bin/env node
// Compiles and runs the unit tests of the std-only Rust modules of the two Tauri apps with plain
// `rustc --test`, their `cfg(windows)` branches included when run on Windows (K-PLT-162).
// `cargo test` cannot do this on Windows: the lib test binary needs a common-controls manifest,
// which collides with the one tauri-build embeds (CVT1100). lib.rs is compiled by `tauri build`.
// Usage: node scripts/rust-module-tests.mjs   (needs rustc on PATH)

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');

// A module listed here may use the standard library only. A new one must be added by hand.
export const MODULES = [
  'apps/server-launcher/src-tauri/src/embedded.rs',
  'apps/server-launcher/src-tauri/src/autostart.rs',
  'apps/server-launcher/src-tauri/src/instance.rs',
  'apps/desktop/src-tauri/src/local_server.rs',
  'apps/desktop/src-tauri/src/mdns.rs',
  'apps/desktop/src-tauri/src/update.rs',
];

function main() {
  const dir = mkdtempSync(join(tmpdir(), 'kilo-rust-tests-'));
  // embedded.rs runs Node: this one, unless the caller chose another.
  const env = { KILO_E2E_NODE: process.execPath, ...process.env };
  const failed = [];
  const run = (command, args, options) => {
    const result = spawnSync(command, args, { env, encoding: 'utf8', ...options });
    if (result.error) console.error(`${command}: ${result.error.message}`);
    return result;
  };
  try {
    for (const [index, module] of MODULES.entries()) {
      console.log(`\n== ${module}`);
      const binary = join(dir, `test-${index}${process.platform === 'win32' ? '.exe' : ''}`);
      const built = run(
        'rustc',
        ['--edition', '2021', '--test', '-o', binary, join(ROOT, module)],
        { stdio: 'inherit' },
      );
      if (built.status !== 0) {
        failed.push(`${module} (compile)`);
        continue;
      }
      const tested = run(binary, [], { cwd: dir });
      process.stdout.write(tested.stdout ?? '');
      process.stderr.write(tested.stderr ?? '');
      if (tested.status !== 0) failed.push(`${module} (exit ${tested.status ?? tested.signal})`);
      // A module whose tests vanished would otherwise pass.
      else if (/^running 0 tests$/m.test(tested.stdout)) failed.push(`${module} (no test)`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (failed.length) {
    console.error(`\nRust module tests failed:\n${failed.map((f) => `- ${f}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`\nRust module tests passed: ${MODULES.length} modules.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
