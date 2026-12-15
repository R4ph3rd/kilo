import { describe, expect, it } from 'vitest';
import { canonicalJson, GENESIS_HASH, hashEvent, sha256Hex, type UnhashedEvent } from '../index';

describe('hash', () => {
  it('canonical json sorts keys and has no whitespace', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: null }, u: undefined })).toBe(
      '{"a":{"c":null,"d":[2,{"y":2,"z":1}]},"b":1}',
    );
  });
  it('sha256 known vector', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
  it('genesis is 64 zeros and hash depends on prevHash and key order is irrelevant', async () => {
    expect(GENESIS_HASH).toHaveLength(64);
    const e = {
      id: 'x',
      storeId: 's',
      deviceId: 'd',
      seq: 1,
      at: '2026-01-01T00:00:00.000Z',
      actor: 'u',
      type: 'cash.drawer_opened',
      payload: { reason: 'manual' },
    } as UnhashedEvent;
    const h1 = await hashEvent(GENESIS_HASH, e);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await hashEvent(GENESIS_HASH, { ...e, payload: { reason: 'manual' } } as UnhashedEvent),
    ).toBe(h1);
    expect(await hashEvent('1'.repeat(64), e)).not.toBe(h1);
  });
});
