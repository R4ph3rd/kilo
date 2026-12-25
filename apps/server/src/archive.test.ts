// FISCAL: signed monthly archive and offline verification (K-PLT-038).
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  GENESIS_HASH,
  WebCryptoSigner,
  canonicalClosure,
  canonicalJson,
  canonicalTicket,
  computeZ,
  hashEvent,
  parseArchive,
  serializeArchive,
  signRecord,
  sumClosureTotals,
  type KiloEvent,
  type Sale,
  type UnhashedEvent,
} from '@kilo/core';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ensureMonthArchive, loadServerSigner, type MonthClosedEvent } from './archive';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { runVerifyArchiveCli, verifyArchive } from './verify-archive';
import { TEST_DATABASE_URL, describeRepos, newPostgresRepository, newRepo } from './test-support';

const admin = { authorization: 'Bearer admin-secret' };
const device = { authorization: 'Bearer tok-A' };
const NOW = Date.parse('2026-04-02T08:00:00.000Z');

/** Signed March chain of device A: key, 2 tickets, Z, JET, month closure, JET, then an April event. */
async function marchChain(deviceId = 'A'): Promise<KiloEvent[]> {
  const signer = await WebCryptoSigner.generate();
  const at = '2026-03-10T09:00:00.000Z';
  const mk = (total: number, n: number, prev: string, grand: number): Sale => ({
    id: `s${n}`,
    at,
    lines: [],
    totalMicros: total as never,
    payments: [{ method: 'cash', amountMicros: total as never }],
    ticketNumber: n,
    deviceId,
    businessDay: '2026-03-10',
    vat: [
      {
        vatBps: 550 as never,
        baseHtMicros: 0 as never,
        vatMicros: 0 as never,
        ttcMicros: total as never,
      },
    ],
    grandTotalMicros: grand as never,
    prevSignature: prev,
  });
  const sign = async (s: Sale): Promise<Sale> => ({
    ...s,
    signature: await signRecord(signer, canonicalTicket(s), s.prevSignature ?? ''),
  });
  const s1 = await sign(mk(5_000_000, 1, '', 5_000_000));
  const s2 = await sign(mk(2_500_000, 2, s1.signature as string, 7_500_000));
  const z = computeZ({
    sales: [s1, s2].map((s) => ({ totalMicros: s.totalMicros, payments: s.payments, vat: s.vat! })),
    refunds: [],
    openingFloatMicros: 0,
  });
  const grand = {
    salesCount: 2,
    refundsCount: 0,
    salesTotalMicros: z.salesTotalMicros,
    refundsTotalMicros: 0,
    netTotalMicros: z.netTotalMicros,
  };
  const out: KiloEvent[] = [];
  let prevHash = GENESIS_HASH;
  const push = async (d: { type: string; payload: unknown }, when = at): Promise<void> => {
    const e = {
      id: `${deviceId}-${out.length + 1}`,
      storeId: 'S',
      deviceId,
      seq: out.length + 1,
      at: when,
      actor: 'u',
      ...d,
    } as UnhashedEvent;
    const hash = await hashEvent(prevHash, e);
    out.push({ ...e, prevHash, hash } as KiloEvent);
    prevHash = hash;
  };
  await push({
    type: 'device.key_registered',
    payload: { deviceId, publicKeyJwk: signer.publicKeyJwk, algorithm: 'ECDSA-P256-SHA256' },
  });
  await push({ type: 'sale.completed', payload: { sale: s1 } });
  await push({ type: 'sale.completed', payload: { sale: s2 } });
  const day = {
    day: '2026-03-10',
    salesCount: 2,
    totalMicros: z.salesTotalMicros,
    deviceId,
    z,
    grand,
    headHash: prevHash,
  };
  const daySig = await signRecord(signer, canonicalClosure('day', day), '');
  await push({ type: 'day.closed', payload: { ...day, signature: daySig, prevSignature: '' } });
  await push({ type: 'tech.event', payload: { kind: 'closure', detail: 'day 2026-03-10' } });
  const month = {
    month: '2026-03',
    salesCount: 2,
    totalMicros: z.salesTotalMicros,
    totals: sumClosureTotals([z]),
    grand,
    deviceId,
    headHash: prevHash,
  };
  const monthSig = await signRecord(signer, canonicalClosure('month', month), daySig);
  const closedAt = '2026-04-01T06:00:00.000Z';
  await push(
    { type: 'month.closed', payload: { ...month, signature: monthSig, prevSignature: daySig } },
    closedAt,
  );
  await push(
    { type: 'tech.event', payload: { kind: 'closure', detail: 'month 2026-03' } },
    closedAt,
  );
  await push(
    { type: 'settings.changed', payload: { key: 'k', value: 1 } },
    '2026-04-02T07:00:00.000Z',
  );
  return out;
}

