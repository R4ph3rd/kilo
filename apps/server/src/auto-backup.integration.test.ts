// K-PLT-166: an automatic backup taken from PostgreSQL restores with the existing restore.
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AutoBackup, FIRST_RUN_DELAY_MS, postgresSnapshot } from './auto-backup';
import { appendLocked } from './ai/server-events';
import { snapshotPostgres } from './backup';
import { runRestoreCli } from './restore';
import { TEST_DATABASE_URL, newPostgresRepository } from './test-support';

describe.skipIf(!TEST_DATABASE_URL)('automatic backup on PostgreSQL', () => {
  afterEach(() => vi.useRealTimers());

  it('writes a backup that the restore command loads into an empty database', async () => {
    const source = await newPostgresRepository();
    const target = await newPostgresRepository();
    // The test repositories live in their own schema: a URL that selects it.
    const urlOf = async (repo: typeof source) => {
      const { rows } = await repo.rawPool.query<{ s: string }>('SELECT current_schema() AS s');
      const url = new URL(TEST_DATABASE_URL!);
      url.searchParams.set('options', `-c search_path=${rows[0]!.s}`);
      // pg reads `+` literally in the query string.
      return url.toString().replace(/\+/g, '%20');
    };
    const [sourceUrl, targetUrl] = [await urlOf(source), await urlOf(target)];
    await appendLocked(
      source,
      'S',
      [{ type: 'settings.changed', payload: { key: 'store.name', value: 'Chez Odile' } }],
      Date.now,
    );
    const folder = await mkdtemp(join(tmpdir(), 'kilo-auto-pg-'));
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const backup = new AutoBackup({
      folder,
      snapshot: postgresSnapshot(sourceUrl),
      log: () => undefined,
    });
    await backup.start();
    vi.advanceTimersByTime(FIRST_RUN_DELAY_MS);
    await backup.stop();
    vi.useRealTimers();
    expect(backup.status().lastResult).toBe('ok');

    const [file, ...others] = await readdir(folder);
    expect(others).toEqual([]);
    const code = await runRestoreCli(
      ['--without-app-role', join(folder, file!)],
      { KILO_DATABASE_URL: targetUrl },
      null,
    );
    expect(code).toBe(0);
    const restored = (await snapshotPostgres(target.rawPool)).tables;
    expect(restored.events).toHaveLength(1);
    expect(restored).toEqual((await snapshotPostgres(source.rawPool)).tables);
  });
});
