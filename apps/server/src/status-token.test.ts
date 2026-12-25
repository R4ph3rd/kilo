import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isStatusToken, parseOrderTokenSecret, signStatusToken, statusKey } from './status-token';

const SCALAR = 'scalaire-de-test-pour-la-cle-serveur';
const SECRET = 'secret-de-test-tres-long-pour-les-jetons';
/** A token signed with the server key itself: never accepted. */
const raw = createHmac('sha256', SCALAR).update('order-status:S:o1').digest('base64url');

describe('order status tokens', () => {
  it('derive a stable dedicated key when no secret is set', () => {
    const key = statusKey(SCALAR, undefined);
    const token = signStatusToken(key, 'S', 'o1');
    expect(token).toBe(signStatusToken(statusKey(SCALAR, undefined), 'S', 'o1'));
    expect(token).not.toBe(raw);
    expect(isStatusToken(key, 'S', 'o1', token)).toBe(true);
    expect(isStatusToken(key, 'S', 'o1', raw)).toBe(false);
    expect(isStatusToken(key, 'S', 'o2', token)).toBe(false);
    expect(isStatusToken(key, 'T', 'o1', token)).toBe(false);
  });

  it('use only the secret when set, whatever the server key', () => {
    const key = statusKey(SCALAR, SECRET);
    const token = signStatusToken(key, 'S', 'o1');
    expect(signStatusToken(statusKey('autre', SECRET), 'S', 'o1')).toBe(token);
    expect(isStatusToken(key, 'S', 'o1', raw)).toBe(false);
    expect(isStatusToken(statusKey(SCALAR, `${SECRET}-2`), 'S', 'o1', token)).toBe(false);
  });

  it('refuses a short secret', () => {
    expect(parseOrderTokenSecret(undefined)).toBeUndefined();
    expect(parseOrderTokenSecret('  ')).toBeUndefined();
    expect(parseOrderTokenSecret(SECRET)).toBe(SECRET);
    expect(() => parseOrderTokenSecret('court')).toThrow(/KILO_ORDER_TOKEN_SECRET/);
  });
});
