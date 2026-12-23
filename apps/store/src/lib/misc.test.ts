import { describe, expect, it } from 'vitest';
import { parseHours, splitAddress } from './footer';
import { frDate } from './format';
import { href, parseRoute } from './route';

describe('routes', () => {
  it('round-trips hrefs', () => {
    expect(parseRoute(href.category('Thés et cafés'))).toEqual({
      name: 'category',
      id: 'Thés et cafés',
    });
    expect(parseRoute(href.search('a b'))).toEqual({ name: 'search', q: 'a b' });
    expect(parseRoute(href.product('p1'))).toEqual({ name: 'product', id: 'p1' });
    expect(parseRoute(href.offer('o1'))).toEqual({ name: 'offer', id: 'o1' });
    expect(parseRoute('#/panier')).toEqual({ name: 'cart' });
    expect(parseRoute('')).toEqual({ name: 'home' });
  });
});

describe('footer and dates', () => {
  it('parses free-text hours', () => {
    expect(parseHours('Lun 14h-19h, Mar-Sam 9h30-19h30, Dim fermé')).toEqual([
      { days: 'Lun', hours: '14h-19h' },
      { days: 'Mar-Sam', hours: '9h30-19h30' },
      { days: 'Dim', hours: 'Fermé' },
    ]);
    // Week order: Lundi first, whatever the order of the text.
    expect(parseHours('Dimanche 9h-13h\nMardi au samedi 9h-19h\nLundi Fermé')).toEqual([
      { days: 'Lundi', hours: 'Fermé' },
      { days: 'Mardi au samedi', hours: '9h-19h' },
      { days: 'Dimanche', hours: '9h-13h' },
    ]);
    expect(parseHours('Sur rendez-vous')).toEqual([{ days: 'Sur rendez-vous', hours: '' }]);
    expect(splitAddress('1 rue A\n69001 Lyon')).toEqual(['1 rue A', '69001 Lyon']);
  });
  it('formats dates in Paris time', () => {
    expect(frDate('2026-12-31T23:30:00.000Z')).toBe('01/01/2027');
  });
});
