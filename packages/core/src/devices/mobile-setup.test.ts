import { describe, expect, it } from 'vitest';
import { encodeSetupPayload, parseSetupPayload, type SetupPayload } from './mobile-setup.js';

const ok: SetupPayload = { url: 'https://kilo.example.fr', code: 'ABCD2345', storeId: 'store-1' };

describe('setup payload', () => {
  it('round-trips', () => {
    for (const p of [
      ok,
      { ...ok, url: 'http://192.168.1.20:3000' },
      { ...ok, url: 'http://kilo-server:3000/base' },
      { ...ok, url: 'http://localhost:3000' },
    ]) {
      expect(parseSetupPayload(encodeSetupPayload(p))).toEqual(p);
    }
  });
  it('has a versioned, stable shape', () => {
    expect(encodeSetupPayload(ok)).toBe(
      'kilo-setup:1?url=https%3A%2F%2Fkilo.example.fr&code=ABCD2345&store=store-1',
    );
  });
  it('refuses to encode bad input', () => {
    expect(() => encodeSetupPayload({ ...ok, url: 'http://example.com' })).toThrow();
    expect(() => encodeSetupPayload({ ...ok, url: 'ftp://10.0.0.1' })).toThrow();
    expect(() => encodeSetupPayload({ ...ok, url: 'https://u:p@kilo.fr' })).toThrow();
    expect(() => encodeSetupPayload({ ...ok, code: 'abcd2345' })).toThrow();
    expect(() => encodeSetupPayload({ ...ok, code: 'ABCD0OIL' })).toThrow();
    expect(() => encodeSetupPayload({ ...ok, storeId: 'a b' })).toThrow();
  });
  it('refuses to parse bad input', () => {
    const good = encodeSetupPayload(ok);
    const bad = [
      '',
      'hello',
      good.replace('kilo-setup:1', 'kilo-setup:2'),
      good.replace('kilo-setup', 'other'),
      good + '&token=secret',
      good + '&code=ZZZZZZZZ',
      'kilo-setup:1?url=https%3A%2F%2Fkilo.fr&code=ABCD2345',
      'kilo-setup:1?url=http%3A%2F%2Fexample.com&code=ABCD2345&store=s',
      'kilo-setup:1?url=https%3A%2F%2Fkilo.fr&code=SHORT&store=s',
      'kilo-setup:1?url=https%3A%2F%2Fkilo.fr&code=ABCD2345&store=a%20b',
      'kilo-setup:1?url=javascript%3Aalert(1)&code=ABCD2345&store=s',
      'x'.repeat(1000),
    ];
    for (const b of bad) expect(() => parseSetupPayload(b), b).toThrow();
    expect(() => parseSetupPayload(undefined as unknown as string)).toThrow();
  });
});