async function rehash(events: KiloEvent[]): Promise<KiloEvent[]> {
  let prev = GENESIS_HASH;
  const out: KiloEvent[] = [];
  for (const e of events) {
    const { hash: _h, prevHash: _p, ...rest } = e;
    void _h;
    void _p;
    const hash = await hashEvent(prev, rest as UnhashedEvent);
    out.push({ ...e, prevHash: prev, hash } as KiloEvent);
    prev = hash;
  }
  return out;
}

let chain: KiloEvent[];
beforeAll(async () => {
  chain = await marchChain();
});

async function setup() {
  const repository = await newRepo();
  const app = buildApp({
    repository,
    tokens: new DeviceTokens({
      'tok-A': { storeId: 'S', deviceId: 'A' },
      'tok-B': { storeId: 'S', deviceId: 'B' },
    }),
    adminToken: 'admin-secret',
    now: () => NOW,
    softwareVersion: '9.9.9',
  });
  const push = (events: KiloEvent[]) =>
    app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: device,
      payload: { deviceId: 'A', events },
    });
  const pushB = (events: KiloEvent[]) =>
    app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: { authorization: 'Bearer tok-B' },
      payload: { deviceId: 'B', events },
    });
  return { repository, app, push, pushB };
}

describeRepos('monthly archive', () => {
  it('is built when the month.closed event is ingested, and not before', async () => {
    const { app, push } = await setup();
    expect((await push(chain.slice(0, 5))).statusCode).toBe(200);
    let list = await app.inject({ method: 'GET', url: '/v1/stores/S/archives', headers: device });
    expect(list.json()).toEqual({ archives: [] });
    expect((await push(chain.slice(5))).statusCode).toBe(200);
    list = await app.inject({ method: 'GET', url: '/v1/stores/S/archives', headers: device });
    const { archives } = list.json() as { archives: Record<string, unknown>[] };
    expect(archives).toHaveLength(1);
    expect(archives[0]).toMatchObject({
      month: '2026-03',
      deviceId: 'A',
      eventCount: 7,
      createdAt: new Date(NOW).toISOString(),
    });
    expect(typeof archives[0]!.manifestSignature).toBe('string');
  });

  it('is idempotent: pushing again, or building twice, keeps the first archive', async () => {
    const { repository, app, push } = await setup();
    await push(chain);
    const first = (await repository.findArchive('S', '2026-03', 'A'))!;
    await push(chain); // duplicates
    const closure = chain.find((e) => e.type === 'month.closed') as MonthClosedEvent;
    const again = await ensureMonthArchive(repository, 'S', closure, {
      now: () => NOW + 60_000,
      softwareVersion: 'other',
    });
    expect(again).toEqual(first);
    const list = await app.inject({ method: 'GET', url: '/v1/stores/S/archives', headers: device });
    expect((list.json() as { archives: unknown[] }).archives).toHaveLength(1);
  });

  it('builds an archive from the closing device events only (R2-F2)', async () => {
    const { repository, push } = await setup();
    await push(chain);
    const spy = vi.spyOn(repository, 'byDevice');
    const deviceSpy = vi.spyOn(repository, 'deviceEvents');
    const closure = chain.find((e) => e.type === 'month.closed') as MonthClosedEvent;
    await ensureMonthArchive(
      repository,
      'S',
      { ...closure, payload: { ...closure.payload, month: '2026-04' } },
      {
        now: () => NOW,
        softwareVersion: 'x',
      },
    ).catch(() => undefined);
    expect(spy).not.toHaveBeenCalled();
    expect(deviceSpy).toHaveBeenCalledWith('S', 'A');
  });

  it('downloads one ndjson file, manifest first; 404 when none; auth is enforced', async () => {
    const { app, push } = await setup();
    await push(chain);
    const res = await app.inject({
      method: 'GET',
      url: '/v1/stores/S/archives/2026-03',
      headers: device,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/x-ndjson');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="kilo-S-2026-03-A.jsonl"',
    );
    const lines = res.body.trim().split('\n');
    expect(lines).toHaveLength(8);
    const manifest = JSON.parse(lines[0]!);
    expect(manifest).toMatchObject({
      format: 'kilo-archive/1',
      storeId: 'S',
      month: '2026-03',
      eventCount: 7,
      softwareVersion: '9.9.9',
      closure: { salesCount: 2 },
      devices: { A: { count: 7, firstSeq: 1, lastSeq: 7 } },
    });
    expect(manifest.counts['sale.completed']).toBe(2);
    // the April event written after the closure is not in the March archive
    expect(lines.map((l) => JSON.parse(l).id)).not.toContain('A-8');

    const get = (url: string, headers?: Record<string, string>) =>
      app.inject({ method: 'GET', url, ...(headers ? { headers } : {}) });
    expect((await get('/v1/stores/S/archives/2026-02', device)).statusCode).toBe(404);
    expect((await get('/v1/stores/S/archives/2026-13', device)).statusCode).toBe(400);
    expect((await get('/v1/stores/S/archives/2026-03')).statusCode).toBe(401);
    expect((await get('/v1/stores/OTHER/archives', device)).statusCode).toBe(403);
    expect((await get('/admin/stores/S/archives/2026-03')).statusCode).toBe(401);
    const adm = await get('/admin/stores/S/archives/2026-03', admin);
    expect(adm.body).toBe(res.body);
    expect((await get('/admin/stores/S/archives', admin)).json()).toMatchObject({
      archives: [{ month: '2026-03' }],
    });
  });

  it('exposes the public key without auth, and the device audit route', async () => {
    const { app, push } = await setup();
    await push(chain);
    const key = await app.inject({ method: 'GET', url: '/v1/server-key' });
    expect(key.statusCode).toBe(200);
    const { publicKeyJwk } = key.json() as { publicKeyJwk: Record<string, unknown> };
    expect(publicKeyJwk).toMatchObject({ kty: 'EC', crv: 'P-256' });
    expect(publicKeyJwk.d).toBeUndefined();
    expect((await app.inject({ method: 'GET', url: '/v1/server-key' })).json() as never).toEqual({
      publicKeyJwk,
    });
    const audit = await app.inject({ method: 'GET', url: '/v1/stores/S/audit', headers: device });
    expect(audit.json()).toMatchObject({ storeId: 'S', eventCount: 8, ok: true });
    expect((await app.inject({ method: 'GET', url: '/v1/stores/S/audit' })).statusCode).toBe(401);
  });

  it('verifies a good archive, and checks the trusted server key when given', async () => {
    const { app, push } = await setup();
    await push(chain);
    const file = (
      await app.inject({ method: 'GET', url: '/v1/stores/S/archives/2026-03', headers: device })
    ).body;
    const key = (await app.inject({ method: 'GET', url: '/v1/server-key' })).json() as {
      publicKeyJwk: JsonWebKey;
    };
    const res = await verifyArchive(file);
    expect(res).toMatchObject({ ok: true, errors: [], signatureValid: true, keyTrusted: false });
    expect(res.items.filter((i) => i.severity === 'blocking')).toEqual([]);
    expect(await verifyArchive(file, { trustedPublicKey: key.publicKeyJwk })).toMatchObject({
      ok: true,
      keyTrusted: true,
    });
    const other = (await WebCryptoSigner.generate()).publicKeyJwk;
    expect(await verifyArchive(file, { trustedPublicKey: other })).toMatchObject({
      ok: false,
      keyTrusted: false,
    });
  });

  describe('verify-archive CLI exit codes (D-F9)', () => {
    let dir: string;
    let archivePath: string;
    let keyPath: string;
    let badKeyPath: string;
    let forgedPath: string;

    beforeAll(async () => {
      const { app, push } = await setup();
      await push(chain);
      const file = (
        await app.inject({ method: 'GET', url: '/v1/stores/S/archives/2026-03', headers: device })
      ).body;
      const key = (await app.inject({ method: 'GET', url: '/v1/server-key' })).json() as {
        publicKeyJwk: JsonWebKey;
      };
      dir = await mkdtemp(join(tmpdir(), 'verify-archive-'));
      archivePath = join(dir, 'archive.jsonl');
      keyPath = join(dir, 'server-key.json');
      badKeyPath = join(dir, 'other-key.json');
      forgedPath = join(dir, 'forged.jsonl');
      await writeFile(archivePath, file);
      await writeFile(keyPath, JSON.stringify(key));
      await writeFile(badKeyPath, JSON.stringify((await WebCryptoSigner.generate()).publicKeyJwk));
      const lines = file.trim().split('\n');
      await writeFile(forgedPath, `${lines.slice(0, -1).join('\n')}\n`);
    });

    /** Runs the CLI with the console captured; returns the exit code and the stdout text. */
    async function cli(args: string[]): Promise<{ code: number; out: string }> {
      const logs: string[] = [];
      const log = vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
        logs.push(a.join(' '));
      });
      const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      try {
        return { code: await runVerifyArchiveCli(args), out: logs.join('\n') };
      } finally {
        log.mockRestore();
        err.mockRestore();
      }
    }

    it('exits 3 with the French message when the archive is intact but no key is given', async () => {
      const res = await cli([archivePath]);
      expect(res.code).toBe(3);
      expect(res.out).toContain('archive intègre, origine non vérifiée (clé serveur non fournie)');
    });

    it('exits 0 only when the given key is the trusted server key', async () => {
      expect(await cli([archivePath, '--key', keyPath])).toMatchObject({ code: 0 });
    });

    it('exits 1 when the archive is tampered, with or without a key', async () => {
      expect((await cli([forgedPath])).code).toBe(1);
      expect((await cli([forgedPath, '--key', keyPath])).code).toBe(1);
    });

    it('exits 1 when the key given does not match the archive key', async () => {
      expect((await cli([archivePath, '--key', badKeyPath])).code).toBe(1);
    });

    it('exits 2 on usage errors and unreadable inputs', async () => {
      expect((await cli([])).code).toBe(2);
      expect((await cli(['--key', keyPath])).code).toBe(2);
      expect((await cli([archivePath, '--key'])).code).toBe(2);
      expect((await cli([archivePath, '--key', join(dir, 'missing.json')])).code).toBe(2);
      expect((await cli([join(dir, 'missing.jsonl')])).code).toBe(2);
    });
  });

  describe('tampering fails verification', () => {
    async function goodFile() {
      const { app, push } = await setup();
      await push(chain);
      return (
        await app.inject({ method: 'GET', url: '/v1/stores/S/archives/2026-03', headers: device })
      ).body;
    }
    const rewrite = (file: string, f: (lines: string[]) => string[]) =>
      `${f(file.trim().split('\n')).join('\n')}\n`;

    it('an event edited in place', async () => {
      const file = await goodFile();
      const bad = rewrite(file, (l) => {
        const e = JSON.parse(l[3]!);
        e.payload.sale.totalMicros += 1;
        l[3] = JSON.stringify(e);
        return l;
      });
      const res = await verifyArchive(bad);
      expect(res.ok).toBe(false);
      expect(res.errors.join()).toMatch(/hash/);
    });

    it('an event edited and the chain rehashed (manifest and audit catch it)', async () => {
      const file = await goodFile();
      const parsed = parseArchive(file);
      if (!parsed.ok) throw new Error('unparsable');
      const events = structuredClone(parsed.events) as unknown as {
        payload: { sale: { totalMicros: number } };
      }[];
      events[2]!.payload.sale.totalMicros += 1;
      const forged = serializeArchive(
        parsed.manifest,
        await rehash(events as unknown as KiloEvent[]),
      );
      const res = await verifyArchive(forged);
      expect(res.ok).toBe(false);
      expect(res.errors.join()).toMatch(/first\/last hash|closure|counts/);
      expect(res.items.some((i) => i.severity === 'blocking')).toBe(true);
    });

    it('an event removed', async () => {
      const file = await goodFile();
      const bad = rewrite(file, (l) => l.filter((_, i) => i !== 3));
      const res = await verifyArchive(bad);
      expect(res.ok).toBe(false);
      expect(res.errors.join()).toMatch(/count|gap/);
    });

    it('an event removed and the manifest count patched', async () => {
      const file = await goodFile();
      const bad = rewrite(file, (l) => {
        const m = JSON.parse(l[0]!);
        m.eventCount -= 1;
        return [JSON.stringify(m), ...l.slice(1).filter((_, i) => i !== 2)];
      });
      const res = await verifyArchive(bad);
      expect(res.ok).toBe(false);
      expect(res.signatureValid).toBe(false);
    });

    it('the manifest edited', async () => {
      const file = await goodFile();
      const bad = rewrite(file, (l) => {
        const m = JSON.parse(l[0]!);
        m.closure.totalMicros += 1;
        l[0] = JSON.stringify(m);
        return l;
      });
      const res = await verifyArchive(bad);
      expect(res.ok).toBe(false);
      expect(res.signatureValid).toBe(false);
    });

    it('the manifest re-signed with another key still fails against the trusted key', async () => {
      const file = await goodFile();
      const parsed = parseArchive(file);
      if (!parsed.ok) throw new Error('unparsable');
      const attacker = await WebCryptoSigner.generate();
      const { signature: _s, ...body } = parsed.manifest;
      void _s;
      const forgedBody = { ...body, publicKeyJwk: attacker.publicKeyJwk };
      const { manifestSigningBytes } = await import('@kilo/core');
      const manifest = {
        ...forgedBody,
        signature: await attacker.sign(manifestSigningBytes(forgedBody)),
      };
      const forged = serializeArchive(manifest, parsed.events);
      expect((await verifyArchive(forged)).signatureValid).toBe(true);
      const server = (await WebCryptoSigner.generate()).publicKeyJwk;
      expect(await verifyArchive(forged, { trustedPublicKey: server })).toMatchObject({
        ok: false,
        keyTrusted: false,
      });
    });

    it('garbage', async () => {
      expect((await verifyArchive('')).ok).toBe(false);
      expect((await verifyArchive('not json\n')).ok).toBe(false);
      expect((await verifyArchive(`${canonicalJson({ a: 1 })}\n`)).ok).toBe(false);
    });
  });

  it('a push whose archive build fails is still accepted', async () => {
    const { repository, app } = await setup();
    repository.findArchive = async () => {
      throw new Error('boom');
    };
    const res = await app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: device,
      payload: { deviceId: 'A', events: chain },
    });
    expect(res.statusCode).toBe(200);
  });
});

