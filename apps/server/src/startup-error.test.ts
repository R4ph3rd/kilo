import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { archiveConfig, archiveStamp } from './config';
import { errorCode, errorMessage, hasResetConfigFlag } from './launcher';
import { TEST_DATABASE_URL } from './test-support';

describe('errorCode (K-PLT-124)', () => {
  it('reads a Node errno or a PostgreSQL SQLSTATE', () => {
    expect(errorCode(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }))).toBe('ECONNREFUSED');
    expect(errorCode(Object.assign(new Error('x'), { code: '3D000' }))).toBe('3D000');
    expect(errorCode(Object.assign(new Error('x'), { code: '28P01' }))).toBe('28P01');
  });
  it('looks inside an AggregateError (IPv4 and IPv6 attempts) and cause', () => {
    const inner = Object.assign(new Error('refused'), { code: 'ECONNREFUSED' });
    expect(errorCode(new AggregateError([inner, inner]))).toBe('ECONNREFUSED');
    expect(errorCode(new Error('wrapped', { cause: inner }))).toBe('ECONNREFUSED');
  });
  it('is null without a code, for non errors and for cyclic causes', () => {
    expect(errorCode(new Error('plain'))).toBeNull();
    expect(errorCode('text')).toBeNull();
    expect(errorCode(undefined)).toBeNull();
    const a: { cause?: unknown } = {};
    a.cause = a;
    expect(errorCode(a)).toBeNull();
    expect(errorMessage(new Error('plain')).code).toBeNull();
  });
});

describe('hasResetConfigFlag', () => {
  it('reads --reset-config', () => {
    expect(hasResetConfigFlag(['--launcher', '--reset-config'])).toBe(true);
    expect(hasResetConfigFlag(['--launcher'])).toBe(false);
  });
});

describe('archiveConfig (K-PLT-124)', () => {
  const at = new Date(2026, 11, 17, 9, 5);
  it('formats the stamp YYYYMMDD_HHMM', () => {
    expect(archiveStamp(at)).toBe('20261217_0905');
  });
  it('renames the config, keeping its content, and a second run works', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kilo-cfg-'));
    const path = join(dir, 'kilo-server.json');
    await writeFile(path, '{"version":1,"databaseUrl":"postgres://a@h/kilo"}');
    const first = await archiveConfig(path, at);
    expect(first).toBe(`${path}.archive-20261217_0905`);
    expect(await readFile(first as string, 'utf8')).toContain('postgres://a@h/kilo');
    expect(await readdir(dir)).toEqual(['kilo-server.json.archive-20261217_0905']);
    // No config left: nothing to do.
    expect(await archiveConfig(path, at)).toBeUndefined();
    // A new config archived in the same minute never overwrites the first archive.
    await writeFile(path, '{"second":true}');
    const second = await archiveConfig(path, at);
    expect(second).toBe(`${path}.archive-20261217_0905-2`);
    expect(await readFile(first as string, 'utf8')).toContain('postgres://a@h/kilo');
    expect(await readFile(second as string, 'utf8')).toContain('second');
    expect((await readdir(dir)).sort()).toHaveLength(2);
  });
});

describe('startup error payload', () => {
  it('a refused connection reports ECONNREFUSED', async () => {
    const client = new pg.Client({ connectionString: 'postgres://u:p@127.0.0.1:1/kilo' });
    const err = await client.connect().then(
      () => null,
      (e: unknown) => e,
    );
    expect(errorMessage(err).code).toBe('ECONNREFUSED');
  });
  it.skipIf(!TEST_DATABASE_URL)(
    'a missing database on a reachable PostgreSQL reports 3D000 (no crash loop: one error)',
    async () => {
      const url = new URL(TEST_DATABASE_URL as string);
      url.pathname = '/kilo_missing_k_plt_124';
      const client = new pg.Client({ connectionString: url.toString() });
      const err = await client.connect().then(
        () => null,
        (e: unknown) => e,
      );
      expect(errorMessage(err)).toMatchObject({ type: 'error', code: '3D000' });
    },
  );
  it.skipIf(!TEST_DATABASE_URL)('a wrong password reports 28P01', async () => {
    const url = new URL(TEST_DATABASE_URL as string);
    url.password = 'definitely-wrong';
    const client = new pg.Client({ connectionString: url.toString() });
    const err = await client.connect().then(
      () => null,
      (e: unknown) => e,
    );
    // Servers configured with trust authentication accept any password.
    if (err) expect(['28P01', '28000']).toContain(errorMessage(err).code);
  });
});
