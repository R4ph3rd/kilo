import { describe, expect, it } from 'vitest';
import { assertSecureServerUrl, isLanHost } from './transport.js';

// The table-driven isLanHost rules live in @kilo/core (lan-host.test.ts). Here: the re-export and
// the URL-level policy built on it.
describe('isLanHost re-export', () => {
  it('is the core rule', () => {
    expect(isLanHost('192.168.1.20')).toBe(true);
    expect(isLanHost('100.64.0.1')).toBe(false);
  });
});

describe('assertSecureServerUrl', () => {
  it.each([
    'localhost',
    '127.0.0.1',
    '[::1]',
    '10.154.229.27',
    '172.31.255.254',
    'caisse.local',
    'kilo-server',
  ])('allows http to %s', (h) => {
    expect(() => assertSecureServerUrl(`http://${h}:3000`)).not.toThrow();
  });
  it.each(['8.8.8.8', '172.32.0.1', '100.64.0.1', '[2606:4700::1111]', 'kilo.example'])(
    'refuses http to %s',
    (h) => {
      const host = h.includes(':') && !h.startsWith('[') ? `[${h}]` : h;
      expect(() => assertSecureServerUrl(`http://${host}:3000`)).toThrow();
    },
  );
  it('allows https anywhere', () => {
    expect(() => assertSecureServerUrl('https://kilo.example')).not.toThrow();
  });
  it('refuses other schemes and garbage', () => {
    expect(() => assertSecureServerUrl('ftp://10.0.0.1')).toThrow();
    expect(() => assertSecureServerUrl('ws://10.0.0.1')).toThrow();
    expect(() => assertSecureServerUrl('not a url')).toThrow('Invalid');
  });
  it('names the rule in the error', () => {
    expect(() => assertSecureServerUrl('http://kilo.example')).toThrow(/https.*192\.168/);
  });
});
