import pg from 'pg';
import { buildApp } from './app.js';
import { runMigrations } from './migrate.js';
import { PostgresRepository } from './postgres-repository.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';

let repository: ServerEventRepository;
const url = process.env.KILO_DATABASE_URL;
if (url) {
  // Migrations may use a more privileged owner role than the append-only application role.
  const migrationUrl = process.env.KILO_MIGRATION_DATABASE_URL ?? url;
  const migrationPool = new pg.Pool({ connectionString: migrationUrl, max: 1 });
  try {
    const { applied } = await runMigrations(migrationPool);
    console.log(`PostgreSQL ready, migrations applied: ${applied.length}`);
  } finally {
    await migrationPool.end();
  }
  repository = new PostgresRepository({ connectionString: url });
} else {
  console.warn(
    'WARNING: KILO_DATABASE_URL is not set. Using the in-memory repository: all events, ' +
      'pairing codes and tokens are lost on restart. Do not use in production.',
  );
  repository = new MemoryServerEventRepository();
}

const app = buildApp({ repository });
await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
