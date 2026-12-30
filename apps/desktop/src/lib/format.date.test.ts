import { describe, expect, it } from 'vitest';
import { isoFromFr } from './format';

describe('isoFromFr and the calendar (review F1)', () => {
  it.each([
    '31/02/2027',
    '29/02/2027',
    '31/04/2027',
    '00/01/2027',
    '12/13/2027',
    '2027-13-45',
    '2027-02-31',
  ])('refuses %s, a date that does not exist', (text) => {
    expect(isoFromFr(text)).toBeNull();
  });

  it.each([
    ['29/02/2028', '2028-02-29'],
    ['31/12/2027', '2027-12-31'],
    ['2027-04-30', '2027-04-30'],
    ['', ''],
  ])('reads « %s »', (text, iso) => {
    expect(isoFromFr(text)).toBe(iso);
  });
});