describeRepos('archives per register and month (K-PLT-048)', () => {
  it('rebuilds a missing archive at the next push, whatever the event pushed', async () => {
    const { repository, app, push } = await setup();
    const real = repository.saveArchive.bind(repository);
    let fail = true;
    repository.saveArchive = async (r) => {
      if (fail) {
        fail = false;
        throw new Error('transient');
      }
      return real(r);
    };
    expect((await push(chain.slice(0, 7))).statusCode).toBe(200); // up to the closure + JET
    expect(await repository.findArchive('S', '2026-03', 'A')).toBeUndefined();
    expect((await push(chain.slice(7))).statusCode).toBe(200); // an unrelated event
    expect(await repository.findArchive('S', '2026-03', 'A')).toBeDefined();
    const list = await app.inject({ method: 'GET', url: '/v1/stores/S/archives', headers: device });
    expect((list.json() as { archives: unknown[] }).archives).toHaveLength(1);
  });

  it('archives the closure of each register, and each file holds that register only', async () => {
    const { app, push, pushB } = await setup();
    const chainB = await marchChain('B');
    await push(chain);
    expect(
      (await app.inject({ method: 'GET', url: '/v1/stores/S/archives', headers: device })).json(),
    ).toMatchObject({ archives: [{ month: '2026-03', deviceId: 'A' }] });
    // B syncs later, with its own closure
    expect((await pushB(chainB)).statusCode).toBe(200);
    const list = (
      await app.inject({ method: 'GET', url: '/v1/stores/S/archives', headers: device })
    ).json() as { archives: { month: string; deviceId: string }[] };
    expect(list.archives.map((a) => `${a.month}/${a.deviceId}`)).toEqual([
      '2026-03/A',
      '2026-03/B',
    ]);
    const get = (url: string) => app.inject({ method: 'GET', url, headers: device });
    for (const dev of ['A', 'B']) {
      const res = await get(`/v1/stores/S/archives/2026-03/${dev}`);
      expect(res.statusCode).toBe(200);
      const viaQuery = await get(`/v1/stores/S/archives/2026-03?deviceId=${dev}`);
      expect(viaQuery.body).toBe(res.body);
      const manifest = JSON.parse(res.body.split('\n')[0]!);
      expect(Object.keys(manifest.devices)).toEqual([dev]);
      expect(manifest.closure.deviceId).toBe(dev);
      expect(await verifyArchive(res.body)).toMatchObject({ ok: true, errors: [] });
    }
    // without a device, two registers is ambiguous
    const amb = await get('/v1/stores/S/archives/2026-03');
    expect(amb.statusCode).toBe(409);
    expect(amb.json()).toEqual({ error: 'device_required', devices: ['A', 'B'] });
    expect((await get('/v1/stores/S/archives/2026-03/C')).statusCode).toBe(404);
    expect((await get('/v1/stores/S/archives/2026-03/bad%20id')).statusCode).toBe(400);
  });

  it('loads the server signer once', async () => {
    const { repository, push, pushB } = await setup();
    let calls = 0;
    const real = repository.getOrCreateServerKey.bind(repository);
    repository.getOrCreateServerKey = async (c) => {
      calls++;
      return real(c);
    };
    await push(chain);
    await pushB(await marchChain('B'));
    await loadServerSigner(repository);
    await loadServerSigner(repository);
    expect(calls).toBe(1);
  });
});

