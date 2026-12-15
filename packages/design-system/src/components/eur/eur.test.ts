import { describe, expect, it } from 'vitest';
import { eur } from './eur';

const NBSP = ' ';

describe('eur', () => {
  it('formats with a decimal comma and a non-breaking space before the symbol', () => {
    expect(eur(6.3)).toBe(`6,30${NBSP}€`);
    expect(eur(0)).toBe(`0,00${NBSP}€`);
  });
  it('groups thousands with a non-breaking space', () => {
    expect(eur(1451.05)).toBe(`1${NBSP}451,05${NBSP}€`);
  });
  it('always shows two decimals and rounds', () => {
    expect(eur(19.274)).toBe(`19,27${NBSP}€`);
    expect(eur(3)).toBe(`3,00${NBSP}€`);
  });
  it('never contains a regular or narrow space', () => {
    expect(eur(12345.6)).not.toMatch(/[ \u202f]/);
  });
});
