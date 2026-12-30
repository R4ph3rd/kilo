import { describe, expect, it } from 'vitest';
import { DEVICE_TOKENS_MESSAGE } from './auth';
import {
  databaseUrlMessage,
  PORT_MESSAGE,
  readStartupEnv,
  TRUST_PROXY_MESSAGE,
} from './startup-env';

const SECRET = 'x'.repeat(32);

function failure(env: NodeJS.ProcessEnv): Error {
  try {
    readStartupEnv(env);
  } catch (err) {
    return err as Error;
  }
  throw new Error('expected readStartupEnv to throw');
}

describe('readStartupEnv (K-PLT-153)', () => {
  it('gives the defaults when nothing is set', () => {
    expect(readStartupEnv({})).toEqual({
      storybook: true,
      hosted: false,
      retentionMonths: 24,
      orderTokenSecret: undefined,
      tokens: expect.objectContaining({ size: 0 }),
      trustProxy: false,
      port: undefined,
    });
  });

  it('reads valid values', () => {
    expect(
      readStartupEnv({
        KILO_STORYBOOK: 'non',
        KILO_HOSTED: '1',
        KILO_PII_RETENTION_MONTHS: '36',
        KILO_ORDER_TOKEN_SECRET: SECRET,
      }),
    ).toMatchObject({
      storybook: false,
      hosted: true,
      retentionMonths: 36,
      orderTokenSecret: SECRET,
    });
  });

  it.each([
    ['KILO_STORYBOOK', 'vrai'],
    ['KILO_HOSTED', 'oui'],
    ['KILO_PII_RETENTION_MONTHS', '0'],
    ['KILO_ORDER_TOKEN_SECRET', 'secret-trop-court'],
  ])('rejects an invalid %s with one French line naming it', (name, value) => {
    let message = '';
    try {
      readStartupEnv({ [name]: value });
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message.startsWith(`${name} : `)).toBe(true);
    expect(message).toContain('le serveur ne démarre pas');
    expect(message).not.toContain('\n');
    // A rejected secret is never written to the log.
    expect(message).not.toContain('secret-trop-court');
  });
});

describe('readStartupEnv: KILO_DEVICE_TOKENS (K-PLT-159)', () => {
  it('reads a valid map, or nothing', () => {
    const { tokens } = readStartupEnv({
      KILO_DEVICE_TOKENS: '{"tok-1":{"storeId":"S","deviceId":"D"}}',
    });
    expect(tokens.lookup('tok-1')).toEqual({ storeId: 'S', deviceId: 'D' });
    expect(readStartupEnv({ KILO_DEVICE_TOKENS: '' }).tokens.size).toBe(0);
  });

  it.each([
    ['not JSON', 'zQ7xW9kJ2vB5'],
    ['truncated JSON', '{"zQ7xW9kJ2vB5":{"storeId":"S"'],
    ['single quotes', "{'zQ7xW9kJ2vB5':1}"],
    ['an array', '["zQ7xW9kJ2vB5"]'],
    ['a string', '"zQ7xW9kJ2vB5"'],
    ['null', 'null'],
    ['an entry without deviceId', '{"zQ7xW9kJ2vB5":{"storeId":"S"}}'],
    ['a null entry', '{"zQ7xW9kJ2vB5":null}'],
  ])('rejects %s without quoting it', (_label, value) => {
    const err = failure({ KILO_DEVICE_TOKENS: value });
    expect(err.message).toBe(DEVICE_TOKENS_MESSAGE);
    expect(err.message).not.toContain('\n');
    expect(err.message).not.toContain('zQ7x');
    // A `JSON.parse` error kept as cause would be printed with the value.
    expect(err.cause).toBeUndefined();
  });
});

describe('readStartupEnv: KILO_TRUST_PROXY and PORT (K-PLT-159)', () => {
  it.each([
    ['true', true],
    ['false', false],
    ['2', 2],
    ['10.0.0.0/8, 127.0.0.1', ['10.0.0.0/8', '127.0.0.1']],
    ['loopback,::1', ['loopback', '::1']],
  ])('accepts KILO_TRUST_PROXY=%s', (value, expected) => {
    expect(readStartupEnv({ KILO_TRUST_PROXY: value }).trustProxy).toEqual(expected);
  });

  it.each(['maybe', 'TRUE', '10.0.0.0/99', '127.0.0.1,oui'])(
    'rejects KILO_TRUST_PROXY=%s',
    (value) => {
      expect(failure({ KILO_TRUST_PROXY: value }).message).toBe(TRUST_PROXY_MESSAGE);
    },
  );

  it.each([
    ['3000', 3000],
    ['0', 0],
    [' 8080 ', 8080],
    ['65535', 65535],
    ['', 0],
  ])('accepts PORT=%j', (value, expected) => {
    expect(readStartupEnv({ PORT: value }).port).toBe(expected);
  });

  it.each(['abc', '-1', '65536', '3000.5', '80a'])('rejects PORT=%s', (value) => {
    expect(failure({ PORT: value }).message).toBe(PORT_MESSAGE);
  });
});

describe.each(['KILO_DATABASE_URL', 'KILO_MIGRATION_DATABASE_URL'])(
  'readStartupEnv: %s (K-PLT-159)',
  (name) => {
    it.each([
      'postgres://kilo:motdepasse@localhost:5432/kilo',
      'postgresql://kilo:p%40ss@db.example/kilo?sslmode=require',
      '/var/run/postgresql kilo',
      '',
    ])('accepts %j', (value) => {
      expect(() => readStartupEnv({ [name]: value })).not.toThrow();
    });

    it.each([
      'postgres://kilo:zQ7x#W9kJ@localhost/kilo',
      'postgres://kilo:zQ7x/W9kJ@localhost/kilo',
      'postgres://kilo:zQ7xW9kJ@[hote',
    ])('rejects %s without quoting it', (value) => {
      const err = failure({ [name]: value });
      expect(err.message).toBe(databaseUrlMessage(name));
      expect(err.message).not.toContain('zQ7x');
      expect(err.cause).toBeUndefined();
    });
  },
);
