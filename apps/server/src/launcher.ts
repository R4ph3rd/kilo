import { networkInterfaces } from 'node:os';
import { fstatSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { isLanHost, type BackupStatus } from '@kilo/core';

/** Prefix of every machine-readable line, so the launcher can filter it from other logs. */
export const LAUNCHER_PREFIX = 'KILO_LAUNCHER ';

export interface LauncherStatus {
  type: 'status';
  version: string;
  state: 'setup' | 'running';
  port: number;
  localUrl: string;
  lanUrls: string[];
  otherAddresses: string[];
  setupToken: string | null;
  configPath: string;
  /** K-PLT-166: present in embedded-database mode only. */
  backup?: BackupStatus;
}

export interface LauncherError {
  type: 'error';
  message: string;
  code: string | null;
}

export type LauncherMessage = LauncherStatus | LauncherError;

/** `--launcher` flag or `KILO_LAUNCHER=1` (also `true`). Pure. */
export function isLauncherMode(argv: string[], env: NodeJS.ProcessEnv): boolean {
  return argv.includes('--launcher') || env.KILO_LAUNCHER === '1' || env.KILO_LAUNCHER === 'true';
}

/** Non-internal IPv4 addresses of this computer. */
export function localAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

export interface StatusInput {
  version: string;
  port: number;
  configured: boolean;
  token: string | undefined;
  addresses: string[];
  configPath: string;
  backup?: BackupStatus;
}

/**
 * Pure. Store-LAN addresses (isLanHost) become usable http URLs; the others (CGNAT, Tailscale,
 * public) are listed apart since plain http to them is refused. The token is only present in
 * setup mode.
 */
export function buildStatus(i: StatusInput): LauncherStatus {
  const state = i.configured ? 'running' : 'setup';
  return {
    type: 'status',
    version: i.version,
    state,
    port: i.port,
    localUrl: `http://localhost:${i.port}`,
    lanUrls: i.addresses.filter((a) => isLanHost(a)).map((a) => `http://${a}:${i.port}`),
    otherAddresses: i.addresses.filter((a) => !isLanHost(a)),
    setupToken: state === 'setup' ? (i.token ?? null) : null,
    configPath: i.configPath,
    ...(i.backup ? { backup: i.backup } : {}),
  };
}

export function formatLauncherLine(m: LauncherMessage): string {
  return `${LAUNCHER_PREFIX}${JSON.stringify(m)}`;
}

/**
 * Structured code of a startup error: a Node errno (`ECONNREFUSED`), a PostgreSQL SQLSTATE
 * (`3D000` database missing, `28P01` bad password) or, for an AggregateError (localhost resolves to
 * IPv4 and IPv6), the first code of its members. Also looks at `cause`. Null when none.
 */
export function errorCode(err: unknown, depth = 0): string | null {
  if (typeof err !== 'object' || err === null || depth > 3) return null;
  const e = err as { code?: unknown; errors?: unknown; cause?: unknown };
  if (typeof e.code === 'string' && e.code.length > 0) return e.code;
  if (Array.isArray(e.errors)) {
    for (const inner of e.errors) {
      const c = errorCode(inner, depth + 1);
      if (c) return c;
    }
  }
  return errorCode(e.cause, depth + 1);
}

export function errorMessage(err: unknown): LauncherError {
  return {
    type: 'error',
    message: err instanceof Error ? err.message : String(err),
    code: errorCode(err),
  };
}

/** K-PLT-124: `--reset-config` archives the config file at startup (setup mode follows). */
export function hasResetConfigFlag(argv: string[]): boolean {
  return argv.includes('--reset-config');
}

/** Writes launcher lines; status lines are only repeated when something changed. */
export class LauncherReporter {
  private last: string | undefined;
  constructor(private readonly write: (line: string) => void = (l) => console.log(l)) {}
  status(s: LauncherStatus): void {
    const line = formatLauncherLine(s);
    if (line === this.last) return;
    this.last = line;
    this.write(line);
  }
  error(err: unknown): void {
    this.write(formatLauncherLine(errorMessage(err)));
  }
}

/**
 * Graceful stop channel of the launcher (K-PLT-110): the launcher writes `stop\n` on our stdin
 * (no POSIX signal needed, so it behaves the same on Windows and macOS). A `stop` line or the end
 * of stdin (launcher gone) calls `onStop`, once, with the reason (`stop` or `eof`). Other lines are ignored.
 */
export function watchStopRequests(
  input: Readable,
  onStop: (reason: 'stop' | 'eof') => void,
): () => void {
  let done = false;
  const stop = (reason: 'stop' | 'eof'): void => {
    if (done) return;
    done = true;
    onStop(reason);
  };
  const rl = createInterface({ input });
  rl.on('line', (line) => {
    if (line.trim().toLowerCase() === 'stop') stop('stop');
  });
  rl.on('close', () => stop('eof'));
  return () => rl.close();
}

/**
 * R2-F1: the stdin stop channel only exists when stdin is a pipe (FIFO, or a socket pair, which
 * is what Node uses for a `pipe` stdio) open at start, i.e. controlled by a launcher. /dev/null,
 * a TTY, a file or a closed stdin (service manager, container) never stop the server.
 */
export function isControlPipe(fd = 0): boolean {
  try {
    const st = fstatSync(fd);
    return st.isFIFO() || st.isSocket();
  } catch {
    return false;
  }
}

/** Env var set by the launcher when it spawns the server with a piped stdin (K-PLT-113). */
export const LAUNCHER_STDIN_ENV = 'KILO_LAUNCHER_STDIN';

/**
 * K-PLT-113: the stdin stop channel is on when the launcher says so explicitly
 * (`KILO_LAUNCHER_STDIN=1`, platform independent: fstat does not reliably report a FIFO or socket
 * for a Windows pipe) or when stdin is detected as a control pipe. With neither, a closed stdin
 * never stops the server (R2-F1).
 */
export function hasStdinStopChannel(env: NodeJS.ProcessEnv, fd = 0): boolean {
  return env[LAUNCHER_STDIN_ENV] === '1' || isControlPipe(fd);
}
