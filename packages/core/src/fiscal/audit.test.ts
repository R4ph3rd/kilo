import { describe, expect, it } from 'vitest';
import { GENESIS_HASH, hashEvent } from '../events/hash.js';
import type { KiloEvent, UnhashedEvent } from '../events/types.js';
import { auditEvents } from './audit.js';

async function chain(deviceId: string, n: number): Promise<KiloEvent[]> {
  const out: KiloEvent[] = [];
  let prev = GENESIS_HASH;
  for (let seq = 1; seq <= n; seq++) {
    const e = {
      id: `${deviceId}${seq}`,
      storeId: 'S',
      deviceId,
      seq,
      at: '2026-03-10T09:00:00.000Z',
      actor: 'u',
      type: 'settings.changed',
      payload: { key: 'k', value: seq },
    } as UnhashedEvent;
    const hash = await hashEvent(prev, e);
    out.push({ ...e, prevHash: prev, hash } as KiloEvent);
    prev = hash;
  }
  return out;
}

describe('auditEvents (hash chain and sequence)', () => {
  it('passes on an empty log and on valid chains of several devices', async () => {
    expect(await auditEvents([])).toEqual({ ok: true, items: [] });
    const events = [...(await chain('A', 4)), ...(await chain('B', 3))];
    expect(await auditEvents(events)).toEqual({ ok: true, items: [] });
  });

  it('flags an altered payload, a gap, a reorder and a duplicate as blocking', async () => {
    const a = await chain('A', 5);
    const altered = structuredClone(a);
    (altered[1]!.payload as { value: number }).value = 99;
    expect((await auditEvents(altered)).items.map((i) => i.check)).toContain('hash');

    const gap = await auditEvents(a.filter((e) => e.seq !== 3));
    expect(gap.ok).toBe(false);
    expect(gap.items[0]).toMatchObject({ check: 'sequence', severity: 'blocking', deviceId: 'A' });

    const swapped = [a[0]!, a[2]!, a[1]!, a[3]!, a[4]!];
    expect((await auditEvents(swapped)).items.some((i) => /reordered/.test(i.message))).toBe(true);

    const dup = [a[0]!, a[1]!, a[1]!, a[2]!];
    expect((await auditEvents(dup)).items.some((i) => /duplicate/.test(i.message))).toBe(true);
  });

  it('flags a first event that does not link to genesis and a broken prevHash', async () => {
    const a = await chain('A', 3);
    const bad = structuredClone(a);
    bad[2] = { ...bad[2]!, prevHash: 'f'.repeat(64) } as KiloEvent;
    const res = await auditEvents(bad);
    expect(res.items.some((i) => i.check === 'chain')).toBe(true);
    const head = structuredClone(a);
    head[0] = { ...head[0]!, prevHash: 'f'.repeat(64) } as KiloEvent;
    expect((await auditEvents(head)).items.some((i) => i.check === 'chain')).toBe(true);
  });

  it('flags event types that would edit or delete, and unknown types', async () => {
    const a = structuredClone(await chain('A', 2));
    (a[0] as { type: string }).type = 'stock.deleted';
    (a[1] as { type: string }).type = 'whatever.happened';
    const res = await auditEvents(a);
    const msgs = res.items.filter((i) => i.check === 'event_type').map((i) => i.message);
    expect(msgs.some((m) => /edit or delete/.test(m))).toBe(true);
    expect(msgs.some((m) => /unknown/.test(m))).toBe(true);
  });

  it('accepts customer.erased (personal data outside the log), and only that name', async () => {
    const e = {
      id: 'S1',
      storeId: 'S',
      deviceId: 'kilo-server',
      seq: 1,
      at: '2026-03-10T09:00:00.000Z',
      actor: 'system',
      type: 'customer.erased',
      payload: { customerId: 'c1' },
    } as UnhashedEvent;
    const hash = await hashEvent(GENESIS_HASH, e);
    expect(await auditEvents([{ ...e, prevHash: GENESIS_HASH, hash } as KiloEvent])).toEqual({
      ok: true,
      items: [],
    });
  });
});
