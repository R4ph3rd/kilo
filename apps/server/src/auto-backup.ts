// K-PLT-166: one local backup a day in embedded-database mode, with the K-PLT-056 format and code.
// The file is not encrypted (like `backup <file>`) and holds the server signing key (FISCAL): 0600.
// Nothing is ever deleted: backups beyond the retention are moved to `anciennes/` (invariant 10).
// A failure is logged and retried an hour later; it never stops the server.
import { mkdir, open, readdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AUTO_BACKUP_OLD_DIR,
  autoBackupFileName,
  backupsToSetAside,
  isAutoBackupFile,
  parisDay,
  type BackupStatus,
} from '@kilo/core';
import pg from 'pg';
import { snapshotPostgres } from './backup.js';
import { serializeBackup, type BackupSnapshot } from './backup-format.js';
import { errorCode } from './launcher.js';

export const FIRST_RUN_DELAY_MS = 5 * 60_000;
export const PERIOD_MS = 24 * 60 * 60_000;
export const RETRY_MS = 60 * 60_000;
/** How often the due time is compared with the wall clock (survives a computer asleep). */
const TICK_MS = 60_000;

/** One consistent snapshot over a short-lived connection (owner URL, as the backup CLI). */
export function postgresSnapshot(ownerUrl: string): () => Promise<BackupSnapshot> {
  return async () => {
    const pool = new pg.Pool({
      connectionString: ownerUrl,
      max: 1,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', () => undefined);
    try {
      return await snapshotPostgres(pool);
    } finally {
      await pool.end();
    }
  };
}

export interface AutoBackupOptions {
  folder: string;
  snapshot: () => Promise<BackupSnapshot>;
  /** Called after each attempt (launcher status line). */
  onChange?: () => void;
  log?: (line: string) => void;
  now?: () => number;
}

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );

export class AutoBackup {
  private readonly now: () => number;
  private readonly log: (line: string) => void;
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;
  private nextAt = 0;
  private lastSuccessAt: number | null = null;
  private lastResult: BackupStatus['lastResult'] = null;
  private lastErrorCode: string | null = null;

  constructor(private readonly opts: AutoBackupOptions) {
    this.now = opts.now ?? Date.now;
    this.log = opts.log ?? ((l) => console.log(l));
  }

  status(): BackupStatus {
    return {
      enabled: true,
      folder: this.opts.folder,
      lastSuccessAt:
        this.lastSuccessAt === null ? null : new Date(this.lastSuccessAt).toISOString(),
      lastResult: this.lastResult,
      errorCode: this.lastErrorCode,
    };
  }

  /** Reads the date of the newest backup already there, then schedules the first run. */
  async start(): Promise<void> {
    this.nextAt = this.now() + FIRST_RUN_DELAY_MS;
    try {
      for (const name of (await readdir(this.opts.folder)).filter(isAutoBackupFile)) {
        const { mtimeMs } = await stat(join(this.opts.folder, name));
        this.lastSuccessAt = Math.max(this.lastSuccessAt ?? 0, Math.floor(mtimeMs));
      }
    } catch {
      /* no folder yet, or unreadable: the first run reports it */
    }
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.timer.unref();
  }

  /** The attempt in progress, if any. */
  idle(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  async stop(): Promise<void> {
    clearInterval(this.timer);
    await this.idle();
  }

  private tick(): void {
    if (this.running || this.now() < this.nextAt) return;
    this.running = this.attempt().finally(() => {
      this.running = undefined;
    });
  }

  private async attempt(): Promise<void> {
    const at = this.now();
    try {
      const written = await this.write(at);
      if (written === 'no-data') {
        // Store not set up yet: no empty backup takes today's place.
        this.nextAt = at + FIRST_RUN_DELAY_MS;
        return;
      }
      this.nextAt = at + PERIOD_MS;
      // Already done today (restart): nothing new to report.
      if (written === 'done-today') return;
      this.lastSuccessAt = at;
      this.lastResult = 'ok';
      this.lastErrorCode = null;
      this.log(`automatic backup written in ${this.opts.folder}`);
      await this.setAsideOld();
    } catch (err) {
      this.nextAt = at + RETRY_MS;
      this.lastResult = 'failed';
      this.lastErrorCode = errorCode(err);
      this.log(
        `automatic backup failed, retry in one hour: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    try {
      this.opts.onChange?.();
    } catch {
      /* reporting must not fail the backup */
    }
  }

  private async write(at: number): Promise<'written' | 'done-today' | 'no-data'> {
    const { folder } = this.opts;
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const path = join(folder, autoBackupFileName(parisDay(at)));
    if (await exists(path)) return 'done-today';
    const snapshot = await this.opts.snapshot();
    if (snapshot.tables.events.length === 0) return 'no-data';
    const text = serializeBackup(snapshot, { createdAt: new Date(at).toISOString() });
    // A partial file left by a failed attempt is simply overwritten by the next one.
    const partial = `${path}.partiel`;
    const file = await open(partial, 'w', 0o600);
    try {
      await file.writeFile(text);
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(partial, path);
    return 'written';
  }

  /** Moves backups beyond the retention to `anciennes/`. A failure only leaves them in place. */
  private async setAsideOld(): Promise<void> {
    try {
      const { folder } = this.opts;
      const old = backupsToSetAside(await readdir(folder));
      if (old.length === 0) return;
      const target = join(folder, AUTO_BACKUP_OLD_DIR);
      await mkdir(target, { recursive: true, mode: 0o700 });
      for (const name of old) {
        // rename would replace an existing file: pick a free name.
        let to = join(target, name);
        for (let n = 2; await exists(to); n += 1) to = join(target, `${name}.${n}`);
        await rename(join(folder, name), to);
      }
    } catch (err) {
      this.log(
        `automatic backup: old backups not moved: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
