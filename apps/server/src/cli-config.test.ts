import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { runBackupCli } from './backup';
import { resolveDatabaseSettings, type ServerConfig } from './config';
import { missingRoleInstructions, runRestoreCli } from './restore';
import { setupModeBanner } from './setup-banner';
import { ensureSoftwareVersion, rootPackageVersion } from './version';

const file: ServerConfig = {
  version: 1,
  databaseUrl: 'postgres://kilo_app@h/kilo',
  migrationDatabaseUrl: 'postgres://kilo_owner@h/kilo',
};

describe('resolveDatabaseSettings (shared by server, backup, restore)', () => {
  it('uses the owner URL of the config file with the recommended install', () => {
    expect(resolveDatabaseSettings({}, file)).toEqual({
      appUrl: 'postgres://kilo_app@h/kilo',
      ownerUrl: 'postgres://kilo_owner@h/kilo',
    });
  });
  it('env wins over the file; the file owner URL is ignored when the app URL is in env', () => {
    expect(
      resolveDatabaseSettings({ KILO_DATABASE_URL: 'postgres://env@h/x' }, file).ownerUrl,
    ).toBe('postgres://env@h/x');
    expect(
      resolveDatabaseSettings(
        {
          KILO_DATABASE_URL: 'postgres://env@h/x',
          KILO_MIGRATION_DATABASE_URL: 'postgres://o@h/x',
        },
        file,
      ).ownerUrl,
    ).toBe('postgres://o@h/x');
    expect(
      resolveDatabaseSettings({ KILO_MIGRATION_DATABASE_URL: 'postgres://o@h/x' }, file).ownerUrl,
    ).toBe('postgres://o@h/x');
  });
  it('falls back to the application URL, and to nothing in setup mode', () => {
    expect(
      resolveDatabaseSettings({}, { version: 1, databaseUrl: 'postgres://a@h/k' }).ownerUrl,
    ).toBe('postgres://a@h/k');
    expect(
      resolveDatabaseSettings({ KILO_DATABASE_URL: 'postgres://a@h/k' }, undefined).ownerUrl,
    ).toBe('postgres://a@h/k');
    expect(resolveDatabaseSettings({}, undefined)).toEqual({
      appUrl: undefined,
      ownerUrl: undefined,
    });
  });
});

describe('CLI configuration', () => {
  it('usage (2) when nothing is configured, with or without a file argument', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await runBackupCli(['out.jsonl'], {}, null)).toBe(2);
    expect(await runRestoreCli(['in.jsonl'], {}, null)).toBe(2);
    err.mockRestore();
  });
  it('a configured database without a file argument is still a usage error', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await runBackupCli([], {}, file)).toBe(2);
    expect(await runRestoreCli(['--without-app-role'], {}, file)).toBe(2);
    err.mockRestore();
  });
});

describe('restore refusal text', () => {
  it('names the SQL to run first and the installer', () => {
    const text = missingRoleInstructions();
    expect(text).toContain('Nothing was written');
    expect(text).toContain('CREATE ROLE kilo_owner');
    expect(text).toContain('CREATE ROLE kilo_app');
    expect(text).toContain('Installer le serveur du magasin');
  });
});

describe('setup mode console', () => {
  it('points to the Kilo app, not to a /setup page', () => {
    const lines = setupModeBanner({ port: 3000, token: 'TOK', addresses: ['192.168.1.20'] });
    const text = lines.join('\n');
    expect(text).toContain('« Installer le serveur du magasin »');
    expect(text).toContain('http://192.168.1.20:3000');
    expect(text).toContain('Setup token (one time, keep it private): TOK');
    expect(text).not.toContain('/setup');
  });
  it('falls back to localhost without a network address', () => {
    expect(setupModeBanner({ port: 8080, token: 't', addresses: [] }).join('\n')).toContain(
      'http://localhost:8080',
    );
  });
});

describe('software version without shell substitution', () => {
  it('scripts carry no $(...)', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      scripts: Record<string, string>;
    };
    for (const [name, cmd] of Object.entries(pkg.scripts)) {
      expect(cmd, name).not.toContain('$(');
    }
  });
  it('is read from the root package.json when the variable is unset', () => {
    const root = JSON.parse(
      readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
    ) as { version: string };
    expect(rootPackageVersion()).toBe(root.version);
    const env: NodeJS.ProcessEnv = {};
    ensureSoftwareVersion(env);
    expect(env.KILO_SOFTWARE_VERSION).toBe(root.version);
    const set: NodeJS.ProcessEnv = { KILO_SOFTWARE_VERSION: '9.9.9' };
    ensureSoftwareVersion(set);
    expect(set.KILO_SOFTWARE_VERSION).toBe('9.9.9');
  });
});
