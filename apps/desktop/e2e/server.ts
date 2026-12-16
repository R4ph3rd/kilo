import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { BrowserContext } from '@playwright/test';

/**
 * A real Kilo server (apps/server/dist/main.js) for the M5 scenarios, started on a free port, and
 * the glue that lets the browser talk to it. Playwright runs from apps/desktop.
 */
const SERVER_DIR = resolve(process.cwd(), '../server');

export const ADMIN_URL = process.env['KILO_TEST_ADMIN_DATABASE_URL'];
export const TEST_URL = process.env['KILO_TEST_DATABASE_URL'];

/** Builds the server once per run; dist is git-ignored. */
export function buildServer() {
  execFileSync('pnpm', ['--filter', '@kilo/server', 'build'], { stdio: 'ignore' });
}

async function freePort(): Promise<number> {
  return new Promise((ok, fail) => {
    const s = createServer();
    s.once('error', fail);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });
}

export interface RunningServer {
  url: string;
  port: number;
  adminToken: string;
  output: () => string;
  stop: () => Promise<void>;
}

export async function startServer(
  env: Record<string, string | undefined> = {},
  opts: { adminToken?: string } = {},
): Promise<RunningServer> {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), 'kilo-e2e-'));
  const adminToken = opts.adminToken ?? `admin-${port}-${Date.now()}`;
  const child: ChildProcess = spawn(process.execPath, ['dist/main.js'], {
    cwd: SERVER_DIR,
    env: {
      PATH: process.env['PATH'],
      PORT: String(port),
      // A config path that never exists keeps the package's own kilo-server.json out of the run.
      KILO_CONFIG: join(dir, 'kilo-server.json'),
      ...(opts.adminToken === '' ? {} : { KILO_ADMIN_TOKEN: adminToken }),
      ...env,
    } as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout?.on('data', (d: Buffer) => (log += d.toString()));
  child.stderr?.on('data', (d: Buffer) => (log += d.toString()));
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error(`server exited early:\n${log}`);
    try {
      if ((await fetch(`${url}/health`)).ok) break;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error(`server did not start:\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    url,
    port,
    adminToken,
    output: () => log,
    stop: async () => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGTERM');
        const gone = new Promise((r) => child.once('exit', r));
        const timer = setTimeout(() => child.kill('SIGKILL'), 5_000);
        await gone;
        clearTimeout(timer);
      }
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** An admin pairing code for a (new) register of the store. */
export async function issuePairingCode(
  server: RunningServer,
  storeId: string,
  deviceId: string,
): Promise<string> {
  const res = await fetch(`${server.url}/admin/pairing-codes`, {
    method: 'POST',
    headers: { authorization: `Bearer ${server.adminToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ storeId, deviceId }),
  });
  if (!res.ok) throw new Error(`pairing code refused: ${res.status}`);
  return ((await res.json()) as { code: string }).code;
}

export interface ServerEvent {
  id: string;
  type: string;
  deviceId: string;
  payload: Record<string, unknown>;
}

/** The whole store log, read through a throw-away inspector device (the v1 pull route). */
export async function storeLog(server: RunningServer, storeId: string): Promise<ServerEvent[]> {
  const code = await issuePairingCode(server, storeId, `inspector-${Date.now()}`);
  const paired = await fetch(`${server.url}/pair`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const { token } = (await paired.json()) as { token: string };
  const out: ServerEvent[] = [];
  for (let after = 0; ;) {
    const res = await fetch(`${server.url}/v1/stores/${storeId}/events?after=${after}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const page = (await res.json()) as { events: ServerEvent[]; cursor: number; more: boolean };
    out.push(...page.events);
    after = page.cursor;
    if (!page.more) return out;
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-kilo-setup-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

/**
 * Lets the browser reach the real server. The server sends no CORS headers (it is meant to be
 * called from the desktop shell), so the page's cross-origin calls are forwarded to it unchanged
 * and only the CORS headers are added to the answer. `setReachable(false)` cuts the network.
 */
export async function exposeServer(context: BrowserContext, url: string) {
  const state = { reachable: true };
  await context.route(`${url}/**`, async (route) => {
    // Routed requests are answered before the offline emulation applies: cut them here too.
    if (!state.reachable) return route.abort('internetdisconnected');
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    const response = await route.fetch();
    return route.fulfill({ response, headers: { ...response.headers(), ...CORS } });
  });
  return {
    setReachable: async (reachable: boolean) => {
      state.reachable = reachable;
      await context.setOffline(!reachable);
    },
  };
}

/** Fresh PostgreSQL databases on the admin connection, dropped at the end. */
export function adminDatabases() {
  const created: string[] = [];
  const withDb = (name: string) => {
    const u = new URL(ADMIN_URL!);
    u.pathname = `/${name}`;
    return u.toString();
  };
  const psql = (sql: string) =>
    execFileSync('psql', [ADMIN_URL!, '-v', 'ON_ERROR_STOP=1', '-tA', '-c', sql], {
      encoding: 'utf8',
    });
  return {
    withDb,
    psql,
    create(name: string): string {
      psql(`CREATE DATABASE ${name}`);
      created.push(name);
      return withDb(name);
    },
    dropAll() {
      for (const n of created) psql(`DROP DATABASE IF EXISTS ${n} WITH (FORCE)`);
    },
  };
}
