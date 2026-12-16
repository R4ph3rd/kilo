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
import type { ArchiveRecord, ArchiveStore, ServerEventRepository } from './repository.js';

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export type MonthClosedEvent = Extract<KiloEvent, { type: 'month.closed' }>;

/** Signs with the server private key (kept as JWK in PostgreSQL, see migration 0003). */
export async function loadServerSigner(
  store: ArchiveStore,
  now: () => number = Date.now,
): Promise<Signer> {
  const pair = await globalThis.crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  const candidate = {
    publicKeyJwk: await globalThis.crypto.subtle.exportKey('jwk', pair.publicKey),
    privateKeyJwk: await globalThis.crypto.subtle.exportKey('jwk', pair.privateKey),
    createdAt: now(),
  };
  // First writer wins: concurrent boots converge on the stored key.
  const stored = await store.getOrCreateServerKey(candidate);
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
 * Builds, signs and stores the archive of the month closed by `closure`, unless one exists
 * (idempotent: the first archive of a month is kept, a second call returns it unchanged).
 */
export async function ensureMonthArchive(
  repo: ServerEventRepository,
  storeId: string,
  closure: MonthClosedEvent,
  ctx: ArchiveContext,
): Promise<ArchiveRecord> {
  const month = closure.payload.month;
  const existing = await repo.findArchive(storeId, month);
  if (existing) return existing;

  const byDevice = await repo.byDevice(storeId);
  const events = selectArchiveEvents(byDevice, month, {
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
    month,
    eventCount: events.length,
    createdAt: body.createdAt,
    manifestSignature: signature,
    file: serializeArchive(manifest, events),
  };
  await repo.saveArchive(record);
  return (await repo.findArchive(storeId, month)) ?? record;
}
