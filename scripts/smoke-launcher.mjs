#!/usr/bin/env node
// Smoke test of the bundled node + server pair of the launcher (K-PLT-103).
// Usage: node scripts/smoke-launcher.mjs <resources dir> [timeout seconds, default 30]
// Runs <resources>/node/node(.exe) on server/dist/main.js --launcher with a temp KILO_CONFIG and
// waits for a `KILO_LAUNCHER {"type":"status"` line, then writes `stop` on stdin (K-PLT-110/113: sets KILO_LAUNCHER_STDIN=1 like the launcher; the
// server also stops on stdin EOF, so stdin must stay a pipe) and requires exit code 0 within 10 s
// (otherwise the process is killed and the smoke fails). The line is not printed (it holds a
// one-time setup token).
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
// K-PLT-158: the same pair with an embedded PostgreSQL, when the binaries are there. `pg_ctl`
// rather than `postgres`: CI runners are administrators on Windows.
const pgBin = process.env.KILO_PG_BIN ?? join(res, 'postgres', 'bin');
const pgExe = (name) => join(pgBin, process.platform === 'win32' ? `${name}.exe` : name);
if (existsSync(pgExe('postgres'))) await embeddedSmoke();

async function embeddedSmoke() {
  const dir = mkdtempSync(join(tmpdir(), 'kilo-embedded-smoke-'));
  const pgdata = join(dir, 'pgdata');
  const password = randomBytes(16).toString('hex');
  writeFileSync(join(dir, 'pw'), `${password}\n`, { mode: 0o600 });
  const run = (name, args, stdio = ['ignore', 'ignore', 'inherit']) => {
    const { status } = spawnSync(pgExe(name), args, { stdio });
    if (status !== 0) throw new Error(`${name} exited with code ${status}`);
  };
  const freePort = () =>
    new Promise((done, fail) => {
      const s = createServer();
      s.once('error', fail);
      s.listen(0, '127.0.0.1', () => {
        const { port: p } = s.address();
        s.close(() => done(p));
      });
    });
  const pgPort = await freePort();
  const httpPort = await freePort();
  run('initdb', [
    ...['-D', pgdata, '-U', 'kilo_superuser', '--auth=scram-sha-256'],
    ...[`--pwfile=${join(dir, 'pw')}`, '-E', 'UTF8', '--locale=C'],
  ]);
  const options = `-p ${pgPort} -c listen_addresses=127.0.0.1 -c unix_socket_directories=`;
  // 'ignore': on Windows the started server would keep a pipe open.
  run('pg_ctl', ['start', '-D', pgdata, '-l', join(dir, 'pg.log'), '-w', '-o', options], 'ignore');
  let server;
  try {
    const childEnv = {
      ...env,
      PORT: String(httpPort),
      KILO_CONFIG: join(dir, 'kilo-server.json'),
      KILO_DATA_DIR: dir,
      KILO_MDNS: '0',
      KILO_EMBEDDED_SUPERUSER_URL: `postgres://kilo_superuser:${password}@127.0.0.1:${pgPort}/postgres`,
    };
    server = spawn(nodeBin, ['dist/main.js', '--launcher', '--embedded-db'], {
      cwd: serverDir,
      env: childEnv,
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const done = new Promise((ok) => server.on('exit', (code) => ok(code)));
    await new Promise((ok, ko) => {
      const timer = setTimeout(() => ko(new Error('no status line (embedded)')), timeoutMs);
      let buf = '';
      server.stdout.setEncoding('utf8');
      server.stdout.on('data', (c) => {
        buf += c;
        if (/^KILO_LAUNCHER \{"type":"status".*\n/m.test(buf)) {
          clearTimeout(timer);
          ok();
        }
      });
      server.on('exit', (code) => {
        clearTimeout(timer);
        ko(new Error(`embedded server exited with code ${code}`));
      });
    });
    const get = async (path) => {
      const answer = await globalThis.fetch(`http://127.0.0.1:${httpPort}${path}`);
      if (!answer.ok) throw new Error(`${path}: HTTP ${answer.status}`);
      return answer.json();
    };
    await get('/health');
    if ((await get('/setup/status')).configured !== true) throw new Error('not configured');
    server.stdin.write('stop\n');
    const code = await Promise.race([
      done,
      new Promise((d) => setTimeout(() => d('timeout'), 10_000)),
    ]);
    if (code !== 0) throw new Error(`embedded server stop: ${code}`);
  } finally {
    server?.kill();
    run('pg_ctl', ['stop', '-D', pgdata, '-m', 'fast'], 'ignore');
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  process.stdout.write('embedded database smoke ok\n');
}

process.stdout.write('launcher smoke ok\n');
// The status stream is open: exit explicitly.
process.exit(0);
