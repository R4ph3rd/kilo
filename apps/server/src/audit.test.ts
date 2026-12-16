// FISCAL: GET /admin/stores/:storeId/audit (K-PLT-037).
import {
  GENESIS_HASH,
  WebCryptoSigner,
  canonicalClosure,
  canonicalTicket,
  computeZ,
  hashEvent,
  signRecord,
  type KiloEvent,
  type Sale,
  type UnhashedEvent,
} from '@kilo/core';
import { expect, it } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { describeRepos, newRepo } from './test-support';

const admin = { authorization: 'Bearer admin-secret' };

/** A signed device chain: key, two tickets, a Z and its journal entry. */
async function deviceEvents(deviceId: string): Promise<KiloEvent[]> {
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
  const body = {
    day: '2026-03-10',
    salesCount: 2,
    totalMicros: z.salesTotalMicros,
    deviceId,
    z,
    grand,
  };
  const drafts: { type: string; payload: unknown }[] = [
    {
      type: 'device.key_registered',
      payload: { deviceId, publicKeyJwk: signer.publicKeyJwk, algorithm: 'ECDSA-P256-SHA256' },
    },
    { type: 'sale.completed', payload: { sale: s1 } },
    { type: 'sale.completed', payload: { sale: s2 } },
  ];
  const out: KiloEvent[] = [];
  let prevHash = GENESIS_HASH;
  const push = async (d: { type: string; payload: unknown }): Promise<void> => {
    const e = {
      id: `${deviceId}-${out.length + 1}`,
      storeId: 'S',
      deviceId,
      seq: out.length + 1,
      at,
      actor: 'u',
      ...d,
    } as UnhashedEvent;
    const hash = await hashEvent(prevHash, e);
    out.push({ ...e, prevHash, hash } as KiloEvent);
    prevHash = hash;
  };
  for (const d of drafts) await push(d);
  const closure = { ...body, headHash: prevHash };
  const signature = await signRecord(signer, canonicalClosure('day', closure), '');
  await push({ type: 'day.closed', payload: { ...closure, signature, prevSignature: '' } });
  await push({ type: 'tech.event', payload: { kind: 'closure', detail: 'day 2026-03-10' } });
  return out;
}

async function run(events: KiloEvent[]) {
  const repository = await newRepo();
  const app = buildApp({ repository, tokens: new DeviceTokens({}), adminToken: 'admin-secret' });
  for (const deviceId of new Set(events.map((e) => e.deviceId))) {
    const list = events.filter((e) => e.deviceId === deviceId);
    await repository.withDeviceLock('S', deviceId, () => repository.addAll('S', list));
  }
  return app;
}

describeRepos('GET /admin/stores/:storeId/audit', () => {
  it('requires the admin token and a valid store id', async () => {
    const app = await run([]);
    expect((await app.inject({ method: 'GET', url: '/admin/stores/S/audit' })).statusCode).toBe(
      401,
    );
    expect(
      (await app.inject({ method: 'GET', url: '/admin/stores/a%20b/audit', headers: admin }))
        .statusCode,
    ).toBe(400);
  });

  it('passes on a clean signed chain', async () => {
    const app = await run(await deviceEvents('A'));
    const res = await app.inject({ method: 'GET', url: '/admin/stores/S/audit', headers: admin });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, items: [], eventCount: 5 });
  });

  it('reports an empty store as ok', async () => {
    const app = await run([]);
    const res = await app.inject({ method: 'GET', url: '/admin/stores/S/audit', headers: admin });
    expect(res.json()).toMatchObject({ ok: true, items: [], eventCount: 0 });
  });

  it('reports a deleted event as blocking', async () => {
    const events = await deviceEvents('A');
    const app = await run(events.filter((e) => e.seq !== 3));
    const res = (
      await app.inject({ method: 'GET', url: '/admin/stores/S/audit', headers: admin })
    ).json() as { ok: boolean; items: { check: string; severity: string }[] };
    expect(res.ok).toBe(false);
    expect(res.items.some((i) => i.check === 'sequence' && i.severity === 'blocking')).toBe(true);
  });

  it('reports a forged signature and a broken Z total as blocking', async () => {
    const events = await deviceEvents('A');
    // forge: replace the signature of ticket 2 and the Z total, re-hash the chain
    const forged = structuredClone(events) as unknown as {
      type: string;
      payload: { sale: { signature: string }; z: { salesTotalMicros: number } };
    }[];
    forged[2]!.payload.sale.signature = forged[1]!.payload.sale.signature;
    forged[3]!.payload.z.salesTotalMicros += 1;
    let prev = GENESIS_HASH;
    const rehashed: KiloEvent[] = [];
    for (const e of forged as unknown as KiloEvent[]) {
      const { hash: _h, prevHash: _p, ...rest } = e;
      void _h;
      void _p;
      const hash = await hashEvent(prev, rest as UnhashedEvent);
      rehashed.push({ ...e, prevHash: prev, hash } as KiloEvent);
      prev = hash;
    }
    const app = await run(rehashed);
    const res = (
      await app.inject({ method: 'GET', url: '/admin/stores/S/audit', headers: admin })
    ).json() as { ok: boolean; items: { check: string; severity: string }[] };
    expect(res.ok).toBe(false);
    const blocking = new Set(
      res.items.filter((i) => i.severity === 'blocking').map((i) => i.check),
    );
    expect(blocking.has('signature')).toBe(true);
    expect(blocking.has('z_totals')).toBe(true);
  });
});
