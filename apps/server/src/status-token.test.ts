import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isStatusToken, parseOrderTokenSecret, signStatusToken, statusKeys } from './status-token';

const SCALAR = 'scalaire-de-test-pour-la-cle-serveur';
const SECRET = 'secret-de-test-tres-long-pour-les-jetons';
/** How tokens were signed before the dedicated key. */
const legacy = createHmac('sha256', SCALAR).update('order-status:S:o1').digest('base64url');

describe('order status tokens', () => {
  it('derive a stable dedicated key when no secret is set, and keep old links working', () => {
    const keys = statusKeys(SCALAR, undefined);
    const token = signStatusToken(keys, 'S', 'o1');
    expect(token).toBe(signStatusToken(statusKeys(SCALAR, undefined), 'S', 'o1'));
    expect(token).not.toBe(legacy);
    expect(isStatusToken(keys, 'S', 'o1', token)).toBe(true);
    expect(isStatusToken(keys, 'S', 'o1', legacy)).toBe(true);
    expect(isStatusToken(keys, 'S', 'o2', token)).toBe(false);
    expect(isStatusToken(keys, 'T', 'o1', legacy)).toBe(false);
  });

  it('use only the secret when set, whatever the server key', () => {
    const keys = statusKeys(SCALAR, SECRET);
    const token = signStatusToken(keys, 'S', 'o1');
    expect(signStatusToken(statusKeys('autre', SECRET), 'S', 'o1')).toBe(token);
    expect(isStatusToken(keys, 'S', 'o1', legacy)).toBe(false);
    expect(isStatusToken(statusKeys(SCALAR, `${SECRET}-2`), 'S', 'o1', token)).toBe(false);
  });

  it('refuses a short secret', () => {
    expect(parseOrderTokenSecret(undefined)).toBeUndefined();
    expect(parseOrderTokenSecret('  ')).toBeUndefined();
    expect(parseOrderTokenSecret(SECRET)).toBe(SECRET);
    expect(() => parseOrderTokenSecret('court')).toThrow(/KILO_ORDER_TOKEN_SECRET/);
  });
});
