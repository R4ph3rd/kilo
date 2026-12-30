import { access, chmod, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/** `kilo-server.json`. Never holds the PostgreSQL administrator password. Unencrypted, mode 0600 (M5-2). */
export interface ServerConfig {
  version: 1;
  databaseUrl: string;
  migrationDatabaseUrl?: string;
  adminToken?: string;
  storeId?: string;
  port?: number;
  /** Extra CORS origins (the app shells are always allowed). */
  allowedOrigins?: string[];
}

/** `KILO_CONFIG`, else `kilo-server.json` in the server package directory. */
export function configPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.KILO_CONFIG ?? fileURLToPath(new URL('../kilo-server.json', import.meta.url));
}

/** The file holds database passwords and the admin token: the message never quotes it. */
export class ConfigSyntaxError extends Error {
  constructor(path: string) {
    super(`${path} : JSON invalide dans le fichier de configuration. Corrigez-le.`);
    this.name = 'ConfigSyntaxError';
  }
}

export function parseConfig(raw: unknown): ServerConfig {
  if (typeof raw !== 'object' || raw === null) throw new Error('config: not an object');
  const c = raw as Record<string, unknown>;
  if (c.version !== 1) throw new Error('config: unsupported version');
  if (typeof c.databaseUrl !== 'string' || c.databaseUrl.length === 0) {
    throw new Error('config: databaseUrl is required');
  }
  const str = (k: string): string | undefined => {
    const v = c[k];
    if (v === undefined) return undefined;
    if (typeof v !== 'string') throw new Error(`config: ${k} must be a string`);
    return v;
  };
  const port = c.port;
  if (
    port !== undefined &&
    (!Number.isInteger(port) || (port as number) < 1 || (port as number) > 65535)
  ) {
    throw new Error('config: invalid port');
  }
  const out: ServerConfig = { version: 1, databaseUrl: c.databaseUrl };
  const m = str('migrationDatabaseUrl');
  if (m) out.migrationDatabaseUrl = m;
  const a = str('adminToken');
  if (a) out.adminToken = a;
  const s = str('storeId');
  if (s) out.storeId = s;
  if (port !== undefined) out.port = port as number;
  const ao = c.allowedOrigins;
  if (ao !== undefined) {
    if (!Array.isArray(ao) || ao.some((x) => typeof x !== 'string')) {
      throw new Error('config: allowedOrigins must be an array of strings');
    }
    if (ao.length > 0) out.allowedOrigins = ao as string[];
  }
  return out;
}

/** Undefined when the file does not exist; throws when it exists but is invalid. */
export async function readConfig(path: string): Promise<ServerConfig | undefined> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ConfigSyntaxError(path);
  }
  return parseConfig(raw);
}

/** Atomic write (temp file then rename), owner-only permissions. */
export async function writeConfig(path: string, config: ServerConfig): Promise<void> {
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await chmod(tmp, 0o600);
  await rename(tmp, path);
}

export interface DatabaseSettings {
  /** Application role connection (append-only), undefined in setup mode. */
  appUrl: string | undefined;
  /** Owner connection (migrations, backup, restore): owner URL, else the application URL. */
  ownerUrl: string | undefined;
}

/**
 * Env first, then the config file. When `KILO_DATABASE_URL` is set in the environment the file's
 * `migrationDatabaseUrl` is ignored (it belongs to the file's own `databaseUrl`).
 */
export function resolveDatabaseSettings(
  env: Record<string, string | undefined>,
  file: ServerConfig | undefined,
): DatabaseSettings {
  const appUrl = env.KILO_DATABASE_URL ?? file?.databaseUrl;
  const ownerSetting =
    env.KILO_DATABASE_URL !== undefined
      ? env.KILO_MIGRATION_DATABASE_URL
      : (env.KILO_MIGRATION_DATABASE_URL ?? file?.migrationDatabaseUrl);
  return { appUrl, ownerUrl: ownerSetting ?? appUrl };
}

/** `YYYYMMDD_HHMM` in the computer's local time (same convention as the installer archives). */
export function archiveStamp(now: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}`;
}

/**
 * K-PLT-124: archives the config file by renaming it to `<path>.archive-<YYYYMMDD_HHMM>` (never
 * deletes it, invariant 10). A name already taken (second reset in the same minute) gets `-2`,
 * `-3`... so no archive is ever overwritten. Returns the archive path, undefined when there is
 * no config file.
 */
export async function archiveConfig(
  path: string,
  now: Date = new Date(),
): Promise<string | undefined> {
  const exists = async (p: string): Promise<boolean> =>
    access(p).then(
      () => true,
      () => false,
    );
  if (!(await exists(path))) return undefined;
  const base = `${path}.archive-${archiveStamp(now)}`;
  let target = base;
  for (let n = 2; await exists(target); n += 1) target = `${base}-${n}`;
  await rename(path, target);
  return target;
}
