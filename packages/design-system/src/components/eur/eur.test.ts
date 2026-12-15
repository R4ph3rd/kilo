import { describe, expect, it } from 'vitest';
import {
  centsToInput,
  clampInput,
  centsToMicros,
  eur,
  eurPrecise,
  microsToCents,
  parseCents,
} from './eur';

const NBSP = '\u00a0';

describe('eur', () => {
  it('formats with a decimal comma and a non-breaking space before the symbol', () => {
    expect(eur(6_300_000)).toBe(`6,30${NBSP}€`);
    expect(eur(0)).toBe(`0,00${NBSP}€`);
  });
  it('groups thousands with a non-breaking space', () => {
    expect(eur(1_451_050_000)).toBe(`1${NBSP}451,05${NBSP}€`);
    expect(eur(1_234_567_890_000)).toBe(`1${NBSP}234${NBSP}567,89${NBSP}€`);
  });
  it('always shows two decimals and rounds half up to the cent', () => {
    expect(eur(19_274_000)).toBe(`19,27${NBSP}€`);
    expect(eur(3_000_000)).toBe(`3,00${NBSP}€`);
    expect(eur(1_005_000)).toBe(`1,01${NBSP}€`);
    expect(eur(1_004_999)).toBe(`1,00${NBSP}€`);
    expect(eur(145_000)).toBe(`0,15${NBSP}€`);
  });
  it('handles negatives symmetrically', () => {
    expect(eur(-2_000_000)).toBe(`-2,00${NBSP}€`);
    expect(eur(-1_005_000)).toBe(`-1,01${NBSP}€`);
  });
  it('never contains a regular or narrow space', () => {
    expect(eur(12_345_600_000)).not.toMatch(/[ \u202f]/);
  });
  it('rejects floats', () => {
    expect(() => eur(6.3)).toThrow(TypeError);
    expect(() => eur(Number.NaN)).toThrow(TypeError);
  });
});

describe('money helpers', () => {
  it('converts micros to cents half up and back', () => {
    expect(microsToCents(1_005_000)).toBe(101);
    expect(microsToCents(2_675_000)).toBe(268);
    expect(centsToMicros(467)).toBe(4_670_000);
  });
  it('parses Numpad strings without floats', () => {
    expect(parseCents('')).toBe(0);
    expect(parseCents('20')).toBe(2000);
    expect(parseCents('19,27')).toBe(1927);
    expect(parseCents('19,2')).toBe(1920);
    expect(parseCents('0,')).toBe(0);
    expect(parseCents('abc')).toBe(0);
  });
  it('formats cents as Numpad input', () => {
    expect(centsToInput(1927)).toBe('19,27');
    expect(centsToInput(2000)).toBe('20,00');
  });
  it('bounds parseCents input to 9 integer digits and 2 decimals', () => {
    expect(parseCents('999999999,99')).toBe(99_999_999_999);
    expect(Number.isSafeInteger(parseCents('999999999,99'))).toBe(true);
    expect(parseCents('1000000000')).toBe(0);
    expect(parseCents('12345678901234567')).toBe(0);
  });
});

describe('clampInput', () => {
  it('bounds a programmatic entry the way the keypad does', () => {
    expect(clampInput('999999999999')).toBe('999999999');
    expect(clampInput('999999999,999')).toBe('999999999,99');
    expect(clampInput('19.27')).toBe('19,27');
    expect(clampInput(' 20 ')).toBe('20');
    expect(clampInput('12,')).toBe('12,');
  });
  it('gives an empty string for anything that is not a number', () => {
    expect(clampInput('abc')).toBe('');
    expect(clampInput('1,2,3')).toBe('');
    expect(clampInput('-5')).toBe('');
  });
  it('what it returns is what parseCents reads', () => {
    for (const raw of ['999999999999', '000000000123', '999999999,999', '19,27']) {
      const c = clampInput(raw);
      expect(c.split(',')[0]?.length ?? 0).toBeLessThanOrEqual(9);
    }
    expect(parseCents(clampInput('999999999999'))).toBe(99_999_999_900);
  });
});

describe('eurPrecise', () => {
  it('shows up to 4 decimals and trims zeros down to 2', () => {
    expect(eurPrecise(3_456_700)).toBe(`3,4567${NBSP}€`);
    expect(eurPrecise(2_500_000)).toBe(`2,50${NBSP}€`);
    expect(eurPrecise(3_450_000)).toBe(`3,45${NBSP}€`);
    expect(eurPrecise(3_456_000)).toBe(`3,456${NBSP}€`);
    expect(eurPrecise(0)).toBe(`0,00${NBSP}€`);
  });
  it('rounds half away from zero at maxDecimals', () => {
    expect(eurPrecise(3_456_750)).toBe(`3,4568${NBSP}€`);
    expect(eurPrecise(3_456_749)).toBe(`3,4567${NBSP}€`);
    expect(eurPrecise(1_005_000, 2)).toBe(`1,01${NBSP}€`);
    expect(eurPrecise(999_995, 4)).toBe(`1,00${NBSP}€`);
  });
  it('handles negatives, grouping and maxDecimals bounds', () => {
    expect(eurPrecise(-3_456_700)).toBe(`-3,4567${NBSP}€`);
    expect(eurPrecise(-10)).toBe(`0,00${NBSP}€`);
    expect(eurPrecise(1_234_567_123_456, 6)).toBe(`1${NBSP}234${NBSP}567,123456${NBSP}€`);
    expect(eurPrecise(3_456_700, 0)).toBe(`3,46${NBSP}€`);
    expect(eurPrecise(3_456_789, 9)).toBe(`3,456789${NBSP}€`);
  });
  it('rejects floats', () => {
    expect(() => eurPrecise(1.5)).toThrow(TypeError);
    expect(() => eurPrecise(1, 2.5)).toThrow(TypeError);
  });
});
