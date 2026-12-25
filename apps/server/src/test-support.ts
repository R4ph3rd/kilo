import { randomBytes } from 'node:crypto';
import { GENESIS_HASH, hashEvent, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import pg from 'pg';
import { afterAll, beforeEach, describe } from 'vitest';
import { runMigrations } from './migrate.js';
import { PostgresRepository } from './postgres-repository.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';

/** Throwaway database only. Never point this at a real one. */
export const TEST_DATABASE_URL = process.env.KILO_TEST_DATABASE_URL;

if (!TEST_DATABASE_URL) {
  console.warn(
    '[kilo/server] KILO_TEST_DATABASE_URL is not set: PostgreSQL tests are SKIPPED. ' +
      'Run scripts/dev-postgres.sh and export the URL it prints (see docs/harness/CI.md).',
  );
}

const schemas: string[] = [];
const repos: PostgresRepository[] = [];

/** A PostgresRepository on a brand new schema (all migrations applied). */
export async function newPostgresRepository(): Promise<PostgresRepository> {
  if (!TEST_DATABASE_URL) throw new Error('KILO_TEST_DATABASE_URL is not set');
  const schema = `t_${randomBytes(6).toString('hex')}`;
  const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
  } finally {
    await admin.end();
  }
  schemas.push(schema);
  // Small, short-lived pools: test files run in parallel against one server (100 connections).
  const config = {
    connectionString: TEST_DATABASE_URL,
    options: `-c search_path=${schema}`,
    max: 4,
    idleTimeoutMillis: 500,
  };
  const repo = new PostgresRepository(config);
  repos.push(repo);
  await runMigrations(repo.rawPool);
  return repo;
}

/** Reopens a repository on the schema of an existing one (restart simulation). */
export function reopen(repo: PostgresRepository): PostgresRepository {
  const schema = schemas[repos.indexOf(repo)]!;
  const again = new PostgresRepository({
    connectionString: TEST_DATABASE_URL,
    options: `-c search_path=${schema}`,
  });
  repos.push(again);
  schemas.push(schema);
  return again;
}

afterAll(async () => {
  await Promise.all(repos.map((r) => r.close().catch(() => undefined)));
  if (!TEST_DATABASE_URL || schemas.length === 0) return;
  const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  try {
    for (const s of new Set(schemas)) await admin.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  } finally {
    await admin.end();
  }
});

let current: () => Promise<ServerEventRepository> = async () => new MemoryServerEventRepository();

/** Fresh repository of the implementation under test. */
export const newRepo = (): Promise<ServerEventRepository> => current();

/** Runs `body` once per repository implementation (memory always, PostgreSQL when configured). */
export function describeRepos(title: string, body: () => void): void {
  describe(`${title} [memory]`, () => {
    beforeEach(() => {
      current = async () => new MemoryServerEventRepository();
    });
    body();
  });
  describe.skipIf(!TEST_DATABASE_URL)(`${title} [postgres]`, () => {
    beforeEach(() => {
      current = newPostgresRepository;
    });
    body();
  });
}

/** A valid hash-chained run of `n` events for one device. */
export async function makeChain(
  deviceId: string,
  n: number,
  opts: { storeId?: string; from?: number; prev?: string; tag?: string } = {},
): Promise<KiloEvent[]> {
  const out: KiloEvent[] = [];
  let prevHash = opts.prev ?? GENESIS_HASH;
  for (let seq = opts.from ?? 1; seq < (opts.from ?? 1) + n; seq++) {
    const unhashed = {
      id: `${deviceId}-${opts.tag ?? ''}${seq}`,
      storeId: opts.storeId ?? 'S',
      deviceId,
      seq,
      at: '2026-01-05T09:00:00.000Z',
      actor: 'u1',
      type: 'settings.changed',
      payload: { key: 'k', value: seq },
    } as UnhashedEvent;
    const hash = await hashEvent(prevHash, unhashed);
    out.push({ ...unhashed, prevHash, hash } as KiloEvent);
    prevHash = hash;
  }
  return out;
}
