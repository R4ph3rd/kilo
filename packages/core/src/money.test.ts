import { describe, expect, it } from 'vitest';
import {
  add,
  applyBps,
  bps,
  divide,
  microsFromDecimal,
  micros,
  mulRatio,
  roundUpToStep,
  sub,
  grams,
} from './index';

describe('money', () => {
  it('parses decimals with dot or comma', () => {
    expect(microsFromDecimal('38.00')).toBe(38_000_000);
    expect(microsFromDecimal('6,30')).toBe(6_300_000);
    expect(microsFromDecimal('-0.000001')).toBe(-1);
    expect(microsFromDecimal('12')).toBe(12_000_000);
  });
  it('rejects bad input', () => {
    for (const s of ['', 'abc', '1.2345678', '1e3', '1,000.00']) {
      expect(() => microsFromDecimal(s)).toThrow();
    }
  });
  it('throws on non-safe integers', () => {
    expect(() => micros(1.5)).toThrow();
    expect(() => micros(Number.MAX_SAFE_INTEGER + 1)).toThrow();
    expect(() => grams(NaN)).toThrow();
    expect(() => add(micros(Number.MAX_SAFE_INTEGER), micros(1))).toThrow();
  });
  it('adds and subtracts exactly', () => {
    expect(add(micros(100_000), micros(200_000))).toBe(300_000);
    expect(sub(micros(1), micros(3))).toBe(-2);
  });
  it('divides with explicit rounding', () => {
    expect(divide(micros(10), 4, 'down')).toBe(2);
    expect(divide(micros(10), 4, 'up')).toBe(3);
    expect(divide(micros(10), 4, 'halfEven')).toBe(2); // 2.5 -> 2
    expect(divide(micros(14), 4, 'halfEven')).toBe(4); // 3.5 -> 4
    expect(divide(micros(-10), 4, 'down')).toBe(-3);
    expect(divide(micros(-10), 4, 'up')).toBe(-2);
    expect(divide(micros(-10), 4, 'halfEven')).toBe(-2);
    expect(divide(micros(9), 3, 'up')).toBe(3);
    expect(() => divide(micros(1), 0, 'up')).toThrow();
  });
  it('mulRatio is exact beyond 2^53 intermediates', () => {
    const a = micros(9_000_000_000_000);
    expect(mulRatio(a, 9_000_000_000, 9_000_000_000, 'down')).toBe(a);
    expect(mulRatio(micros(1_000_000), 1, 3, 'up')).toBe(333_334);
  });
  it('applies basis points', () => {
    expect(applyBps(micros(38_000_000), bps(550), 'halfEven')).toBe(2_090_000);
  });
  it('rounds up to the store step', () => {
    const step = microsFromDecimal('0.05');
    expect(roundUpToStep(microsFromDecimal('6.31'), step)).toBe(microsFromDecimal('6.35'));
    expect(roundUpToStep(microsFromDecimal('6.35'), step)).toBe(microsFromDecimal('6.35'));
    expect(roundUpToStep(micros(1), microsFromDecimal('0.10'))).toBe(100_000);
    expect(() => roundUpToStep(micros(1), micros(0))).toThrow();
  });
});
