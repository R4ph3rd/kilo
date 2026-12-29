import { describe, expect, it } from 'vitest';
import { embeddedSettings, isEmbeddedMode } from './embedded';

const ok = {
  KILO_DATA_DIR: '/data',
  KILO_EMBEDDED_SUPERUSER_URL: 'postgres://postgres:secretpw@127.0.0.1:54321/postgres',
};

describe('embedded mode settings', () => {
  it('is on with the flag or the variable', () => {
    expect(isEmbeddedMode(['--embedded-db'], {})).toBe(true);
    expect(isEmbeddedMode([], { KILO_EMBEDDED_DB: '1' })).toBe(true);
    expect(isEmbeddedMode([], { KILO_EMBEDDED_DB: '0' })).toBe(false);
    expect(isEmbeddedMode(['--launcher'], {})).toBe(false);
  });

  it('puts the config in the data folder unless KILO_CONFIG is set', () => {
    expect(embeddedSettings(ok).configPath).toBe('/data/kilo-server.json');
    expect(embeddedSettings({ ...ok, KILO_CONFIG: '/c.json' }).configPath).toBe('/c.json');
  });

  it('refuses a missing folder, a remote superuser and a configured database URL', () => {
    const bad = [
      { ...ok, KILO_DATA_DIR: undefined },
      { ...ok, KILO_EMBEDDED_SUPERUSER_URL: undefined },
      { ...ok, KILO_EMBEDDED_SUPERUSER_URL: 'postgres://p:secretpw@10.0.0.2/postgres' },
      { ...ok, KILO_EMBEDDED_SUPERUSER_URL: `${ok.KILO_EMBEDDED_SUPERUSER_URL}?host=10.0.0.2` },
      { ...ok, KILO_DATABASE_URL: 'postgres://a@127.0.0.1/kilo' },
    ];
    for (const env of bad) {
      expect(() => embeddedSettings(env)).toThrow(/embedded mode/);
      expect(() => embeddedSettings(env)).not.toThrow(/secretpw/);
    }
  });
});
