import { describe, expect, it } from 'vitest';
import {
  InvalidBackupError,
  checkSchemaVersion,
  parseBackup,
  restoreMemory,
  serializeBackup,
  snapshotMemory,
} from './backup-format';
import { runBackupCli } from './backup';
import { runRestoreCli } from './restore';
import { makeChain } from './test-support';
import { MemoryServerEventRepository } from './repository';

async function filled() {
  const repo = new MemoryServerEventRepository();
  await repo.addAll('S', await makeChain('A', 5));
  await repo.saveToken({ tokenHash: 'h', storeId: 'S', deviceId: 'A', createdAt: 1 });
  return repo;
}

describe('backup format', () => {
  it('accepts a backup made before the image table existed (no count: none stored)', async () => {
    const text = serializeBackup(await snapshotMemory(await filled()));
    const nl = text.indexOf('\n');
    const manifest = JSON.parse(text.slice(0, nl)) as { counts: Record<string, number> };
    delete manifest.counts.storefront_images;
    const { snapshot } = parseBackup(`${JSON.stringify(manifest)}${text.slice(nl)}`);
    expect(snapshot.tables.storefront_images).toEqual([]);
  });

  it('round-trips, and is deterministic for the same content', async () => {
    const repo = await filled();
    const meta = { createdAt: '2026-01-01T00:00:00.000Z', softwareVersion: 't' };
    const text = serializeBackup(await snapshotMemory(repo), meta);
    expect(serializeBackup(await snapshotMemory(repo), meta)).toBe(text);
    const { manifest, snapshot } = parseBackup(text);
    expect(manifest.counts.events).toBe(5);
    const target = new MemoryServerEventRepository();
    await restoreMemory(target, snapshot);
    expect(await target.page('S', 0, 100)).toEqual(await repo.page('S', 0, 100));
    expect(await target.findToken('h')).toBeDefined();
    await expect(restoreMemory(target, snapshot)).rejects.toThrow(/non-empty/);
  });

  it('rejects a modified, truncated or foreign file', async () => {
    const text = serializeBackup(await snapshotMemory(await filled()));
    expect(() => parseBackup(text.replace('"seq":2', '"seq":9'))).toThrow(InvalidBackupError);
    expect(() => parseBackup(text.slice(0, text.length - 40))).toThrow(InvalidBackupError);
    expect(() => parseBackup('{"a":1}\n')).toThrow(InvalidBackupError);
    expect(() => parseBackup('')).toThrow(InvalidBackupError);
  });

  it('refuses a backup from a newer schema', async () => {
    await expect(checkSchemaVersion([{ name: '9999_future.sql', checksum: 'x' }])).rejects.toThrow(
      /newer/,
    );
  });
});

describe('CLI exit codes', () => {
  it('usage errors return 2', async () => {
    expect(await runBackupCli([], {})).toBe(2);
    expect(await runBackupCli(['f'], {})).toBe(2);
    expect(await runRestoreCli([], {})).toBe(2);
    expect(await runRestoreCli(['/nonexistent/file'], { KILO_DATABASE_URL: 'postgres://x' })).toBe(
      2,
    );
  });
});
