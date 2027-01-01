import { describe, expect, it } from 'vitest';
import { compareEventStamps, type EventStamp } from './order.js';

const e = (at: string, deviceId: string, seq: number): EventStamp => ({ at, deviceId, seq });
const T = '2026-03-10T10:00:00.000Z';

describe('compareEventStamps', () => {
  it('orders by time first', () => {
    expect(compareEventStamps(e(T, 'B', 9), e('2026-03-10T10:00:01.000Z', 'A', 1))).toBeLessThan(0);
  });

  it('keeps the order of writing of one device on a tie, as numbers', () => {
    expect(compareEventStamps(e(T, 'A', 9), e(T, 'A', 10))).toBeLessThan(0);
    expect(compareEventStamps(e(T, 'A', 10), e(T, 'A', 9))).toBeGreaterThan(0);
    expect(compareEventStamps(e(T, 'A', 3), e(T, 'A', 3))).toBe(0);
  });

  it('gives one total order whatever the arrival order', () => {
    const events = [e(T, 'B', 1), e(T, 'A', 2), e(T, 'A', 1)];
    const want = [e(T, 'A', 1), e(T, 'A', 2), e(T, 'B', 1)];
    expect([...events].sort(compareEventStamps)).toEqual(want);
    expect([...events].reverse().sort(compareEventStamps)).toEqual(want);
  });
});