describe.skipIf(!TEST_DATABASE_URL)('archive tables are append-only [postgres]', () => {
  it('refuses UPDATE, DELETE and TRUNCATE; a second insert of a month is ignored', async () => {
    const repo = await newPostgresRepository();
    const rec = {
      storeId: 'S',
      deviceId: 'A',
      month: '2026-03',
      eventCount: 1,
      createdAt: new Date(NOW).toISOString(),
      manifestSignature: 'sig',
      file: 'x\n',
    };
    await loadServerSigner(repo);
    await repo.rawPool.query(
      `INSERT INTO month_archives VALUES ('S', '2026-03', 1, 'now', 'sig', 'x')`,
    );
    expect(await repo.saveArchive(rec)).toBe(true);
    expect(await repo.saveArchive({ ...rec, file: 'y\n' })).toBe(false);
    expect((await repo.findArchive('S', '2026-03', 'A'))!.file).toBe('x\n');
    for (const sql of [
      "UPDATE device_month_archives SET file = 'z'",
      'DELETE FROM device_month_archives',
      'TRUNCATE device_month_archives',
      "UPDATE month_archives SET file = 'z'",
      'DELETE FROM month_archives',
      'TRUNCATE month_archives',
      'UPDATE server_keys SET created_at = 0',
      'DELETE FROM server_keys',
    ]) {
      await expect(repo.rawPool.query(sql)).rejects.toThrow(/append-only/);
    }
  });

  it('migration 0004 carries over an archive built before it, with its register', async () => {
    const { mkdtemp, copyFile } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const pg = (await import('pg')).default;
    const { runMigrations, MIGRATIONS_DIR } = await import('./migrate');
    const schema = `t_mig_${Math.random().toString(16).slice(2, 10)}`;
    const pool = new pg.Pool({
      connectionString: TEST_DATABASE_URL,
      options: `-c search_path=${schema}`,
    });
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      const dir = await mkdtemp(join(tmpdir(), 'kilo-mig-'));
      for (const f of ['0001_events.sql', '0002_devices.sql', '0003_archives.sql']) {
        await copyFile(new URL(f, MIGRATIONS_DIR), join(dir, f));
      }
      await runMigrations(pool, dir);
      const manifest = JSON.stringify({ closure: { deviceId: 'A' } });
      await pool.query(`INSERT INTO month_archives VALUES ('S', '2026-03', 1, 'now', 'sig', $1)`, [
        `${manifest}\n{}\n`,
      ]);
      const res = await runMigrations(pool);
      expect(res.applied).toEqual([
        '0004_device_archives.sql',
        '0005_month_closed_index.sql',
        '0006_device_roles.sql',
        '0007_storefront_images.sql',
        '0008_ai_images.sql',
      ]);
      const idx = await pool.query(
        "SELECT 1 FROM pg_indexes WHERE indexname = 'events_month_closed_idx'",
      );
      expect(idx.rowCount).toBeGreaterThan(0);
      const { rows } = await pool.query(
        'SELECT store_id, device_id, month, manifest_signature FROM device_month_archives',
      );
      expect(rows).toEqual([
        { store_id: 'S', device_id: 'A', month: '2026-03', manifest_signature: 'sig' },
      ]);
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    }
  });

  it('converges on one server key under concurrent first use', async () => {
    const repo = await newPostgresRepository();
    const signers = await Promise.all([1, 2, 3, 4].map(() => loadServerSigner(repo)));
    expect(new Set(signers.map((s) => JSON.stringify(s.publicKeyJwk))).size).toBe(1);
  });
});
