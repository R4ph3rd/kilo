import { describe, expect, it } from 'vitest';
import { describeRepos, makeChain, newRepo } from './test-support';

/** Behaviour every ServerEventRepository must share (memory and PostgreSQL). */
describeRepos('repository contract', () => {
  it('stores events and finds them by id and by (device, seq)', async () => {
    const repo = await newRepo();
    const events = await makeChain('A', 3);
    expect(await repo.addAll('S', events)).toEqual([1, 2, 3]);
    expect(await repo.byId('S', 'A-2')).toEqual(events[1]);
    expect(await repo.bySlot('S', 'A', 3)).toEqual(events[2]);
    expect(await repo.byId('T', 'A-2')).toBeUndefined();
    expect(await repo.bySlot('S', 'B', 1)).toBeUndefined();
  });

  it('assigns a monotonic per-store sequence and pages after a cursor', async () => {
    const repo = await newRepo();
    await repo.addAll('S', await makeChain('A', 3));
    await repo.addAll('T', await makeChain('Z', 2, { storeId: 'T' }));
    await repo.addAll('S', await makeChain('B', 2));
    expect(await repo.head('S')).toBe(5);
    expect(await repo.head('T')).toBe(2);
    expect(await repo.head('none')).toBe(0);
    const p1 = await repo.page('S', 0, 4);
    expect(p1.items.map((i) => i.serverSeq)).toEqual([1, 2, 3, 4]);
    expect(p1.more).toBe(true);
    const p2 = await repo.page('S', 4, 4);
    expect(p2.items.map((i) => i.event.id)).toEqual(['B-2']);
    expect(p2.more).toBe(false);
    expect((await repo.page('S', 5, 10)).items).toEqual([]);
  });

  it('cuts a page by bytes but always returns at least one event', async () => {
    const repo = await newRepo();
    await repo.addAll('S', await makeChain('A', 6));
    const seqs = async (after: number, limit: number, maxBytes: number) => {
      const p = await repo.page('S', after, limit, maxBytes);
      return [p.items.map((i) => i.serverSeq), p.more];
    };
    expect(await seqs(0, 500, 1)).toEqual([[1], true]);
    expect(await seqs(5, 500, 1)).toEqual([[6], false]);
    expect(await seqs(0, 500, 1_000_000)).toEqual([[1, 2, 3, 4, 5, 6], false]);
    expect(await seqs(0, 2, 1_000_000)).toEqual([[1, 2], true]);
    const two = (await repo.page('S', 0, 500, 900)).items.length;
    expect(two).toBeGreaterThan(1);
    expect(two).toBeLessThan(6);
    expect((await repo.page('S', 6, 500, 1)).items).toEqual([]);
  });

  it('refuses a duplicate id or slot and stores nothing from the failed batch', async () => {
    const repo = await newRepo();
    const [e1, e2, e3] = await makeChain('A', 3);
    await repo.addAll('S', [e1!]);
    await expect(repo.addAll('S', [e2!, e1!])).rejects.toThrow();
    expect(await repo.byId('S', 'A-2')).toBeUndefined();
    expect(await repo.head('S')).toBe(1);
    await expect(repo.addAll('S', [e2!, e2!])).rejects.toThrow();
    const clash = { ...e3!, id: 'other', seq: 1 };
    await expect(repo.addAll('S', [clash])).rejects.toThrow();
    expect(await repo.head('S')).toBe(1);
  });

  it('groups events by device in seq order', async () => {
    const repo = await newRepo();
    const a = await makeChain('A', 3);
    await repo.addAll('S', [a[2]!, a[0]!, a[1]!]);
    await repo.addAll('S', await makeChain('B', 1));
    const by = await repo.byDevice('S');
    expect([...by.keys()].sort()).toEqual(['A', 'B']);
    expect(by.get('A')!.map((e) => e.seq)).toEqual([1, 2, 3]);
  });

  it('returns the events of one device only, in seq order', async () => {
    const repo = await newRepo();
    const a = await makeChain('A', 3);
    await repo.addAll('S', [a[2]!, a[0]!, a[1]!]);
    await repo.addAll('S', await makeChain('B', 2));
    expect((await repo.deviceEvents('S', 'A')).map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(await repo.deviceEvents('S', 'Z')).toEqual([]);
    expect(await repo.deviceEvents('other', 'A')).toEqual([]);
  });

  it('serialises withDeviceLock tasks of the same device', async () => {
    const repo = await newRepo();
    const order: string[] = [];
    const task = (name: string, ms: number) =>
      repo.withDeviceLock('S', 'A', async () => {
        order.push(`${name}:start`);
        await new Promise((r) => setTimeout(r, ms));
        order.push(`${name}:end`);
      });
    await Promise.all([task('1', 30), task('2', 1), task('3', 1)]);
    expect(order).toEqual(['1:start', '1:end', '2:start', '2:end', '3:start', '3:end']);
    await expect(
      repo.withDeviceLock('S', 'A', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await repo.withDeviceLock('S', 'A', async () => 42)).toBe(42);
  });

  describe('pairing codes and tokens', () => {
    const code = {
      codeHash: 'h1',
      storeId: 'S',
      deviceId: 'A',
      label: 'Caisse',
      role: 'manager' as const,
      expiresAt: 1000,
    };

    it('consumes a code once', async () => {
      const repo = await newRepo();
      await repo.savePairingCode(code);
      expect(await repo.consumePairingCode('h1', 500)).toEqual(code);
      expect(await repo.consumePairingCode('h1', 500)).toBeUndefined();
      expect(await repo.consumePairingCode('unknown', 500)).toBeUndefined();
    });

    it('burns an expired code', async () => {
      const repo = await newRepo();
      await repo.savePairingCode(code);
      expect(await repo.consumePairingCode('h1', 1000)).toBeUndefined();
      expect(await repo.consumePairingCode('h1', 1)).toBeUndefined();
    });

    it('lets only one of two concurrent callers consume a code', async () => {
      const repo = await newRepo();
      await repo.savePairingCode(code);
      const got = await Promise.all([
        repo.consumePairingCode('h1', 1),
        repo.consumePairingCode('h1', 1),
      ]);
      expect(got.filter(Boolean)).toHaveLength(1);
    });

    it('omits the label when there is none', async () => {
      const repo = await newRepo();
      const bare = {
        codeHash: code.codeHash,
        storeId: code.storeId,
        deviceId: code.deviceId,
        role: 'manager' as const,
        expiresAt: code.expiresAt,
      };
      await repo.savePairingCode(bare);
      expect(await repo.consumePairingCode('h1', 1)).toEqual(bare);
    });

    it('finds tokens until revoked, scoped by device and store', async () => {
      const repo = await newRepo();
      const rec = {
        tokenHash: 't1',
        storeId: 'S',
        deviceId: 'A',
        role: 'manager' as const,
        createdAt: 5,
      };
      await repo.saveToken(rec);
      await repo.saveToken({ ...rec, tokenHash: 't2', deviceId: 'B' });
      await repo.saveToken({ ...rec, tokenHash: 't3', storeId: 'T' });
      expect(await repo.findToken('t1')).toEqual(rec);
      expect(await repo.findToken('nope')).toBeUndefined();
      expect(await repo.revokeDevice('A', 9, 'other')).toBe(0);
      expect(await repo.revokeDevice('A', 9, 'S')).toBe(1);
      expect(await repo.findToken('t1')).toBeUndefined();
      expect(await repo.findToken('t2')).toBeDefined();
      expect(await repo.findToken('t3')).toBeDefined();
      expect(await repo.revokeDevice('A', 10)).toBe(1); // t3 is device A in store T
      expect(await repo.revokeDevice('A', 11)).toBe(0);
    });
  });
});
