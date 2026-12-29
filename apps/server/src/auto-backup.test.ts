import { mkdir, mkdtemp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { autoBackupFileName } from '@kilo/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { AutoBackup, FIRST_RUN_DELAY_MS, PERIOD_MS, RETRY_MS } from './auto-backup';
import { BACKUP_TABLES, emptyTables, parseBackup, type BackupSnapshot } from './backup-format';
import { buildStatus } from './launcher';
import { sha256Hex } from './pairing';
import { MemoryServerEventRepository } from './repository';

const START = Date.parse('2026-03-10T07:00:00Z');
const MINUTE = 60_000;

function snapshot(events = 1): BackupSnapshot {
  const tables = emptyTables();
  for (let i = 0; i < events; i++)
    tables.events.push(Object.fromEntries(BACKUP_TABLES.events.map((c) => [c, i])));
  return { migrations: [], tables };
}

describe('automatic backup', () => {
  let folder: string;
  let logs: string[];
  const made: AutoBackup[] = [];

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(START);
    folder = join(await mkdtemp(join(tmpdir(), 'kilo-auto-')), 'Sauvegardes');
    logs = [];
  });
  afterEach(async () => {
    await Promise.all(made.splice(0).map((b) => b.stop()));
    vi.useRealTimers();
  });

  async function start(read: () => Promise<BackupSnapshot> = async () => snapshot()) {
    const source = vi.fn(read);
    const onChange = vi.fn();
    const backup = new AutoBackup({
      folder,
      snapshot: source,
      onChange,
      log: (l) => logs.push(l),
    });
    made.push(backup);
    await backup.start();
    return { backup, source, onChange };
  }
  /** Fires the fake timers and waits for the real file work after each attempt. */
  async function advance(backup: AutoBackup, ms: number): Promise<void> {
    let left = ms;
    while (left > 0) {
      const step = Math.min(left, MINUTE);
      vi.advanceTimersByTime(step);
      await backup.idle();
      left -= step;
    }
  }
  const files = async () => (await readdir(folder)).sort();

  it('runs 5 minutes after start, then every 24 hours', async () => {
    const { backup, source, onChange } = await start();
    await advance(backup, FIRST_RUN_DELAY_MS - MINUTE);
    expect(source).not.toHaveBeenCalled();
    expect(backup.status()).toMatchObject({ lastSuccessAt: null, lastResult: null });
    await advance(backup, MINUTE);
    expect(await files()).toEqual(['kilo-sauvegarde-2026-03-10.jsonl']);
    const path = join(folder, 'kilo-sauvegarde-2026-03-10.jsonl');
    expect(parseBackup(await readFile(path, 'utf8')).manifest.counts.events).toBe(1);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(backup.status()).toEqual({
      enabled: true,
      folder,
      lastSuccessAt: new Date(START + FIRST_RUN_DELAY_MS).toISOString(),
      lastResult: 'ok',
      errorCode: null,
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    await advance(backup, PERIOD_MS - MINUTE);
    expect(source).toHaveBeenCalledTimes(1);
    await advance(backup, MINUTE);
    expect(await files()).toHaveLength(2);
  });

  it('writes at most once per Paris day across restarts and keeps the last date', async () => {
    const first = await start();
    await advance(first.backup, FIRST_RUN_DELAY_MS);
    await first.backup.stop();
    const again = await start();
    expect(again.backup.status().lastSuccessAt).not.toBeNull();
    await advance(again.backup, FIRST_RUN_DELAY_MS);
    expect(again.source).not.toHaveBeenCalled();
    expect(await files()).toHaveLength(1);
  });

  it('writes nothing while the store is empty, and backs it up once set up', async () => {
    let events = 0;
    const { backup } = await start(async () => snapshot(events));
    await advance(backup, FIRST_RUN_DELAY_MS);
    expect(await files()).toEqual([]);
    expect(backup.status().lastResult).toBeNull();
    events = 1;
    await advance(backup, FIRST_RUN_DELAY_MS);
    expect(await files()).toHaveLength(1);
  });

  it('logs a failure, leaves no backup and retries an hour later', async () => {
    let fail = true;
    const { backup, source } = await start(async () => {
      if (fail) throw Object.assign(new Error('database down'), { code: 'ECONNREFUSED' });
      return snapshot();
    });
    await advance(backup, FIRST_RUN_DELAY_MS);
    expect(backup.status()).toMatchObject({ lastResult: 'failed', errorCode: 'ECONNREFUSED' });
    expect(logs.join('\n')).toContain('database down');
    fail = false;
    await advance(backup, RETRY_MS - MINUTE);
    expect(source).toHaveBeenCalledTimes(1);
    await advance(backup, MINUTE);
    expect(backup.status()).toMatchObject({ lastResult: 'ok', errorCode: null });
    expect(await files()).toHaveLength(1);
  });

  it('survives a folder that cannot be created', async () => {
    await writeFile(folder, 'a file where the folder should be');
    const { backup } = await start();
    await advance(backup, FIRST_RUN_DELAY_MS);
    expect(backup.status().lastResult).toBe('failed');
  });

  it('moves backups beyond 30 to anciennes/ without deleting or overwriting any', async () => {
    await mkdir(join(folder, 'anciennes'), { recursive: true });
    const day = (i: number) => autoBackupFileName(`2026-02-${String(i).padStart(2, '0')}`);
    for (let i = 1; i <= 28; i++) await writeFile(join(folder, day(i)), `day ${i}`);
    for (const d of ['2026-03-01', '2026-03-02']) {
      await writeFile(join(folder, autoBackupFileName(d)), d);
    }
    await writeFile(join(folder, 'a-moi.jsonl'), 'manual');
    await writeFile(join(folder, 'anciennes', day(1)), 'already there');
    const { backup } = await start();
    await advance(backup, FIRST_RUN_DELAY_MS);
    const kept = await files();
    expect(kept.filter((f) => f.startsWith('kilo-'))).toHaveLength(30);
    expect(kept).toContain('a-moi.jsonl');
    expect(kept).not.toContain(day(1));
    const old = join(folder, 'anciennes');
    expect(await readFile(join(old, day(1)), 'utf8')).toBe('already there');
    expect(await readFile(join(old, `${day(1)}.2`), 'utf8')).toBe('day 1');
  });

  it('is shown to managers only and in the launcher status', async () => {
    const { backup } = await start();
    const repository = new MemoryServerEventRepository();
    for (const role of ['manager', 'register'] as const) {
      await repository.saveToken({
        tokenHash: sha256Hex(role),
        storeId: 'S',
        deviceId: role,
        role,
        createdAt: START,
      });
    }
    const get = (app: ReturnType<typeof buildApp>, token?: string) =>
      app.inject({
        url: '/v1/stores/S/backup-status',
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
    const app = buildApp({ repository, autoBackup: backup, tokens: new DeviceTokens({}) });
    expect((await get(app)).statusCode).toBe(401);
    expect((await get(app, 'register')).statusCode).toBe(403);
    expect((await get(app, 'manager')).json()).toEqual(backup.status());
    const plain = buildApp({ repository, tokens: new DeviceTokens({}) });
    expect((await get(plain, 'manager')).json()).toMatchObject({ enabled: false, folder: null });

    const input = { version: 't', port: 1, configured: true, token: undefined, addresses: [] };
    expect(buildStatus({ ...input, configPath: 'c' })).not.toHaveProperty('backup');
    expect(buildStatus({ ...input, configPath: 'c', backup: backup.status() }).backup?.folder).toBe(
      folder,
    );
  });
});
