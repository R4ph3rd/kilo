import { describe, expect, it } from 'vitest';
import { readStartupEnv } from './startup-env';

const SECRET = 'x'.repeat(32);

describe('readStartupEnv (K-PLT-153)', () => {
  it('gives the defaults when nothing is set', () => {
    expect(readStartupEnv({})).toEqual({
      storybook: true,
      hosted: false,
      retentionMonths: 24,
      orderTokenSecret: undefined,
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
    ).toEqual({ storybook: false, hosted: true, retentionMonths: 36, orderTokenSecret: SECRET });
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
