import { describe, expect, it } from 'vitest';
import { JOIN_DEVICE_ROLES, normalizeDeviceName, normalizeJoinCode } from './join.js';

describe('join contract', () => {
  it('maps the three join roles to device roles', () => {
    expect(JOIN_DEVICE_ROLES).toEqual({
      till: 'register',
      'back-office': 'manager',
      phone: 'mobile',
    });
  });

  it('keeps leading zeros and accepts spaces and dashes', () => {
    expect(normalizeJoinCode('004 512')).toBe('004512');
    expect(normalizeJoinCode('004-512')).toBe('004512');
    for (const bad of ['4512', '0045123', 'abcdef', 4512, undefined]) {
      expect(normalizeJoinCode(bad)).toBeUndefined();
    }
  });

  it('checks the device name', () => {
    expect(normalizeDeviceName('  Caisse 2 ')).toBe('Caisse 2');
    for (const bad of ['', '  ', 'a\nb', 'x'.repeat(61), 3]) {
      expect(normalizeDeviceName(bad)).toBeUndefined();
    }
  });
});
