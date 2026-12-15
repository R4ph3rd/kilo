import { describe, expect, it } from 'vitest';
import { GENESIS_HASH, hashEvent, KILO_EVENT_TYPES, type UnhashedEvent } from '@kilo/core';
import { ingestEvents } from './ingest';
import { MemoryServerEventRepository } from './repository';

async function wellHashed(type: string, payload: unknown) {
  const unhashed = {
    id: `e-${type}`,
    storeId: 'S',
    deviceId: 'A',
    seq: 1,
    at: '2026-01-05T09:00:00.000Z',
    actor: 'u1',
    type,
    payload,
  } as UnhashedEvent;
  const hash = await hashEvent(GENESIS_HASH, unhashed);
  return { ...unhashed, prevHash: GENESIS_HASH, hash };
}

describe('ingestEvents payload validation (F3)', () => {
  it.each(KILO_EVENT_TYPES.map((t) => [t]))('rejects a malformed %s payload', async (type) => {
    const repo = new MemoryServerEventRepository();
    const res = await ingestEvents(repo, 'S', 'A', [await wellHashed(type, {})]);
    expect(res).toMatchObject({ ok: false, status: 400, error: 'invalid_event' });
    expect(await repo.head('S')).toBe(0);
  });

  it('rejects a float quantity', async () => {
    const repo = new MemoryServerEventRepository();
    const ev = await wellHashed('stock.moved', {
      lotId: 'l',
      productId: 'p',
      quantity: 1.5,
      reason: 'sale',
      refId: null,
    });
    expect(await ingestEvents(repo, 'S', 'A', [ev])).toMatchObject({ ok: false, status: 400 });
  });
});
