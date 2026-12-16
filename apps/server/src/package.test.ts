// K-PLT-072: builds the release folder outside the repository layout and runs it.
// Slow (tsc build + pnpm deploy + server boot): about 30-60 s, hence the 240 s timeout.
// Skipped, with a reason, when pnpm is not available.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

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
      expect(
        (JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as { version: string })
          .version,
      ).toBe(rootVersion);

      const port = await freePort();
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PORT: String(port),
        KILO_CONFIG: join(out, 'none.json'),
      };
      delete env.KILO_DATABASE_URL;
      delete env.KILO_SOFTWARE_VERSION;
      delete env.KILO_ADMIN_TOKEN;
      child = spawn('node', ['dist/main.js'], { cwd: pkg, env, stdio: 'ignore' });
      const health = await waitFor(`http://127.0.0.1:${port}/health`, child);
      expect(await health.json()).toEqual({ status: 'ok' });
      const status = (await (await fetch(`http://127.0.0.1:${port}/setup/status`)).json()) as {
        version: string;
      };
      expect(status.version).toBe(rootVersion);

      const verify = spawnSync('node', ['dist/verify-archive.js'], { cwd: pkg, env });
      expect(verify.status).toBe(2);
    },
  );
});
