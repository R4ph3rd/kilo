import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import {
  can,
  changePin,
  createUser,
  ensureBootstrapManager,
  hashPin,
  isValidPinFormat,
  listUsers,
  PIN_ITERATIONS,
  ROLE_PERMISSIONS,
  signIn,
  timingSafeEqualBytes,
  verifyPin,
  type Action,
} from '../index.js';
import type { UserRole } from '@kilo/core';

const mk = (deviceId = 'D') => new MemoryEventStore({ storeId: 'S', deviceId });

describe('PIN hashing', () => {
  it('uses PBKDF2 with 100000 iterations, a 16-byte salt, and never the PIN', async () => {
    const c = await hashPin('1234');
    expect(c).toMatchObject({ algo: 'PBKDF2-SHA256', iterations: PIN_ITERATIONS });
    expect(PIN_ITERATIONS).toBe(100_000);
    expect(c.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(c)).not.toContain('1234');
    expect((await hashPin('1234')).salt).not.toBe(c.salt);
  });

  it('matches a known PBKDF2-SHA256 vector', async () => {
    const salt = new Uint8Array(16).fill(1);
    const c = await hashPin('1234', salt);
    const { pbkdf2Sync } = await import('node:crypto');
    expect(c.hash).toBe(
      pbkdf2Sync('1234', Buffer.from(salt), 100_000, 32, 'sha256').toString('hex'),
    );
  });

  it('verifies and rejects', async () => {
    const c = await hashPin('4321');
    expect(await verifyPin('4321', c)).toBe(true);
    expect(await verifyPin('4322', c)).toBe(false);
    expect(await verifyPin('', c)).toBe(false);
    expect(await verifyPin('4321', { ...c, salt: 'zz' })).toBe(false);
  });

  it('validates the PIN format', async () => {
    for (const bad of ['123', '123456789', 'abcd', '12 4', '']) {
      expect(isValidPinFormat(bad)).toBe(false);
      await expect(hashPin(bad)).rejects.toThrow();
    }
    expect(isValidPinFormat('0000')).toBe(true);
  });

  it('timing-safe compare is correct for equal, different and unequal-length inputs', () => {
    const a = new Uint8Array([1, 2, 3]);
    expect(timingSafeEqualBytes(a, new Uint8Array([1, 2, 3]))).toBe(true);
    expect(timingSafeEqualBytes(a, new Uint8Array([1, 2, 4]))).toBe(false);
    expect(timingSafeEqualBytes(a, new Uint8Array([9, 2, 3]))).toBe(false);
    expect(timingSafeEqualBytes(a, new Uint8Array([1, 2]))).toBe(false);
    expect(timingSafeEqualBytes(a, new Uint8Array([1, 2, 3, 0]))).toBe(false);
    expect(timingSafeEqualBytes(new Uint8Array(), new Uint8Array())).toBe(true);
  });
});

describe('users', () => {
  it('stores no PIN in the event log', async () => {
    const store = mk();
    await createUser(store, { name: 'Awa', role: 'manager', pin: '9876', actor: 'system' });
    expect(JSON.stringify(await store.all())).not.toContain('9876');
    expect((await store.all())[0]!.type).toBe('user.created');
  });

  it('signs in with the right PIN only', async () => {
    const store = mk();
    const awa = await createUser(store, {
      name: 'Awa',
      role: 'cashier',
      pin: '1111',
      actor: 'system',
    });
    expect(await signIn(store, 'awa', '1111')).toEqual({ ok: true, user: awa });
    expect(await signIn(store, 'Awa', '1112')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signIn(store, 'Nobody', '1111')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signIn(store, 'Awa', 'x')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('changes the PIN through an event and the old one stops working', async () => {
    const store = mk();
    const u = await createUser(store, {
      name: 'Awa',
      role: 'receiver',
      pin: '1111',
      actor: 'system',
    });
    await changePin(store, u.id, '2222', u.id);
    expect((await store.all()).map((e) => e.type)).toEqual(['user.created', 'user.pin_changed']);
    expect((await signIn(store, 'Awa', '1111')).ok).toBe(false);
    expect((await signIn(store, 'Awa', '2222')).ok).toBe(true);
    await expect(changePin(store, 'ghost', '2222', 'x')).rejects.toThrow();
  });

  it('rejects duplicate names, bad roles and empty names', async () => {
    const store = mk();
    await createUser(store, { name: 'Awa', role: 'cashier', pin: '1111', actor: 's' });
    await expect(
      createUser(store, { name: ' awa ', role: 'cashier', pin: '1111', actor: 's' }),
    ).rejects.toThrow();
    await expect(
      createUser(store, { name: 'B', role: 'boss' as UserRole, pin: '1111', actor: 's' }),
    ).rejects.toThrow();
    await expect(
      createUser(store, { name: ' ', role: 'cashier', pin: '1111', actor: 's' }),
    ).rejects.toThrow();
  });

  it('bootstraps one manager on first run, even when called concurrently', async () => {
    const store = mk();
    const [a, b] = await Promise.all([
      ensureBootstrapManager(store, { name: 'Gérant', pin: '1234' }),
      ensureBootstrapManager(store, { name: 'Gérant', pin: '1234' }),
    ]);
    expect(a).toEqual(b);
    expect(a?.role).toBe('manager');
    expect(await ensureBootstrapManager(store, { name: 'Autre', pin: '1234' })).toBeUndefined();
    expect(await listUsers(store)).toHaveLength(1);
  });

  it('converges on the latest PIN change regardless of import order', async () => {
    const a = mk('A');
    const u = await createUser(a, { name: 'Awa', role: 'cashier', pin: '1111', actor: 's' });
    await changePin(a, u.id, '2222', 's');
    const events = await a.all();
    const b = mk('B');
    await b.importRemote([events[1]!]);
    await b.importRemote([events[0]!]);
    expect((await signIn(b, 'Awa', '2222')).ok).toBe(true);
  });
});

describe('role guard', () => {
  const table: Record<UserRole, Record<Action, boolean>> = {
    manager: {
      receive: true,
      sell: true,
      refund: true,
      drawer: true,
      'day.close': true,
      'price.validate': true,
      'register.export': true,
      settings: true,
    },
    cashier: {
      receive: false,
      sell: true,
      refund: true,
      drawer: true,
      'day.close': false,
      'price.validate': false,
      'register.export': false,
      settings: false,
    },
    receiver: {
      receive: true,
      sell: false,
      refund: false,
      drawer: false,
      'day.close': false,
      'price.validate': false,
      'register.export': false,
      settings: false,
    },
  };
  for (const role of Object.keys(table) as UserRole[]) {
    for (const action of Object.keys(table[role]) as Action[]) {
      it(`${role} ${table[role][action] ? 'can' : 'cannot'} ${action}`, () => {
        expect(can(role, action)).toBe(table[role][action]);
      });
    }
  }
  it('denies unknown roles and actions', () => {
    expect(can('boss' as UserRole, 'sell')).toBe(false);
    expect(can('manager', 'nuke' as Action)).toBe(false);
    expect(Object.keys(ROLE_PERMISSIONS)).toHaveLength(3);
  });
});
