import { describe, expect, it } from 'vitest';
import { aiOptionsFromEnv } from './ai/env';

describe('KILO_AI_FAKE_PROVIDER (K-PLT-149)', () => {
  it('keeps the real provider unless the value is exactly 1', () => {
    for (const value of [undefined, '', '0', 'true'])
      expect(aiOptionsFromEnv({ KILO_AI_FAKE_PROVIDER: value })).toBeUndefined();
  });

  it('uses the fake provider only', () => {
    for (const NODE_ENV of [undefined, 'test', 'development'])
      expect(
        aiOptionsFromEnv({ KILO_AI_FAKE_PROVIDER: '1', NODE_ENV })?.providers?.map((p) => p.id),
      ).toEqual(['fake']);
  });

  it('is refused in production', () => {
    expect(() => aiOptionsFromEnv({ KILO_AI_FAKE_PROVIDER: '1', NODE_ENV: 'production' })).toThrow(
      /production/,
    );
  });
});
