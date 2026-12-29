import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { ensureEmbeddedDatabase } from './embedded';
import { LocalSetup, SETUP_SECRET_FILE } from './local-setup';
import { PostgresRepository } from './postgres-repository';
import { verifyAppendOnly } from './setup';

/** The test administrator stands in for the superuser of the embedded cluster. */
const ADMIN_URL = process.env.KILO_TEST_ADMIN_DATABASE_URL;

describe.skipIf(!ADMIN_URL)('embedded database on PostgreSQL', () => {
  const suffix = randomBytes(4).toString('hex');
  const names = {
    database: `kilo_e_${suffix}`,
    ownerRole: `kilo_eown_${suffix}`,
    appRole: `kilo_eapp_${suffix}`,
  };

  afterAll(async () => {
    // Throwaway objects created by this test only.
    const c = new pg.Client({ connectionString: ADMIN_URL });
    await c.connect();
    await c.query(`DROP DATABASE IF EXISTS ${names.database} WITH (FORCE)`);
    for (const role of [names.appRole, names.ownerRole]) {
      if ((await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])).rowCount === 0)
        continue;
      await c.query(`DROP OWNED BY ${role}`);
      await c.query(`DROP ROLE ${role}`);
    }
    await c.end();
  });

  it('applies the two-role plan once, keeps data on restart and follows a new port', async () => {
    const dataDir = join(await mkdtemp(join(tmpdir(), 'kilo-embedded-')), 'data');
    const configPath = join(dataDir, 'kilo-server.json');
    const superuser = new URL(ADMIN_URL!);
    superuser.hostname = '127.0.0.1';
    const options = {
      superuserUrl: superuser.toString(),
      dataDir,
      configPath,
      port: 3000,
      version: 't',
      names,
    };

    const cfg = await ensureEmbeddedDatabase(options);
    expect((await stat(configPath)).mode & 0o777).toBe(0o600);
    const text = await readFile(configPath, 'utf8');
    expect(text).not.toContain(superuser.password);
    expect(text).not.toContain(`//${superuser.username}:`);
    expect(new URL(cfg.databaseUrl).username).toBe(names.appRole);
    expect(new URL(cfg.migrationDatabaseUrl!).username).toBe(names.ownerRole);
    await expect(verifyAppendOnly(cfg.databaseUrl, false)).resolves.toContain('cannot UPDATE');

    // Set the store up through the real route, on the real database.
    const repository = new PostgresRepository({ connectionString: cfg.databaseUrl });
    const localSetup = new LocalSetup({ dataDir, repository, storeId: cfg.storeId! });
    const app = buildApp({ repository, localSetup });
    await localSetup.publish();
    const secret = (await readFile(join(dataDir, SETUP_SECRET_FILE), 'utf8')).trim();
    const res = await app.inject({
      method: 'POST',
      url: '/setup/auto',
      headers: { authorization: `Bearer ${secret}` },
      payload: {
        storeName: 'Chez Odile',
        addressLines: ['1 rue X'],
        managerName: 'Odile',
        managerPin: '482913',
        dataset: 'empty',
      },
    });
    expect(res.statusCode, res.body).toBe(200);
    const head = await repository.head(cfg.storeId!);
    await repository.close();

    // Restart with the cluster on the same address: nothing changes.
    expect(await ensureEmbeddedDatabase(options)).toEqual(cfg);
    expect(await readFile(configPath, 'utf8')).toBe(text);
    const reopened = new PostgresRepository({ connectionString: cfg.databaseUrl });
    expect(await reopened.head(cfg.storeId!)).toBe(head);
    await reopened.close();

    // The cluster got another port: the stored URLs follow, credentials unchanged.
    const moved = new URL(superuser);
    moved.port = '6543';
    const after = await ensureEmbeddedDatabase({ ...options, superuserUrl: moved.toString() });
    expect(new URL(after.databaseUrl).port).toBe('6543');
    expect(new URL(after.migrationDatabaseUrl!).port).toBe('6543');
    expect(new URL(after.databaseUrl).password).toBe(new URL(cfg.databaseUrl).password);
  });
});
