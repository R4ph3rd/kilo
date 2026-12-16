import { readFileSync } from 'node:fs';
import pg from 'pg';
import { buildApp } from './app.js';
import { configPath, readConfig } from './config.js';
import { runMigrations } from './migrate.js';
import { PostgresRepository } from './postgres-repository.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';
import { generateSecret, SetupController } from './setup.js';
import { switchableRepository } from './switchable-repository.js';

/**
 * Version of the root `package.json` (the Kilo release), read from `dist/` or `src/` which both sit
 * three levels below the repository root. Used when `KILO_SOFTWARE_VERSION` is not set, so archive
 * manifests never say `dev` on a normal start.
 */
function rootPackageVersion(): string | undefined {
  try {
    const pkg = JSON.parse(
      readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
    ) as { version?: unknown };
    return typeof pkg.version === 'string' && pkg.version.length > 0 ? pkg.version : undefined;
  } catch {
    return undefined;
  }
}

if (!process.env.KILO_SOFTWARE_VERSION) {
  const version = rootPackageVersion();
  if (version) process.env.KILO_SOFTWARE_VERSION = version;
  else console.warn('WARNING: root package.json version not readable; archives will record `dev`.');
}

// Env wins over the config file (`kilo-server.json`, written by the guided installer).
const cfgPath = configPath();
const fileConfig = await readConfig(cfgPath);
const url = process.env.KILO_DATABASE_URL ?? fileConfig?.databaseUrl;
const migrationUrlSetting =
  process.env.KILO_DATABASE_URL !== undefined
    ? process.env.KILO_MIGRATION_DATABASE_URL
    : (process.env.KILO_MIGRATION_DATABASE_URL ?? fileConfig?.migrationDatabaseUrl);
const port = Number(process.env.PORT ?? fileConfig?.port ?? 3000);
const adminToken = process.env.KILO_ADMIN_TOKEN ?? fileConfig?.adminToken;

let initial: ServerEventRepository;
if (url) {
  // Migrations may use a more privileged owner role than the append-only application role.
  const migrationUrl = migrationUrlSetting ?? url;
  const migrationPool = new pg.Pool({ connectionString: migrationUrl, max: 1 });
  try {
    const { applied } = await runMigrations(migrationPool);
    console.log(`PostgreSQL ready, migrations applied: ${applied.length}`);
  } finally {
    await migrationPool.end();
  }
  initial = new PostgresRepository({ connectionString: url });
} else {
  console.warn(
    'WARNING: KILO_DATABASE_URL is not set and no kilo-server.json found. Setup mode: using the ' +
      'in-memory repository, all events, pairing codes and tokens are lost on restart. ' +
      'Run the guided installer to set up PostgreSQL.',
  );
  initial = new MemoryServerEventRepository();
}

const repository = switchableRepository(initial);
const setup = new SetupController({
  configPath: cfgPath,
  configured: Boolean(url),
  repository,
  version: process.env.KILO_SOFTWARE_VERSION ?? 'dev',
  port,
  ...(url ? {} : { token: generateSecret() }),
  ...(process.env.KILO_ADMIN_TOKEN ? { envAdminToken: process.env.KILO_ADMIN_TOKEN } : {}),
});

const app = buildApp({ repository, setup, ...(adminToken ? { adminToken } : {}) });
await app.listen({ port, host: '0.0.0.0' });
if (!url && setup.token) {
  // One-time setup token: printed to the console only, never stored.
  console.log(`Kilo setup mode. Installer: http://localhost:${port}/setup`);
  console.log(`Setup token (one time, keep it private): ${setup.token}`);
}
