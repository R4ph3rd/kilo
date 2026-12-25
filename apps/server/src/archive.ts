// FISCAL: builds and signs the monthly archive when a `month.closed` event is ingested.
import {
  ARCHIVE_ALGORITHM,
  buildArchiveManifestBody,
  manifestSigningBytes,
  selectArchiveEvents,
  serializeArchive,
  toBase64Url,
  type ArchiveManifest,
  type KiloEvent,
  type Signer,
} from '@kilo/core';
import type {
  ArchiveRecord,
  ArchiveStore,
  ServerEventRepository,
  ServerKeyRecord,
} from './repository.js';

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export type MonthClosedEvent = Extract<KiloEvent, { type: 'month.closed' }>;

const signers = new WeakMap<ArchiveStore, Promise<Signer>>();

/**
 * Signs with the server private key (kept as JWK in PostgreSQL, see migration 0003). Loaded once
 * per store handle and cached; a failed load is not cached, so the next call retries.
 */
export function loadServerSigner(
  store: ArchiveStore,
  now: () => number = Date.now,
): Promise<Signer> {
  let cached = signers.get(store);
  if (!cached) {
    cached = createServerSigner(store, now);
    signers.set(store, cached);
    cached.catch(() => {
      if (signers.get(store) === cached) signers.delete(store);
    });
  }
  return cached;
}

/** The stored server key pair, created on first use. */
export async function loadServerKey(
  store: ArchiveStore,
  now: () => number = Date.now,
): Promise<ServerKeyRecord> {
  const pair = await globalThis.crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  const candidate = {
    publicKeyJwk: await globalThis.crypto.subtle.exportKey('jwk', pair.publicKey),
    privateKeyJwk: await globalThis.crypto.subtle.exportKey('jwk', pair.privateKey),
    createdAt: now(),
  };
  // First writer wins: concurrent boots converge on the stored key.
  return store.getOrCreateServerKey(candidate);
}

async function createServerSigner(store: ArchiveStore, now: () => number): Promise<Signer> {
  const stored = await loadServerKey(store, now);
  const privateKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    stored.privateKeyJwk,
    ECDSA,
    false,
    ['sign'],
  );
  return {
    algorithm: ARCHIVE_ALGORITHM,
    publicKeyJwk: stored.publicKeyJwk,
    async sign(bytes: Uint8Array): Promise<string> {
      const sig = await globalThis.crypto.subtle.sign(SIGN, privateKey, Uint8Array.from(bytes));
      return toBase64Url(new Uint8Array(sig));
    },
  };
}

export interface ArchiveContext {
  now: () => number;
  softwareVersion: string;
}

/**
 * Builds, signs and stores the archive of the month closed by `closure`, unless one exists for
 * that register and month (idempotent: the first one is kept). One archive per register (D-F3):
 * it holds that register's chain only, from seq 1 to its closure.
 */
export async function ensureMonthArchive(
  repo: ServerEventRepository,
  storeId: string,
  closure: MonthClosedEvent,
  ctx: ArchiveContext,
): Promise<ArchiveRecord> {
  const month = closure.payload.month;
  const existing = await repo.findArchive(storeId, month, closure.deviceId);
  if (existing) return existing;

  const own = await repo.deviceEvents(storeId, closure.deviceId);
  const events = selectArchiveEvents(new Map([[closure.deviceId, own]]), month, {
    deviceId: closure.deviceId,
    seq: closure.seq,
  });
  const signer = await loadServerSigner(repo, ctx.now);
  const body = buildArchiveManifestBody({
    storeId,
    month,
    events,
    closureEvent: closure,
    createdAt: new Date(ctx.now()).toISOString(),
    softwareVersion: ctx.softwareVersion,
    publicKeyJwk: signer.publicKeyJwk,
  });
  const signature = await signer.sign(manifestSigningBytes(body));
  const manifest: ArchiveManifest = { ...body, signature };
  const record: ArchiveRecord = {
    storeId,
    deviceId: closure.deviceId,
    month,
    eventCount: events.length,
    createdAt: body.createdAt,
    manifestSignature: signature,
    file: serializeArchive(manifest, events),
  };
  await repo.saveArchive(record);
  return (await repo.findArchive(storeId, month, closure.deviceId)) ?? record;
}

/**
 * Builds every archive that is missing: each `month.closed` the server holds whose (register,
 * month) has no archive yet. Called on every accepted push, so a build that failed (or a closure
 * that arrived before this code ran) is rebuilt at the next push of any event. Each build is
 * independent: one failure does not stop the others. Returns the errors, for logging.
 */
export async function ensureMissingArchives(
  repo: ServerEventRepository,
  storeId: string,
  ctx: ArchiveContext,
): Promise<unknown[]> {
  const errors: unknown[] = [];
  const done = new Set((await repo.listArchives(storeId)).map((a) => `${a.deviceId}#${a.month}`));
  for (const e of await repo.monthClosures(storeId)) {
    const closure = e as MonthClosedEvent;
    if (done.has(`${closure.deviceId}#${closure.payload.month}`)) continue;
    try {
      await ensureMonthArchive(repo, storeId, closure, ctx);
    } catch (err) {
      errors.push(err);
    }
  }
  return errors;
}
