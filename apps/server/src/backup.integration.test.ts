import { describe, expect, it } from 'vitest';
import { WebCryptoSigner, canonicalJson, type KiloEvent } from '@kilo/core';
import {
  createKilo,
  InProcessTransport,
  KiloState,
  MemoryEventStore,
  SyncEngine,
  verifyEvents,
} from '../../../packages/db/src/index';
import { catalogueEvents } from '../../../packages/db/src/kilo/test-util';
import { buildApp } from './app';
import { parseBackup, restoreMemory, serializeBackup, snapshotMemory } from './backup-format';
import { snapshotPostgres } from './backup';
import { auditRestored, restorePostgres, TargetNotEmptyError } from './restore';
import { TEST_DATABASE_URL, newPostgresRepository } from './test-support';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository';

const ADMIN = { authorization: 'Bearer adm' };
const STORE = 'S';

async function pairDevice(app: ReturnType<typeof buildApp>, deviceId: string): Promise<string> {
  const code = (
    await app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: ADMIN,
      payload: { storeId: STORE, deviceId },
    })
  ).json() as { code: string };
  const res = await app.inject({ method: 'POST', url: '/pair', payload: { code: code.code } });
  expect(res.statusCode).toBe(200);
  return (res.json() as { token: string }).token;
}

async function register(
  app: ReturnType<typeof buildApp>,
  token: string,
  deviceId: string,
  t0: number,
) {
  let clock = t0;
  const tick = () => new Date((clock += 60_000)).toISOString();
  const store = new MemoryEventStore({ storeId: STORE, deviceId, now: tick });
  const engine = new SyncEngine({
    store,
    transport: new InProcessTransport(app, token),
    storeId: STORE,
    deviceId,
    intervalMs: 1000,
    batchSize: 100,
  });
  const signer = await WebCryptoSigner.generate();
  const kilo = createKilo({ store, clock: tick, actor: 'u1', role: 'manager', deviceId, signer });
  return { store, engine, kilo };
}

/** Comparable projections: catalog, stock, lots, prices, closures. */
function projections(events: KiloEvent[]) {
  const s = KiloState.rebuild(events);
  const obj = (m: Map<string, unknown>) =>
    canonicalJson([...m].sort((a, b) => a[0].localeCompare(b[0])));
  return {
    products: obj(s.products),
    stockByLot: obj(s.stockByLot),
    stockByProduct: obj(s.stockByProduct),
    lots: obj(s.lots),
    snapshots: obj(s.snapshots),
    closures: obj(s.closures),
    sales: s.salesById.size,
  };
}

