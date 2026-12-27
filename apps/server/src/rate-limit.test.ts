import { describe, expect, it } from 'vitest';
import { WindowLimiter } from './rate-limit';

const limit = { max: 2, windowMs: 1000 };

describe('window limiter', () => {
  it('counts per key and starts again after the window', () => {
    const l = new WindowLimiter(limit);
    expect([l.take('a', 0), l.take('a', 100), l.take('a', 400)]).toEqual([0, 0, 600]);
    expect(l.take('b', 400)).toBe(0);
    expect(l.take('a', 1000)).toBe(0);
  });

  it('reports the wait without counting or storing anything', () => {
    const l = new WindowLimiter(limit);
    expect([l.retryAfterMs('a', 0), l.size]).toEqual([0, 0]);
    l.take('a', 0);
    expect([l.retryAfterMs('a', 1), l.retryAfterMs('a', 2)]).toEqual([0, 0]);
    l.take('a', 3);
    expect([l.retryAfterMs('a', 400), l.retryAfterMs('a', 1000)]).toEqual([600, 0]);
  });

  it('never holds more than its cap, dropping the oldest window first', () => {
    const l = new WindowLimiter(limit, 3);
    for (const k of ['a', 'b', 'c']) l.take(k, 0);
    l.take('a', 1);
    l.take('d', 2);
    expect(l.size).toBe(3);
    // `b` is still counted; `a`, the oldest, starts again.
    expect([l.take('b', 3), l.take('b', 4)]).toEqual([0, 996]);
    expect(l.take('a', 5)).toBe(0);
    for (let i = 0; i < 1000; i++) l.take(`k${i}`, 6);
    expect(l.size).toBe(3);
  });

  it('drains expired entries a few per call, without a full scan', () => {
    const l = new WindowLimiter(limit);
    for (let i = 0; i < 100; i++) l.take(`k${i}`, 0);
    l.take('x', 5000);
    expect(l.size).toBe(99);
    for (let i = 0; i < 60; i++) l.take('x', 5000);
    expect(l.size).toBe(1);
  });
});
