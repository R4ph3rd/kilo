import { describe, expect, it } from 'vitest';
import { parisFields, parisToUtc } from './time';

describe('Paris wall clock and UTC', () => {
  it('converts winter (UTC+1) and summer (UTC+2) times', () => {
    expect(parisToUtc('2026-01-10', '09:30')).toBe('2026-01-10T08:30:00.000Z');
    expect(parisToUtc('2026-07-14', '09:30')).toBe('2026-07-14T07:30:00.000Z');
    expect(parisFields('2026-01-10T08:30:00.000Z')).toEqual({ date: '2026-01-10', time: '09:30' });
    expect(parisFields('2026-07-14T07:30:00.000Z')).toEqual({ date: '2026-07-14', time: '09:30' });
  });
  it('round-trips around midnight and the clock change', () => {
    for (const [d, h] of [
      ['2026-03-28', '23:59'],
      ['2026-03-29', '00:00'],
      ['2026-03-29', '03:30'],
      ['2026-10-25', '23:59'],
      ['2026-12-31', '00:00'],
    ] as const) {
      const utc = parisToUtc(d, h)!;
      expect(parisFields(utc)).toEqual({ date: d, time: h });
    }
  });
  it('refuses invalid or non-existent times', () => {
    expect(parisToUtc('', '09:00')).toBeNull();
    expect(parisToUtc('2026-01-10', '25:00')).toBeNull();
    expect(parisToUtc('2026-01-10', '9:00')).toBeNull();
    expect(parisToUtc('2026-03-29', '02:30')).toBeNull(); // skipped by the spring change
    expect(parisFields('nope')).toEqual({ date: '', time: '' });
  });
});