async function scenario(opts: {
  source: ServerEventRepository;
  snapshot: () => Promise<Parameters<typeof serializeBackup>[0]>;
  makeTarget: () => Promise<{
    repo: ServerEventRepository;
    restore: (s: Parameters<typeof serializeBackup>[0]) => Promise<void>;
  }>;
}) {
  const app = buildApp({ repository: opts.source, adminToken: 'adm' });
  const tokA = await pairDevice(app, 'A');
  const tokB = await pairDevice(app, 'B');
  const t0 = Date.UTC(2026, 2, 10, 8);
  const a = await register(app, tokA, 'A', t0);
  const b = await register(app, tokB, 'B', t0);
  await a.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'pk', kind: 'packaged', unit: 'piece', vatBps: 550 },
        { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550 },
      ],
      lots: [
        {
          id: 'l1',
          productId: 'pk',
          expiry: '2027-01-01',
          receivedAt: '2026-03-01T00:00:00Z',
          qty: 900_000,
        },
        {
          id: 'l2',
          productId: 'tom',
          expiry: '2026-04-01',
          receivedAt: '2026-03-01T00:00:00Z',
          qty: 900_000,
        },
      ],
      prices: [
        { id: 's1', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-03-01T00:00:00Z' },
        { id: 's2', productId: 'tom', unitPriceMicros: 4_000_000, from: '2026-03-01T00:00:00Z' },
      ],
    }),
  );
  await a.engine.syncNow();
  await b.engine.syncNow();
  for (const r of [a, b]) {
    for (let i = 0; i < 6; i++) {
      await r.kilo.completeSale({
        lines: [
          { kind: 'unit', productId: 'pk', quantityMilli: 1000 + i * 1000 },
          { kind: 'weight', productId: 'tom', grossGrams: 400 + i, tareGrams: 20 },
        ],
        payments: [{ method: 'cash', amountMicros: 50_000_000 }],
      });
    }
    await r.kilo.closeDay(0, 0);
    await r.engine.syncNow();
  }
  await a.engine.syncNow();
  await b.engine.syncNow();
  // a month archive (opaque to backup)
  expect(
    await opts.source.saveArchive({
      storeId: STORE,
      deviceId: 'A',
      month: '2026-03',
      eventCount: 3,
      createdAt: '2026-04-01T06:00:00.000Z',
      manifestSignature: 'sig',
      file: '{"manifest":1}\n{"e":1}\n',
    }),
  ).toBe(true);
  await opts.source.getOrCreateServerKey({
    publicKeyJwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
    privateKeyJwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y', d: 'd' },
    createdAt: 1,
  });

  // a storefront image (K-PLT-117): bytes survive the backup as base64
  const imageBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 255, 254,
  ]);
  const saved = await opts.source.saveImage({
    id: '11111111-2222-4333-8444-555555555555',
    sha256: 'ab'.repeat(32),
    contentType: 'image/png',
    bytes: imageBytes,
    width: 3,
    height: 2,
    createdAt: 5,
    createdBy: 'A',
  });
  expect(saved.created).toBe(true);

  // backup through the text format
  const text = serializeBackup(await opts.snapshot());
  const { manifest, snapshot } = parseBackup(text);
  expect(manifest.counts.events).toBeGreaterThan(30);
  expect(manifest.counts.device_tokens).toBe(2);
  expect(manifest.counts.device_month_archives).toBe(1);
  expect(manifest.counts.storefront_images).toBe(1);

  const target = await opts.makeTarget();
  await target.restore(snapshot);
  const audits = await auditRestored(target.repo, snapshot);
  expect(audits).toEqual([
    { storeId: STORE, eventCount: manifest.counts.events, ok: true, problems: [] },
  ]);

  // same events, same server_seq, same archive
  const src = await opts.source.page(STORE, 0, 100_000);
  const dst = await target.repo.page(STORE, 0, 100_000);
  expect(dst).toEqual(src);
  expect(await target.repo.findArchive(STORE, '2026-03', 'A')).toEqual(
    await opts.source.findArchive(STORE, '2026-03', 'A'),
  );
  const image = await target.repo.findImage(saved.id);
  expect(image?.sha256).toBe('ab'.repeat(32));
  expect([...image!.bytes]).toEqual([...imageBytes]);
  expect([image?.contentType, image?.width, image?.height]).toEqual(['image/png', 3, 2]);
  // a second restore is refused, nothing is overwritten
  await expect(target.restore(snapshot)).rejects.toThrow();

  // the restored server serves the existing device token and a blank workstation
  const restoredApp = buildApp({ repository: target.repo, adminToken: 'adm' });
  const old = await restoredApp.inject({
    method: 'GET',
    url: `/v1/stores/${STORE}/events?after=0&limit=5`,
    headers: { authorization: `Bearer ${tokA}` },
  });
  expect(old.statusCode).toBe(200);
  const tokC = await pairDevice(restoredApp, 'C');
  const c = await register(restoredApp, tokC, 'C', t0 + 10 * 86_400_000);
  await c.engine.syncNow();
  const onC = await c.store.all();
  const onA = await a.store.all();
  expect(onC.map((e) => e.id).sort()).toEqual(onA.map((e) => e.id).sort());
  expect(
    await verifyEvents(
      onC.filter((e) => e.deviceId === 'A'),
      'A',
    ),
  ).toEqual({ ok: true });
  expect(projections(onC)).toEqual(projections(onA));
  expect(projections(onC).sales).toBe(12);
}

describe('backup and restore [memory]', () => {
  it('restores a store onto a blank server and a blank workstation', async () => {
    const source = new MemoryServerEventRepository();
    await scenario({
      source,
      snapshot: () => snapshotMemory(source),
      makeTarget: async () => {
        const repo = new MemoryServerEventRepository();
        return { repo, restore: (s) => restoreMemory(repo, s) };
      },
    });
  });
});

describe.skipIf(!TEST_DATABASE_URL)('backup and restore [postgres]', () => {
  it('restores a store onto a fresh schema and a blank workstation', async () => {
    const source = await newPostgresRepository();
    await scenario({
      source,
      snapshot: () => snapshotPostgres(source.rawPool),
      makeTarget: async () => {
        const repo = await newPostgresRepository();
        return {
          repo,
          restore: async (s) => {
            await restorePostgres(repo.rawPool, s);
          },
        };
      },
    });
  });

  it('refuses a non-empty database without writing', async () => {
    const full = await newPostgresRepository();
    await full.addAll('X', []);
    const key = { publicKeyJwk: { kty: 'EC' }, privateKeyJwk: { kty: 'EC' }, createdAt: 1 };
    await full.getOrCreateServerKey(key);
    const snap = await snapshotPostgres(full.rawPool);
    const target = await newPostgresRepository();
    await target.getOrCreateServerKey(key);
    await expect(restorePostgres(target.rawPool, snap)).rejects.toBeInstanceOf(TargetNotEmptyError);
  });
});
