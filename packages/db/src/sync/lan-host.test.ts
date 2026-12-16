import { describe, expect, it } from 'vitest';
import { assertSecureServerUrl, isLanHost } from './transport.js';

const accepted = [
  'localhost',
  'LOCALHOST',
  '127.0.0.1',
  '127.5.6.7',
  '::1',
  '[::1]',
  '10.0.0.1',
  '10.154.229.27',
  '172.16.0.1',
  '172.31.255.254',
  '192.168.1.20',
  '169.254.10.10',
  'fd00::1',
  '[fd00::1]',
  'fc00::1',
  'fe80::1',
  '[febf::1]',
  'caisse.local',
  'caisse.local.',
  'kilo-server',
];
const refused = [
  '',
  '8.8.8.8',
  '172.15.0.1',
  '172.32.0.1',
  '192.167.1.1',
  '192.169.1.1',
  '11.0.0.1',
  '169.253.1.1',
  '126.0.0.1',
  '100.64.0.1',
  '100.127.255.255',
  '2001:db8::1',
  '[2606:4700::1111]',
  'fe00::1',
  'fec0::1',
  'kilo.example',
  'serveur.magasin.lan',
  'local.example.com',
  'evil.local.example.com',
  '999.1.1.1',
];

describe('isLanHost', () => {
  it.each(accepted)('accepts %s', (h) => expect(isLanHost(h)).toBe(true));
  it.each(refused)('refuses %j', (h) => expect(isLanHost(h)).toBe(false));
});

describe('assertSecureServerUrl', () => {
  it.each(accepted.filter((h) => h !== '' && !h.endsWith('.')))('allows http to %s', (h) => {
    const host = h.includes(':') && !h.startsWith('[') ? `[${h}]` : h;
    expect(() => assertSecureServerUrl(`http://${host}:3000`)).not.toThrow();
  });
  it.each(refused.filter((h) => h !== ''))('refuses http to %s', (h) => {
    const host = h.includes(':') && !h.startsWith('[') ? `[${h}]` : h;
    let threw = false;
    try {
      assertSecureServerUrl(`http://${host}:3000`);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });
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
