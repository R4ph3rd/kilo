import { join, resolve } from 'node:path';
import { isLanHost } from '@kilo/core';
import pg from 'pg';
import { aiOptionsFromEnv } from './ai/env.js';
import { AutoBackup, postgresSnapshot } from './auto-backup.js';
import { buildApp } from './app.js';
import { archiveConfig, configPath, readConfig, resolveDatabaseSettings } from './config.js';
import { embeddedSettings, ensureEmbeddedDatabase, isEmbeddedMode } from './embedded.js';
import {
  buildStatus,
  hasResetConfigFlag,
  hasStdinStopChannel,
  isLauncherMode,
  LauncherReporter,
  watchStopRequests,
} from './launcher.js';
import { localAddresses } from './lan-urls.js';
import { LocalSetup } from './local-setup.js';
import { createAdvertiser, isMdnsEnabled } from './mdns/service.js';
import { runMigrations } from './migrate.js';
import { PostgresRepository } from './postgres-repository.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';
import { setupModeBanner } from './setup-banner.js';
import { findStoreDir, storeDirCandidates, storeUrlLines } from './static-store.js';
import { generateSecret, SetupController } from './setup.js';
import { switchableRepository } from './switchable-repository.js';
import { ensureSoftwareVersion } from './version.js';

ensureSoftwareVersion();

// K-PLT-100: `--launcher` / KILO_LAUNCHER=1 adds `KILO_LAUNCHER {json}` status lines on stdout.
const launcher = isLauncherMode(process.argv.slice(2), process.env);
const reporter = new LauncherReporter();

try {
  // K-PLT-149: refuse the fake image provider in production before anything else starts.
  const ai = aiOptionsFromEnv(process.env);
  if (ai) console.warn('WARNING: KILO_AI_FAKE_PROVIDER=1, AI images are fake (tests only).');
  // Env wins over the config file (`kilo-server.json`, written by the guided installer).
  // K-PLT-156: `--embedded-db` sets up its own database on first start.
  const embedded = isEmbeddedMode(process.argv.slice(2), process.env)
    ? embeddedSettings(process.env)
    : undefined;
  const cfgPath = embedded?.configPath ?? configPath();
  if (hasResetConfigFlag(process.argv.slice(2))) {
    // K-PLT-124: the database or its account is gone; archive (rename, never delete) the config
    // so the server starts in setup mode and the installer can run again.
    const archived = await archiveConfig(cfgPath);
    console.log(
      archived ? `config archived: ${archived}` : 'config reset requested: no config file found',
    );
  }
  let fileConfig = await readConfig(cfgPath);
  if (embedded) {
    fileConfig = await ensureEmbeddedDatabase({
      ...embedded,
      port: Number(process.env.PORT ?? fileConfig?.port ?? 3000),
      version: process.env.KILO_SOFTWARE_VERSION ?? 'dev',
      ...(process.env.KILO_ADMIN_TOKEN ? { envAdminToken: process.env.KILO_ADMIN_TOKEN } : {}),
    });
  }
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
  // K-PLT-166: one local backup a day, embedded-database mode only.
  const ownerUrl = migrationUrlSetting ?? url;
  const autoBackup: AutoBackup | undefined =
    embedded && ownerUrl
      ? new AutoBackup({
          folder: resolve(process.env.KILO_BACKUP_DIR || join(embedded.dataDir, 'backups')),
          snapshot: postgresSnapshot(ownerUrl),
          onChange: () => reportStatus(),
        })
      : undefined;
  const reportStatus = (): void => {
    if (!launcher) return;
    reporter.status(
      buildStatus({
        version: process.env.KILO_SOFTWARE_VERSION ?? 'dev',
        port,
        configured: setup.configured,
        token: setup.token,
        addresses: localAddresses(),
        configPath: cfgPath,
        ...(autoBackup ? { backup: autoBackup.status() } : {}),
      }),
    );
  };
  const setup: SetupController = new SetupController({
    onStateChange: reportStatus,
    configPath: cfgPath,
    configured: Boolean(url),
    repository,
    version: process.env.KILO_SOFTWARE_VERSION ?? 'dev',
    port,
    ...(url ? {} : { token: generateSecret() }),
    ...(process.env.KILO_ADMIN_TOKEN ? { envAdminToken: process.env.KILO_ADMIN_TOKEN } : {}),
  });

  const localSetup = embedded
    ? new LocalSetup({
        dataDir: embedded.dataDir,
        repository,
        storeId: fileConfig?.storeId ?? 'store-1',
      })
    : undefined;

  const storeAvailable = (): boolean => findStoreDir(storeDirCandidates(undefined)) !== undefined;
  const app = buildApp({
    repository,
    setup,
    ...(localSetup ? { localSetup } : {}),
    ...(autoBackup ? { autoBackup } : {}),
    allowedOrigins: fileConfig?.allowedOrigins ?? [],
    ...(adminToken ? { adminToken } : {}),
    ...(ai ? { ai } : {}),
  });
  // K-PLT-160: `_kilo._tcp` on the store network; the goodbye is sent when the server closes.
  const mdns = isMdnsEnabled(process.env, Boolean(embedded))
    ? createAdvertiser(repository, fileConfig?.storeId ?? (embedded ? 'store-1' : undefined), {
        port,
        version: process.env.KILO_SOFTWARE_VERSION ?? 'dev',
      })
    : undefined;
  if (mdns) app.addHook('onClose', () => mdns.stop());
  await app.listen({ port, host: '0.0.0.0' });
  if (mdns) {
    // Not awaited and never fatal: a failure to bind is only a warning.
    void mdns.start();
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.once(signal, () => {
        void mdns.stop().finally(() => process.kill(process.pid, signal));
      });
    }
  }
  await localSetup?.publish();
  // After listen: a second instance failing on a busy port never runs a backup.
  await autoBackup?.start();
  if (launcher) {
    // K-PLT-110: `stop` on stdin (or its end) closes Fastify and the database pool, then exits 0.
    // R2-F1: only when stdin is a pipe open at start; /dev/null, a TTY or a closed stdin never stop.
    const stdinControlled = hasStdinStopChannel(process.env, 0);
    if (!stdinControlled) console.log('launcher: stdin is not a pipe, no stdin stop channel');
    else {
      // Read through the stream API (not a raw fd 0 read stream), which works on Windows pipes.
      process.stdin.setEncoding('utf8');
      watchStopRequests(process.stdin, (reason) => {
        // Plain log line (no KILO_LAUNCHER prefix), so the status protocol is unchanged.
        console.log(
          reason === 'stop'
            ? 'launcher: stop requested on stdin, stopping'
            : 'launcher: stdin closed, stopping',
        );
        void (async () => {
          try {
            await app.close();
            await (repository as { close?: () => Promise<void> }).close?.();
          } catch (err) {
            reporter.error(err);
            process.exit(1);
          }
          process.exit(0);
        })();
      });
    }
    // Launcher mode: the token only appears in the JSON status line, never in plain text.
    reportStatus();
  } else if (!url && setup.token) {
    // One-time setup token: printed to the console only, never stored.
    const addresses = localAddresses();
    for (const line of setupModeBanner({
      port,
      token: setup.token,
      addresses,
      storeAvailable: storeAvailable(),
    }))
      console.log(line);
  } else if (!launcher) {
    // M8: where the store's customers open the online store, on the store network.
    for (const line of storeUrlLines({
      port,
      lanAddresses: localAddresses().filter((a) => isLanHost(a)),
      available: storeAvailable(),
    }))
      console.log(line);
  }
} catch (err) {
  if (!launcher) throw err;
  reporter.error(err);
  process.exit(1);
}
