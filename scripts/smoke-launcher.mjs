#!/usr/bin/env node
// Smoke test of the bundled node + server pair of the launcher (K-PLT-103).
// Usage: node scripts/smoke-launcher.mjs <resources dir> [timeout seconds, default 30]
// Runs <resources>/node/node(.exe) on server/dist/main.js --launcher with a temp KILO_CONFIG and
// waits for a `KILO_LAUNCHER {"type":"status"` line, then stops the process. The line is not
// printed (it holds a one-time setup token).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { clearTimeout, setTimeout } from 'node:timers';
import { join, resolve } from 'node:path';

const [dirArg, timeoutArg] = process.argv.slice(2);
if (!dirArg) {
  process.stderr.write('Usage: node scripts/smoke-launcher.mjs <resources dir> [seconds]\n');
  process.exit(2);
}
const res = resolve(dirArg);
const nodeBin = join(res, 'node', process.platform === 'win32' ? 'node.exe' : 'node');
const serverDir = join(res, 'server');
for (const p of [nodeBin, join(serverDir, 'dist', 'main.js')]) {
  if (!existsSync(p)) {
    process.stderr.write(`missing ${p}\n`);
    process.exit(1);
  }
}
const timeoutMs = Number(timeoutArg ?? 30) * 1000;

const port = await new Promise((ok, ko) => {
  const s = createServer();
  s.once('error', ko);
  s.listen(0, '127.0.0.1', () => {
    const { port: p } = s.address();
    s.close(() => ok(p));
  });
});
const scratch = mkdtempSync(join(tmpdir(), 'kilo-launcher-smoke-'));
const env = { ...process.env, PORT: String(port), KILO_CONFIG: join(scratch, 'kilo-server.json') };
for (const k of ['KILO_DATABASE_URL', 'KILO_SOFTWARE_VERSION', 'KILO_ADMIN_TOKEN']) delete env[k];

const child = spawn(nodeBin, ['dist/main.js', '--launcher'], {
  cwd: serverDir,
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
let exited = false;
child.on('exit', () => {
  exited = true;
});

function stop() {
  if (exited) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else child.kill('SIGTERM');
}

const ok = await new Promise((done) => {
  const timer = setTimeout(() => done(false), timeoutMs);
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (c) => {
    buf += c;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    if (lines.some((l) => l.startsWith('KILO_LAUNCHER {"type":"status"'))) {
      clearTimeout(timer);
      done(true);
    }
  });
  child.on('exit', () => {
    clearTimeout(timer);
    done(false);
  });
});
stop();
rmSync(scratch, { recursive: true, force: true });
if (!ok) {
  process.stderr.write(`no KILO_LAUNCHER status line within ${timeoutMs / 1000}s\n`);
  process.exit(1);
}
process.stdout.write('launcher smoke ok\n');
// The status stream is open: exit explicitly.
process.exit(0);
