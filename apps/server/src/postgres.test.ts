import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { MIGRATIONS_DIR, runMigrations } from './migrate';
import { sha256Hex } from './pairing';
import { makeChain, newPostgresRepository, reopen, TEST_DATABASE_URL } from './test-support';

const ADMIN = 'admin-secret';
const tokens = () =>
  new DeviceTokens({
    tokA: { storeId: 'S', deviceId: 'A' },
    tokB: { storeId: 'S', deviceId: 'B' },
  });
const push = (app: ReturnType<typeof buildApp>, t: string, deviceId: string, events: unknown[]) =>
  app.inject({
    method: 'POST',
    url: '/v1/stores/S/events',
    headers: { authorization: `Bearer ${t}` },
    payload: { deviceId, events },
  });

describe.skipIf(!TEST_DATABASE_URL)('PostgreSQL specifics', () => {
  describe('append-only events table (invariants 1 and 10)', () => {
    it('rejects UPDATE, DELETE and TRUNCATE with a raising trigger', async () => {
      const repo = await newPostgresRepository();
      await repo.addAll('S', await makeChain('A', 2));
      const pool = repo.rawPool;
      await expect(pool.query("UPDATE events SET hash = 'x'")).rejects.toThrow(/append-only/);
      await expect(
        pool.query("UPDATE events SET event = '{}'::jsonb WHERE seq = 1"),
      ).rejects.toThrow(/append-only/);
      await expect(pool.query('DELETE FROM events')).rejects.toThrow(/append-only/);
      await expect(pool.query('TRUNCATE events')).rejects.toThrow(/append-only/);
      expect(await repo.head('S')).toBe(2);
      expect((await repo.byId('S', 'A-1'))!.hash).not.toBe('x');
    });

    it('grants nothing to PUBLIC on the business tables', async () => {
      const repo = await newPostgresRepository();
      const { rows } = await repo.rawPool.query<{ priv: string; ok: boolean }>(
        `SELECT p AS priv, has_table_privilege('public', 'events', p) AS ok
         FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) AS p`,
      );
      expect(rows.filter((r) => r.ok)).toEqual([]);
    });

    it('enforces uniqueness of event id and (device, seq) in the schema itself', async () => {
      const repo = await newPostgresRepository();
      const [e] = await makeChain('A', 1);
      await repo.addAll('S', [e!]);
      const insert = (id: string, seq: number) =>
        repo.rawPool.query(
          `INSERT INTO events (store_id, server_seq, event_id, device_id, seq, hash, prev_hash, event)
           VALUES ('S', $1, $2, 'A', $3, 'h', 'p', '{}')`,
          [seq + 10, id, seq],
        );
      await expect(insert('A-1', 5)).rejects.toThrow(/unique/);
      await expect(insert('new', 1)).rejects.toThrow(/unique/);
    });
  });

  describe('concurrent pushes', () => {
    it('keeps both devices intact when two server processes push at once', async () => {
      const repo1 = await newPostgresRepository();
      const repo2 = reopen(repo1);
      const app1 = buildApp({ repository: repo1, tokens: tokens() });
      const app2 = buildApp({ repository: repo2, tokens: tokens() });
      const a = await makeChain('A', 120);
      const b = await makeChain('B', 120);
      const results = await Promise.all([
        push(app1, 'tokA', 'A', a),
        push(app2, 'tokB', 'B', b),
        push(app1, 'tokA', 'A', a), // the same batch retried concurrently
        push(app2, 'tokB', 'B', b.slice(0, 50)),
      ]);
      expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200, 200]);
      const accepted = results.map((r) => (r.json() as { accepted: number }).accepted);
      expect(accepted[0]! + accepted[2]!).toBe(120);
      expect(accepted[1]! + accepted[3]!).toBe(120);
      const all = await repo1.page('S', 0, 1000);
      expect(all.items).toHaveLength(240);
      // serverSeq is gapless and strictly increasing despite the interleaving.
      expect(all.items.map((i) => i.serverSeq)).toEqual(
        Array.from({ length: 240 }, (_, i) => i + 1),
      );
      const verify = await app2.inject({
        method: 'GET',
        url: '/v1/stores/S/verify',
        headers: { authorization: 'Bearer tokA' },
      });
      expect((verify.json() as { ok: boolean }).ok).toBe(true);
    });

    it('lets exactly one of two conflicting forks win', async () => {
      const repo = await newPostgresRepository();
      const app = buildApp({ repository: repo, tokens: tokens() });
      const main = await makeChain('A', 3);
      const fork = await makeChain('A', 3, { tag: 'fork-' });
      const res = await Promise.all([push(app, 'tokA', 'A', main), push(app, 'tokA', 'A', fork)]);
      expect(res.map((r) => r.statusCode).sort()).toEqual([200, 409]);
      expect((await repo.page('S', 0, 100)).items).toHaveLength(3);
    });

    it('pull cursor never skips an event while pushes are in flight', async () => {
      const repo = await newPostgresRepository();
      const app = buildApp({ repository: repo, tokens: tokens() });
      const a = await makeChain('A', 100);
      const b = await makeChain('B', 100);
      let cursor = 0;
      const seen = new Set<string>();
      const pushing = Promise.all([
        ...Array.from({ length: 10 }, (_, i) =>
          push(app, 'tokA', 'A', a.slice(i * 10, i * 10 + 10)),
        ),
        ...Array.from({ length: 10 }, (_, i) =>
          push(app, 'tokB', 'B', b.slice(i * 10, i * 10 + 10)),
        ),
      ]);
      let done = false;
      void pushing.then(() => (done = true));
      while (!done) {
        const page = await repo.page('S', cursor, 7);
        for (const i of page.items) seen.add(i.event.id);
        cursor = page.items.at(-1)?.serverSeq ?? cursor;
      }
      for (const i of (await repo.page('S', cursor, 1000)).items) seen.add(i.event.id);
      const results = await pushing;
      // Out-of-order slices are accepted (gaps allowed); nothing may be lost or skipped.
      expect(results.every((r) => r.statusCode === 200)).toBe(true);
      expect(seen.size).toBe(200);
    });
  });

  describe('restart', () => {
    it('keeps events and cursors after the pool is closed and reopened', async () => {
      const repo = await newPostgresRepository();
      const app = buildApp({ repository: repo, tokens: tokens() });
      await push(app, 'tokA', 'A', await makeChain('A', 5));
      await repo.close();

      const again = reopen(repo);
      const app2 = buildApp({ repository: again, tokens: tokens() });
      expect(await again.head('S')).toBe(5);
      const pull = await app2.inject({
        method: 'GET',
        url: '/v1/stores/S/events?after=2',
        headers: { authorization: 'Bearer tokA' },
      });
      expect(pull.json()).toMatchObject({ cursor: 5, more: false });
      expect((pull.json() as { events: unknown[] }).events).toHaveLength(3);
      // The chain continues where it stopped and a replay is a no-op.
      const more = await makeChain('A', 3, {
        from: 6,
        prev: (await again.bySlot('S', 'A', 5))!.hash,
      });
      expect((await push(app2, 'tokA', 'A', more)).json()).toMatchObject({
        accepted: 3,
        cursor: 8,
      });
      expect((await push(app2, 'tokA', 'A', more)).json()).toMatchObject({
        duplicates: 3,
        cursor: 8,
      });
    });

    it('keeps pairing codes and issued tokens (and revocations) after a restart', async () => {
      const repo = await newPostgresRepository();
      const make = (r: typeof repo) =>
        buildApp({ repository: r, tokens: new DeviceTokens({}), adminToken: ADMIN });
      const app = make(repo);
      const issue = async (a: ReturnType<typeof make>) =>
        (
          await a.inject({
            method: 'POST',
            url: '/admin/pairing-codes',
            headers: { authorization: `Bearer ${ADMIN}` },
            payload: { storeId: 'S', deviceId: 'A' },
          })
        ).json() as { code: string };
      const { code } = await issue(app);
      const spare = await issue(app);
      const paired = await app.inject({ method: 'POST', url: '/pair', payload: { code } });
      const { token } = paired.json() as { token: string };
      await repo.close();

      const again = reopen(repo);
      const app2 = make(again);
      // The token still authenticates.
      const ok = await app2.inject({
        method: 'GET',
        url: '/v1/stores/S/events',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(ok.statusCode).toBe(200);
      // The used code stays used; the unused one still pairs.
      expect(
        (await app2.inject({ method: 'POST', url: '/pair', payload: { code } })).statusCode,
      ).toBe(400);
      expect(
        (await app2.inject({ method: 'POST', url: '/pair', payload: { code: spare.code } }))
          .statusCode,
      ).toBe(200);
      // Revocation is persistent too.
      await app2.inject({
        method: 'POST',
        url: '/admin/devices/A/revoke',
        headers: { authorization: `Bearer ${ADMIN}` },
        payload: {},
      });
      await again.close();
      const third = make(reopen(again));
      const denied = await third.inject({
        method: 'GET',
        url: '/v1/stores/S/events',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(denied.statusCode).toBe(401);
    });

    it('stores only hashes of codes and tokens', async () => {
      const repo = await newPostgresRepository();
      const app = buildApp({ repository: repo, tokens: new DeviceTokens({}), adminToken: ADMIN });
      const { code } = (
        await app.inject({
          method: 'POST',
          url: '/admin/pairing-codes',
          headers: { authorization: `Bearer ${ADMIN}` },
          payload: { storeId: 'S' },
        })
      ).json() as { code: string };
      const { token } = (
        await app.inject({ method: 'POST', url: '/pair', payload: { code } })
      ).json() as { token: string };
      const dump = JSON.stringify([
        (await repo.rawPool.query('SELECT * FROM pairing_codes')).rows,
        (await repo.rawPool.query('SELECT * FROM device_tokens')).rows,
      ]);
      expect(dump).not.toContain(code);
      expect(dump).not.toContain(token);
      expect(dump).toContain(sha256Hex(token));
    });
  });

  describe('migrations', () => {
    it('records every file in schema_migrations and is idempotent', async () => {
      const repo = await newPostgresRepository();
      const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
      const names = async () =>
        (
          await repo.rawPool.query<{ name: string }>(
            'SELECT name FROM schema_migrations ORDER BY name',
          )
        ).rows.map((r) => r.name);
      expect(await names()).toEqual(files);
      const second = await runMigrations(repo.rawPool);
      expect(second.applied).toEqual([]);
      expect(second.skipped).toEqual(files);
      expect(await names()).toEqual(files);
    });

    it('applies a later migration on a database that already holds data', async () => {
      const repo = await newPostgresRepository();
      await repo.addAll('S', await makeChain('A', 4));
      const dir = await mkdtemp(join(tmpdir(), 'kilo-mig-'));
      try {
        await cp(fileURLToPath(MIGRATIONS_DIR), dir, { recursive: true });
        const extra = join(dir, '0003_extra.sql');
        const { writeFile } = await import('node:fs/promises');
        await writeFile(extra, 'ALTER TABLE device_tokens ADD COLUMN note text;\n');
        const res = await runMigrations(repo.rawPool, dir);
        expect(res.applied).toEqual(['0003_extra.sql']);
        expect(await repo.head('S')).toBe(4);
        expect((await repo.byId('S', 'A-3'))!.seq).toBe(3);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });

    it('rolls a failing migration back entirely and refuses a modified applied file', async () => {
      const repo = await newPostgresRepository();
      const dir = await mkdtemp(join(tmpdir(), 'kilo-mig-'));
      const { writeFile } = await import('node:fs/promises');
      try {
        await cp(fileURLToPath(MIGRATIONS_DIR), dir, { recursive: true });
        await writeFile(
          join(dir, '0003_bad.sql'),
          'CREATE TABLE half_done (id int);\nSELECT * FROM does_not_exist;\n',
        );
        await expect(runMigrations(repo.rawPool, dir)).rejects.toThrow(/0003_bad.sql failed/);
        const t = await repo.rawPool.query("SELECT to_regclass('half_done') AS t");
        expect(t.rows[0]!.t).toBeNull();
        await rm(join(dir, '0003_bad.sql'));
        await writeFile(join(dir, '0001_events.sql'), '-- tampered\n');
        await expect(runMigrations(repo.rawPool, dir)).rejects.toThrow(
          /modified after being applied/,
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  });
});
