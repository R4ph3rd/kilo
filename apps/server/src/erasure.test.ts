// Retention settings and job (D7), with a fake clock. The purge itself is tested end to end in
// ordering.integration.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseRetentionMonths, retentionCutoff, retentionJob } from './erasure';
import { MemoryServerEventRepository } from './repository';

afterEach(() => vi.useRealTimers());

describe('retention', () => {
  it('reads KILO_PII_RETENTION_MONTHS strictly', () => {
    expect(parseRetentionMonths(undefined)).toBe(24);
    expect(parseRetentionMonths('  ')).toBe(24);
    expect(parseRetentionMonths('36')).toBe(36);
    for (const bad of ['0', '-1', '2.5', '1e3', '601', 'deux'])
      expect(() => parseRetentionMonths(bad)).toThrow(/KILO_PII_RETENTION_MONTHS/);
  });

  it('subtracts calendar months, clamping the day', () => {
    const cut = (iso: string, n: number) =>
      new Date(retentionCutoff(Date.parse(iso), n)).toISOString();
    expect(cut('2028-03-10T08:00:00.000Z', 24)).toBe('2026-03-10T08:00:00.000Z');
    expect(cut('2028-02-29T12:00:00.000Z', 24)).toBe('2026-02-28T12:00:00.000Z');
    expect(cut('2026-03-31T00:00:00.000Z', 1)).toBe('2026-02-28T00:00:00.000Z');
  });

  it('runs daily, survives a failure and stops', async () => {
    vi.useFakeTimers();
    const repo = new MemoryServerEventRepository();
    const storeIds = vi
      .spyOn(repo, 'storeIds')
      .mockRejectedValueOnce(Object.assign(new Error('secret'), { code: 'X1' }));
    const log: string[] = [];
    const job = retentionJob(repo, 24, { log: (l) => log.push(l) });
    await job.run();
    expect(log).toEqual(['retention purge failed (X1), will retry']);
    await vi.advanceTimersByTimeAsync(24 * 3600_000);
    expect(storeIds).toHaveBeenCalledTimes(2);
    job.stop();
    await vi.advanceTimersByTimeAsync(48 * 3600_000);
    expect(storeIds).toHaveBeenCalledTimes(2);
  });
});
