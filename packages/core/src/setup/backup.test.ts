import { describe, expect, it } from 'vitest';
import { autoBackupFileName, backupsToSetAside, isAutoBackupFile, parisDay } from './backup.js';

const name = (i: number) => autoBackupFileName(`2026-01-${String(i).padStart(2, '0')}`);

describe('automatic backup rules', () => {
  it('gives the Paris day, across midnight and summer time', () => {
    expect(parisDay(Date.parse('2026-01-15T22:59:00Z'))).toBe('2026-01-15');
    expect(parisDay(Date.parse('2026-01-15T23:00:00Z'))).toBe('2026-01-16');
    expect(parisDay(Date.parse('2026-07-15T22:00:00Z'))).toBe('2026-07-16');
  });

  it('only recognises its own files', () => {
    expect(isAutoBackupFile(name(1))).toBe(true);
    expect(isAutoBackupFile(`${name(1)}.partiel`)).toBe(false);
    expect(isAutoBackupFile('ma-sauvegarde.jsonl')).toBe(false);
  });

  it('sets aside only what is beyond the newest 30', () => {
    const names = Array.from({ length: 31 }, (_, i) => name(i + 1));
    expect(backupsToSetAside([...names, 'notes.txt'])).toEqual([name(1)]);
    expect(backupsToSetAside(names.slice(0, 30))).toEqual([]);
  });

  it('never sets aside the newest 7, whatever the retention asked', () => {
    const names = Array.from({ length: 10 }, (_, i) => name(i + 1));
    expect(backupsToSetAside(names, 0)).toEqual([name(3), name(2), name(1)]);
  });
});
