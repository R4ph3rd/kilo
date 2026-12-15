import { describe, expect, it } from 'vitest';
import { matchesName, normalizeText } from './search';
import { microsToInput, parsePriceMicros } from './format';

describe('parsePriceMicros', () => {
  it.each([
    ['12,50', 12_500_000],
    ['3,4567', 3_456_700],
    ['3.4567', 3_456_700],
    ['1 234,5', 1_234_500_000],
    ['0', 0],
    ['7', 7_000_000],
  ])('accepts %s', (text, micros) => {
    expect(parsePriceMicros(text)).toEqual({ ok: true, micros });
  });
  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['abc', 'invalid'],
    ['12,3x', 'invalid'],
    ['3,', 'invalid'],
    ['-4', 'negative'],
    ['3,45678', 'decimals'],
    ['3,459 1', 'invalid'],
    ['1234567890', 'invalid'],
  ])('refuses %j as %s, never 0', (text, error) => {
    expect(parsePriceMicros(text)).toEqual({ ok: false, error });
  });
  it('round-trips up to 4 decimals exactly', () => {
    for (const micros of [2_345_000, 3_456_700, 12_500_000, 100, 10_000]) {
      expect(parsePriceMicros(microsToInput(micros))).toEqual({ ok: true, micros });
    }
    expect(microsToInput(2_345_000)).toBe('2,345');
    expect(microsToInput(12_500_000)).toBe('12,50');
  });
});

describe('name search', () => {
  it('ignores accents, case and spacing', () => {
    expect(normalizeText('  Café  MOULU ')).toBe('cafe moulu');
    expect(matchesName('Café moulu 250 g', 'cafe MOUL')).toBe(true);
    expect(matchesName('Café moulu', 'thé')).toBe(false);
    expect(matchesName('Café', '')).toBe(false);
  });
});
