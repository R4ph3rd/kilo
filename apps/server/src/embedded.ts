// K-PLT-156: embedded-database mode (`--embedded-db` or `KILO_EMBEDDED_DB=1`). The launcher runs a
// local PostgreSQL and hands us its superuser URL; on first start we apply the recommended two-role
// plan with the guided installer's own code. The superuser password is never written anywhere.
// Nothing is ever dropped or deleted.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readConfig, writeConfig, type ServerConfig } from './config.js';
import { MemoryServerEventRepository } from './repository.js';
import { applyPlan, buildPlan, parsePgUrl, roleRefusals, SetupController } from './setup.js';
import { switchableRepository } from './switchable-repository.js';

export interface EmbeddedSettings {
  /** PostgreSQL superuser of the local cluster (loopback only). Never persisted. */
  superuserUrl: string;
  /** Data folder in the OS user's app data: config and local secret files. */
  dataDir: string;
  /** `KILO_CONFIG`, else `<dataDir>/kilo-server.json`. */
  configPath: string;
}

export function isEmbeddedMode(argv: string[], env: NodeJS.ProcessEnv): boolean {
  return (
    argv.includes('--embedded-db') ||
    env.KILO_EMBEDDED_DB === '1' ||
    env.KILO_EMBEDDED_DB === 'true'
  );
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Reads and checks the embedded-mode environment. Messages never echo the URL (it has a password). */
export function embeddedSettings(env: NodeJS.ProcessEnv): EmbeddedSettings {
  const dataDir = env.KILO_DATA_DIR;
  if (!dataDir) throw new Error('embedded mode: KILO_DATA_DIR is required');
  const superuserUrl = env.KILO_EMBEDDED_SUPERUSER_URL;
  const url = parsePgUrl(superuserUrl);
  // No query string: `?host=` would redirect the connection away from the checked host name.
  if (!url || !LOOPBACK_HOSTS.has(url.hostname) || url.search !== '') {
    throw new Error(
      'embedded mode: KILO_EMBEDDED_SUPERUSER_URL must be a PostgreSQL URL on 127.0.0.1',
    );
  }
  if (env.KILO_DATABASE_URL !== undefined) {
    throw new Error('embedded mode: KILO_DATABASE_URL must not be set');
  }
  return {
    superuserUrl: superuserUrl!,
    dataDir,
    configPath: env.KILO_CONFIG ?? join(dataDir, 'kilo-server.json'),
  };
}

/** The local cluster may get another free port at each start: follow the superuser URL. */
function rebase(stored: string, superuser: URL): string {
  const u = new URL(stored);
  if (!LOOPBACK_HOSTS.has(u.hostname)) {
    throw new Error('embedded mode: the config file points to a database on another computer');
  }
  u.hostname = superuser.hostname;
  u.port = superuser.port;
  return u.toString();
}

export interface EnsureOptions {
  superuserUrl: string;
  configPath: string;
  dataDir: string;
  /** Port the server listens on. */
  port: number;
  version: string;
  envAdminToken?: string;
  /** Tests only: other database and role names. */
  names?: { database: string; ownerRole: string; appRole: string };
}

/**
 * First start (no config file): applies the recommended plan (same precheck, role safety and
 * append-only verification as `/setup/apply`) and writes the owner-only config. Later starts: only
 * follows a changed database port. Safe to re-run after a failure.
 */
export async function ensureEmbeddedDatabase(o: EnsureOptions): Promise<ServerConfig> {
  await mkdir(o.dataDir, { recursive: true, mode: 0o700 });
  const superuser = new URL(o.superuserUrl);
  const existing = await readConfig(o.configPath);
  if (existing) {
    const next: ServerConfig = {
      ...existing,
      databaseUrl: rebase(existing.databaseUrl, superuser),
      ...(existing.migrationDatabaseUrl
        ? { migrationDatabaseUrl: rebase(existing.migrationDatabaseUrl, superuser) }
        : {}),
    };
    if (
      next.databaseUrl !== existing.databaseUrl ||
      next.migrationDatabaseUrl !== existing.migrationDatabaseUrl
    ) {
      await writeConfig(o.configPath, next);
    }
    return next;
  }

  const built = buildPlan(
    { mode: 'recommended', adminUrl: o.superuserUrl, port: o.port, ...o.names },
    o.port,
  );
  if (!('plan' in built)) throw new Error(`embedded setup: ${built.error}`);
  const { plan } = built;
  const refused = await roleRefusals(superuser, {
    database: plan.database!,
    ownerRole: plan.ownerRole!,
    appRole: plan.appRole!,
  });
  if (refused.length > 0) throw new Error(`embedded setup refused: ${refused.join(', ')}`);

  const repository = switchableRepository(new MemoryServerEventRepository());
  const ctl = new SetupController({
    configPath: o.configPath,
    configured: false,
    repository,
    version: o.version,
    port: o.port,
    ...(o.envAdminToken ? { envAdminToken: o.envAdminToken } : {}),
  });
  await applyPlan(ctl, plan, o.superuserUrl);
  // applyPlan switched to its own PostgreSQL pool: the server opens its own after migrations.
  await (repository.current as { close?: () => Promise<void> }).close?.();
  const written = await readConfig(o.configPath);
  if (!written) throw new Error('embedded setup: config file was not written');
  return written;
}
