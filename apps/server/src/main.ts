import { isLanHost } from '@kilo/core';
import pg from 'pg';
import { buildApp } from './app.js';
import { archiveConfig, configPath, readConfig, resolveDatabaseSettings } from './config.js';
import { parseRetentionMonths, retentionJob } from './erasure.js';
import { HOSTED_MISSING_DATABASE_MESSAGE, parseHostedMode } from './hosted.js';
import {
  buildStatus,
  hasResetConfigFlag,
  hasStdinStopChannel,
  isLauncherMode,
  LauncherReporter,
  localAddresses,
  watchStopRequests,
} from './launcher.js';
import { runMigrations } from './migrate.js';
import { PostgresRepository } from './postgres-repository.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';
import { setupModeBanner } from './setup-banner.js';
import { findStoreDir, storeDirCandidates, storeUrlLines } from './static-store.js';
import { parseStorybookSwitch, STORYBOOK_SWITCH_MESSAGE } from './static-storybook.js';
import { generateSecret, SetupController } from './setup.js';
import { switchableRepository } from './switchable-repository.js';
import { ensureSoftwareVersion } from './version.js';

ensureSoftwareVersion();

// K-PLT-100: `--launcher` / KILO_LAUNCHER=1 adds `KILO_LAUNCHER {json}` status lines on stdout.
const launcher = isLauncherMode(process.argv.slice(2), process.env);
const reporter = new LauncherReporter();

try {
  // Read first: a wrong value stops the server with one line, no stack trace (F10).
  let storybook: boolean;
  try {
    storybook = parseStorybookSwitch(process.env.KILO_STORYBOOK);
  } catch {
    if (launcher) throw new Error(STORYBOOK_SWITCH_MESSAGE);
    console.error(STORYBOOK_SWITCH_MESSAGE);
    process.exit(1);
  }
  // Env wins over the config file (`kilo-server.json`, written by the guided installer).
  const cfgPath = configPath();
  if (hasResetConfigFlag(process.argv.slice(2))) {
    // K-PLT-124: the database or its account is gone; archive (rename, never delete) the config
    // so the server starts in setup mode and the installer can run again.
    const archived = await archiveConfig(cfgPath);
    console.log(
      archived ? `config archived: ${archived}` : 'config reset requested: no config file found',
    );
  }
  const fileConfig = await readConfig(cfgPath);
  const { appUrl: url, ownerUrl: migrationUrlSetting } = resolveDatabaseSettings(
    process.env,
    fileConfig,
  );
  // K-PLT-146: an internet-facing server never opens the installer.
  const hosted = parseHostedMode(process.env.KILO_HOSTED);
  if (hosted && !url) {
    if (launcher) throw new Error(HOSTED_MISSING_DATABASE_MESSAGE);
    console.error(HOSTED_MISSING_DATABASE_MESSAGE);
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? fileConfig?.port ?? 3000);
  const adminToken = process.env.KILO_ADMIN_TOKEN ?? fileConfig?.adminToken;
  // Read before anything starts: a wrong value stops the server.
  const retentionMonths = parseRetentionMonths(process.env.KILO_PII_RETENTION_MONTHS);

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

  const storeAvailable = (): boolean => findStoreDir(storeDirCandidates(undefined)) !== undefined;
  const app = buildApp({
    repository,
    setup,
    hosted,
    storybook,
    retentionMonths,
    allowedOrigins: fileConfig?.allowedOrigins ?? [],
    ...(adminToken ? { adminToken } : {}),
  });
  // RGPD (D7): purge expired personal data at start, then daily.
  const retention = retentionJob(repository, retentionMonths);
  app.addHook('onClose', async () => retention.stop());
  await app.listen({ port, host: '0.0.0.0' });
  void retention.run();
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
