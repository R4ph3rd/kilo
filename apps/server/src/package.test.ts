// K-PLT-072: builds the release folder outside the repository layout and runs it.
// Slow (tsc build + pnpm deploy + server boot): about 30-60 s, hence the 240 s timeout.
// Skipped, with a reason, when pnpm is not available.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { DEVICE_TOKENS_MESSAGE } from './auth';
import { HOSTED_MISSING_DATABASE_MESSAGE } from './hosted.js';
import { STORYBOOK_SWITCH_MESSAGE } from './static-storybook';

const win = process.platform === 'win32';
const pnpmOk = spawnSync('pnpm', ['--version'], { shell: win }).status === 0;
const serverDir = fileURLToPath(new URL('..', import.meta.url));
const rootVersion = (
  JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });
}

async function waitFor(url: string, child: ChildProcess): Promise<Response> {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`server exited with ${child.exitCode}`);
    try {
      return await fetch(url);
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('server did not answer');
}

// F4: the packager refuses a target folder holding the server secrets or a backup, before any
// build or deletion. No pnpm needed: the refusal happens first, so these run everywhere.
describe('packager refuses a folder with kept files (F4)', () => {
  const root = mkdtempSync(join(tmpdir(), 'kilo-pkg-keep-'));
  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each([
    ['kilo-server.json', { 'kilo-server.json': '{"version":1}' }],
    ['a backup (*.jsonl)', { 'sauvegarde-2026.jsonl': '{"format":"kilo-backup/1"}\n' }],
  ])('exits non-zero and deletes nothing when the folder holds %s', (_label, files) => {
    const out = mkdtempSync(join(root, 'out-'));
    const target = join(out, `kilo-server-${rootVersion}`);
    mkdirSync(target, { recursive: true });
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(join(target, name), content);
    }
    writeFileSync(join(target, 'start.sh'), 'keep me\n');
    const r = spawnSync('node', ['scripts/package.mjs', '--out', out], {
      cwd: serverDir,
      encoding: 'utf8',
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('Rien n');
    for (const [name, content] of Object.entries(files)) {
      expect(readFileSync(join(target, name), 'utf8')).toBe(content);
    }
    expect(readFileSync(join(target, 'start.sh'), 'utf8')).toBe('keep me\n');
    // Nothing was built: the staging folder is never created.
    expect(existsSync(join(out, `.staging-${rootVersion}`))).toBe(false);
  });
});

describe.skipIf(!pnpmOk)('packaged server (needs pnpm)', () => {
  const out = mkdtempSync(join(tmpdir(), 'kilo-pkg-'));
  let child: ChildProcess | undefined;
  afterAll(() => {
    child?.kill();
    rmSync(out, { recursive: true, force: true });
  });

  it(
    'builds, boots outside the repository and verifies archives',
    { timeout: 240_000 },
    async () => {
      const built = spawnSync('node', ['scripts/package.mjs', '--out', out], {
        cwd: serverDir,
        encoding: 'utf8',
      });
      expect(built.status, built.stdout + built.stderr).toBe(0);
      const pkg = join(out, `kilo-server-${rootVersion}`);
      for (const f of ['dist/main.js', 'migrations', 'README.txt', 'start.sh', 'start.cmd']) {
        expect(existsSync(join(pkg, f)), f).toBe(true);
      }
      // K-PLT-150: shipped when built, never a second copy inside the store.
      const storybookBuilt = existsSync(
        new URL('../../desktop/dist/storybook/index.html', import.meta.url),
      );
      expect(existsSync(join(pkg, 'storybook', 'index.html'))).toBe(storybookBuilt);
      expect(existsSync(join(pkg, 'store', 'storybook'))).toBe(false);
      const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as {
        version: string;
        dependencies: Record<string, string>;
      };
      expect(manifest.version).toBe(rootVersion);
      // F3: @kilo/core is bundled (vendor/ and node_modules/), never looked up in a registry.
      // K-PLT-145: declared as a local `file:` dependency so that `npm install` keeps it.
      expect(manifest.dependencies['@kilo/core']).toBe('file:./vendor/kilo-core');
      expect(existsSync(join(pkg, 'vendor', 'kilo-core', 'dist', 'index.js'))).toBe(true);
      expect(existsSync(join(pkg, 'package-lock.json'))).toBe(true);
      expect(existsSync(join(pkg, 'node_modules', '@kilo', 'core', 'package.json'))).toBe(true);

      // N2: README commands match each CLI's usage.
      const readme = readFileSync(join(pkg, 'README.txt'), 'utf8');
      expect(readme).toContain('node dist/verify-archive.js archive.jsonl');
      expect(readme).toMatch(/KILO_ADMIN_TOKEN=<jeton admin> node dist\/pair\.js --store /);
      expect(readme).toContain('node dist/backup.js sauvegarde.jsonl');
      expect(readme).toContain('node dist/restore.js sauvegarde.jsonl');
      for (const f of ['backup', 'restore', 'pair', 'verify-archive']) {
        expect(existsSync(join(pkg, 'dist', `${f}.js`)), f).toBe(true);
      }
      // N2: start.cmd keeps the window open when Node is missing or the server fails.
      const cmd = readFileSync(join(pkg, 'start.cmd'), 'utf8');
      expect(cmd.match(/^pause$/gm)?.length ?? 0).toBe(2);
      expect(cmd).toContain('where node');
      expect(cmd).toContain('if errorlevel 1 goto failed');

      const port = await freePort();
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PORT: String(port),
        KILO_CONFIG: join(out, 'none.json'),
      };
      delete env.KILO_DATABASE_URL;
      delete env.KILO_SOFTWARE_VERSION;
      delete env.KILO_ADMIN_TOKEN;
      delete env.KILO_STORYBOOK;
      delete env.KILO_STORYBOOK_DIR;
      child = spawn('node', ['dist/main.js'], { cwd: pkg, env, stdio: 'ignore' });
      const health = await waitFor(`http://127.0.0.1:${port}/health`, child);
      expect(await health.json()).toEqual({ status: 'ok' });
      const sb = await fetch(`http://127.0.0.1:${port}/storybook/`);
      expect(sb.status).toBe(storybookBuilt ? 200 : 404);
      const status = (await (await fetch(`http://127.0.0.1:${port}/setup/status`)).json()) as {
        version: string;
      };
      expect(status.version).toBe(rootVersion);

      const verify = spawnSync('node', ['dist/verify-archive.js'], { cwd: pkg, env });
      expect(verify.status).toBe(2);
      child.kill();

      // K-PLT-146: hosted mode without a database exits instead of opening setup mode.
      const hosted = spawnSync('node', ['dist/main.js'], {
        cwd: pkg,
        env: { ...env, PORT: String(await freePort()), KILO_HOSTED: '1' },
        encoding: 'utf8',
        timeout: 30_000,
      });
      expect(hosted.status).toBe(1);
      expect(hosted.stderr.trim()).toBe(HOSTED_MISSING_DATABASE_MESSAGE);
      expect(hosted.stdout).toBe('');

      // K-PLT-152: an unknown KILO_STORYBOOK value stops with one French line, no stack trace.
      const badSwitch = spawnSync('node', ['dist/main.js'], {
        cwd: pkg,
        env: { ...env, PORT: String(await freePort()), KILO_STORYBOOK: 'peut-etre' },
        encoding: 'utf8',
        timeout: 30_000,
      });
      expect(badSwitch.status).toBe(1);
      expect(badSwitch.stderr.trim()).toBe(STORYBOOK_SWITCH_MESSAGE);
      expect(badSwitch.stdout).toBe('');

      // K-PLT-153: same for the other variables checked at startup.
      const badRetention = spawnSync('node', ['dist/main.js'], {
        cwd: pkg,
        env: { ...env, PORT: String(await freePort()), KILO_PII_RETENTION_MONTHS: 'douze' },
        encoding: 'utf8',
        timeout: 30_000,
      });
      expect(badRetention.status).toBe(1);
      expect(badRetention.stderr.trim()).toMatch(/^KILO_PII_RETENTION_MONTHS : [^\n]+$/);
      expect(badRetention.stdout).toBe('');

      // K-PLT-159: an invalid KILO_DEVICE_TOKENS never reaches the log, not even in part.
      const tokenValue = 'zQ7xW9kJ2vB5;qZ8wY3mK6';
      const badTokens = spawnSync('node', ['dist/main.js'], {
        cwd: pkg,
        env: { ...env, PORT: String(await freePort()), KILO_DEVICE_TOKENS: tokenValue },
        encoding: 'utf8',
        timeout: 30_000,
      });
      expect(badTokens.status).toBe(1);
      expect(badTokens.stderr).toBe(`${DEVICE_TOKENS_MESSAGE}\n`);
      expect(badTokens.stdout).toBe('');
      for (let i = 0; i + 3 <= tokenValue.length; i++) {
        expect(badTokens.stderr).not.toContain(tokenValue.slice(i, i + 3));
      }

      // K-PLT-163: a bad or unreachable databaseUrl of the config file, one French line.
      const badConfig = join(out, 'bad-db.json');
      for (const [databaseUrl, expected] of [
        ['postgres://kilo:zQ7xW9kJ@127.0.0.1:1/kilo', /127\.0\.0\.1:1 \(code ECONNREFUSED\)/],
        ['postgres://kilo:zQ7x#W9kJ@localhost/kilo', /Adresse de base de données invalide/],
      ] as const) {
        writeFileSync(badConfig, JSON.stringify({ version: 1, databaseUrl }));
        const badDb = spawnSync('node', ['dist/main.js'], {
          cwd: pkg,
          env: { ...env, PORT: String(await freePort()), KILO_CONFIG: badConfig },
          encoding: 'utf8',
          timeout: 30_000,
        });
        expect(badDb.status).toBe(1);
        expect(badDb.stderr).toMatch(/^[^\n]+\n$/);
        expect(badDb.stderr).toMatch(expected);
        expect(badDb.stderr).toContain(`${badConfig} (databaseUrl)`);
        expect(badDb.stderr).not.toContain('zQ7x');
      }

      // K-PLT-100: launcher mode keeps the server as is and adds KILO_LAUNCHER status lines.
      const lport = await freePort();
      const lenv: NodeJS.ProcessEnv = { ...env, PORT: String(lport) };
      const launched = spawn('node', ['dist/main.js', '--launcher'], {
        cwd: pkg,
        env: lenv,
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      child = launched;
      let out1 = '';
      launched.stdout!.on('data', (d: Buffer) => (out1 += d.toString()));
      await waitFor(`http://127.0.0.1:${lport}/health`, launched);
      const statusLines = out1.split('\n').filter((l) => l.startsWith('KILO_LAUNCHER '));
      expect(statusLines).toHaveLength(1);
      const st = JSON.parse(statusLines[0]!.slice('KILO_LAUNCHER '.length)) as Record<
        string,
        unknown
      >;
      expect(st).toMatchObject({
        type: 'status',
        version: rootVersion,
        state: 'setup',
        port: lport,
        localUrl: `http://localhost:${lport}`,
        configPath: join(out, 'none.json'),
      });
      expect(typeof st.setupToken).toBe('string');
      // The token is only in the JSON line, never in plain text.
      expect(out1.split(st.setupToken as string).length - 1).toBe(1);
      // K-PLT-110: `stop` on stdin closes the server gracefully, exit code 0 (no signal involved).
      const exited = new Promise<number | null>((r) => launched.once('exit', (code) => r(code)));
      launched.stdin!.write('stop\n');
      expect(await exited).toBe(0);
      await expect(fetch(`http://127.0.0.1:${lport}/health`)).rejects.toThrow();

      // R2-F1: EOF on a stdin pipe stops with exit 0 and a log line saying why.
      const eport = await freePort();
      const eofChild = spawn('node', ['dist/main.js', '--launcher'], {
        cwd: pkg,
        env: { ...env, PORT: String(eport) },
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      child = eofChild;
      let outEof = '';
      eofChild.stdout!.on('data', (d: Buffer) => (outEof += d.toString()));
      await waitFor(`http://127.0.0.1:${eport}/health`, eofChild);
      const eofExit = new Promise<number | null>((r) => eofChild.once('exit', (code) => r(code)));
      eofChild.stdin!.end();
      expect(await eofExit).toBe(0);
      expect(outEof).toContain('launcher: stdin closed, stopping');

      // K-PLT-113: KILO_LAUNCHER_STDIN=1 with a piped stdin: `stop` exits 0.
      const vport = await freePort();
      const envChild = spawn('node', ['dist/main.js', '--launcher'], {
        cwd: pkg,
        env: { ...env, PORT: String(vport), KILO_LAUNCHER_STDIN: '1' },
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      child = envChild;
      await waitFor(`http://127.0.0.1:${vport}/health`, envChild);
      const envExit = new Promise<number | null>((r) => envChild.once('exit', (code) => r(code)));
      envChild.stdin!.write('stop\n');
      expect(await envExit).toBe(0);

      // R2-F1: stdin ignored (/dev/null) is not a stop request, the server keeps running.
      const nport = await freePort();
      const nullChild = spawn('node', ['dist/main.js', '--launcher'], {
        cwd: pkg,
        env: { ...env, PORT: String(nport) },
        stdio: ['ignore', 'ignore', 'ignore'],
      });
      child = nullChild;
      await waitFor(`http://127.0.0.1:${nport}/health`, nullChild);
      await new Promise((r) => setTimeout(r, 2000));
      expect(nullChild.exitCode).toBeNull();
      expect((await fetch(`http://127.0.0.1:${nport}/health`)).ok).toBe(true);
      nullChild.kill();

      // Busy port: error line with EADDRINUSE, non-zero exit.
      const holder = createServer();
      await new Promise<void>((r) => holder.listen(0, '0.0.0.0', r));
      const busy = (holder.address() as { port: number }).port;
      const failed = spawnSync('node', ['dist/main.js'], {
        cwd: pkg,
        env: { ...env, PORT: String(busy), KILO_LAUNCHER: '1' },
        encoding: 'utf8',
      });
      holder.close();
      expect(failed.status).not.toBe(0);
      const errLine = failed.stdout.split('\n').find((l) => l.startsWith('KILO_LAUNCHER '));
      expect(JSON.parse(errLine!.slice('KILO_LAUNCHER '.length))).toMatchObject({
        type: 'error',
        code: 'EADDRINUSE',
      });
    },
  );
});
