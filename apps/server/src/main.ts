import { networkInterfaces } from 'node:os';
import pg from 'pg';
import { buildApp } from './app.js';
import { configPath, readConfig, resolveDatabaseSettings } from './config.js';
import { runMigrations } from './migrate.js';
import { PostgresRepository } from './postgres-repository.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';
import { setupModeBanner } from './setup-banner.js';
import { generateSecret, SetupController } from './setup.js';
import { switchableRepository } from './switchable-repository.js';
import { ensureSoftwareVersion } from './version.js';

ensureSoftwareVersion();

// Env wins over the config file (`kilo-server.json`, written by the guided installer).
const cfgPath = configPath();
const fileConfig = await readConfig(cfgPath);
const { appUrl: url, ownerUrl: migrationUrlSetting } = resolveDatabaseSettings(
  process.env,
  fileConfig,
);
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

const app = buildApp({
  repository,
  setup,
  allowedOrigins: fileConfig?.allowedOrigins ?? [],
  ...(adminToken ? { adminToken } : {}),
});
await app.listen({ port, host: '0.0.0.0' });
if (!url && setup.token) {
  // One-time setup token: printed to the console only, never stored.
  const addresses = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  for (const line of setupModeBanner({ port, token: setup.token, addresses })) console.log(line);
}
