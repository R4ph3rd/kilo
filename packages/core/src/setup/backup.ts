// K-PLT-166: contract and pure rules of the automatic local backup (embedded-database mode).

/** Backups kept in the backup folder; older ones are moved aside, never deleted (invariant 10). */
export const AUTO_BACKUP_KEEP = 30;
/** The newest backups are never moved, whatever the retention. */
export const AUTO_BACKUP_PROTECTED = 7;
/** Subfolder of the backup folder that receives the backups beyond the retention. */
export const AUTO_BACKUP_OLD_DIR = 'anciennes';

/** `GET /v1/stores/:storeId/backup-status` (manager device token); also a launcher status field. */
export interface BackupStatus {
  /** False outside embedded-database mode: no automatic backup runs. */
  enabled: boolean;
  /** Absolute folder on the server's computer, null when disabled. */
  folder: string | null;
  /** UTC ISO 8601 of the newest automatic backup in the folder. */
  lastSuccessAt: string | null;
  /** Outcome of the last attempt since the server started; null before the first one. */
  lastResult: 'ok' | 'failed' | null;
  /** System or database error code of a failed attempt (`ENOSPC`, `EACCES`, ...). */
  errorCode: string | null;
}

const PARIS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `YYYY-MM-DD` of an instant (epoch ms) in Europe/Paris. */
export function parisDay(ms: number): string {
  return PARIS_DAY.format(ms);
}

const AUTO_BACKUP_FILE = /^kilo-sauvegarde-\d{4}-\d{2}-\d{2}\.jsonl$/;

export const autoBackupFileName = (day: string): string => `kilo-sauvegarde-${day}.jsonl`;

/** True only for files the automatic backup wrote: other files are never touched. */
export const isAutoBackupFile = (name: string): boolean => AUTO_BACKUP_FILE.test(name);

/** Automatic backups beyond the newest `keep` (at least the protected ones), newest first. */
export function backupsToSetAside(names: string[], keep: number = AUTO_BACKUP_KEEP): string[] {
  return names
    .filter(isAutoBackupFile)
    .sort()
    .reverse()
    .slice(Math.max(keep, AUTO_BACKUP_PROTECTED));
}
