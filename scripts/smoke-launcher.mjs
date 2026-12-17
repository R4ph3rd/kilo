#!/usr/bin/env node
// Smoke test of the bundled node + server pair of the launcher (K-PLT-103).
// Usage: node scripts/smoke-launcher.mjs <resources dir> [timeout seconds, default 30]
// Runs <resources>/node/node(.exe) on server/dist/main.js --launcher with a temp KILO_CONFIG and
// waits for a `KILO_LAUNCHER {"type":"status"` line, then writes `stop` on stdin (K-PLT-110/113: sets KILO_LAUNCHER_STDIN=1 like the launcher; the
// server also stops on stdin EOF, so stdin must stay a pipe) and requires exit code 0 within 10 s
// (otherwise the process is killed and the smoke fails). The line is not printed (it holds a
// one-time setup token).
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
const env = {
  ...process.env,
  KILO_LAUNCHER_STDIN: '1',
  PORT: String(port),
  KILO_CONFIG: join(scratch, 'kilo-server.json'),
};
for (const k of ['KILO_DATABASE_URL', 'KILO_SOFTWARE_VERSION', 'KILO_ADMIN_TOKEN']) delete env[k];

const child = spawn(nodeBin, ['dist/main.js', '--launcher'], {
  cwd: serverDir,
  env,
  stdio: ['pipe', 'pipe', 'pipe'],
});
let exited = false;
let exitCode = null;
const exitPromise = new Promise((done) => {
  child.on('exit', (code) => {
    exited = true;
    exitCode = code;
    done();
  });
});
child.stdin.on('error', () => {});
// Diagnostics for a failure: last lines of stdout (never the status line, it holds the setup
// token) and stderr.
const outLines = [];
const errLines = [];
const keep = (list, chunk) => {
  list.push(...chunk.split(/\r?\n/).filter((l) => l.length > 0));
  if (list.length > 200) list.splice(0, list.length - 200);
};
child.stderr.setEncoding('utf8');
child.stderr.on('data', (c) => keep(errLines, c));
function diagnostics() {
  const out = outLines.filter((l) => !l.startsWith('KILO_LAUNCHER')).slice(-20);
  const err = errLines.slice(-20);
  process.stderr.write(
    `--- child stdout (last ${out.length}, status lines hidden) ---\n${out.join('\n')}\n` +
      `--- child stderr (last ${err.length}) ---\n${err.join('\n')}\n`,
  );
}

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
    keep(outLines, lines.join('\n'));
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
if (!ok) {
  stop();
  await Promise.race([exitPromise, new Promise((d) => setTimeout(d, 5000))]);
  rmSync(scratch, { recursive: true, force: true });
  process.stderr.write(`no KILO_LAUNCHER status line within ${timeoutMs / 1000}s\n`);
  diagnostics();
  process.exit(1);
}
child.stdin.write('stop\n');
let timer;
const graceful = await Promise.race([
  exitPromise.then(() => true),
  new Promise((d) => {
    timer = setTimeout(() => d(false), 10_000);
  }),
]);
clearTimeout(timer);
if (!graceful) stop();
rmSync(scratch, { recursive: true, force: true });
if (!graceful || exitCode !== 0) {
  process.stderr.write(
    graceful
      ? `launcher exited with code ${exitCode} after stop\n`
      : 'launcher did not exit within 10s after stop\n',
  );
  diagnostics();
  process.exit(1);
}
process.stdout.write('launcher smoke ok\n');
// The status stream is open: exit explicitly.
process.exit(0);
