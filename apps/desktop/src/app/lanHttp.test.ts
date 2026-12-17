import { describe, expect, it } from 'vitest';
import { isPlainHttpLan } from './lanHttp';

describe('isPlainHttpLan', () => {
  it.each([
    'http://10.154.229.27:3000',
    'http://192.168.1.5',
    'http://172.16.0.1:3000',
    'http://172.31.255.254',
    'http://169.254.1.1',
    'http://caisse.local:3000',
  ])('accepts %s', (u) => expect(isPlainHttpLan(u)).toBe(true));
  it.each([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://10.0.0.1',
    'http://kilo.example',
    'http://172.32.0.1',
    'http://100.64.0.1',
    'http://127.1.2.3',
    'http://[::1]:3000',
    'http://localhost.:3000',
    'http://LOCALHOST.:3000',
    'http://127.0.0.1.:3000',
    'http://8.8.8.8',
    'nonsense',
  ])('rejects %s', (u) => expect(isPlainHttpLan(u)).toBe(false));
});
