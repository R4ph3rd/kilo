import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import {
  can,
  changePin,
  createUser,
  ensureBootstrapManager,
  hashPin,
  isValidNewPinFormat,
  isValidPinFormat,
  listUsers,
  PIN_ITERATIONS,
  ROLE_PERMISSIONS,
  signIn,
  signInById,
  signInUserById,
  signInWith,
  timingSafeEqualBytes,
  verifyPin,
  type Action,
} from '../index.js';
import type { UserRole } from '@kilo/core';

const mk = (deviceId = 'D') => new MemoryEventStore({ storeId: 'S', deviceId });

describe('PIN hashing', () => {
  it('uses PBKDF2 with 100000 iterations, a 16-byte salt, and never the PIN', async () => {
    const c = await hashPin('123456');
    expect(c).toMatchObject({ algo: 'PBKDF2-SHA256', iterations: PIN_ITERATIONS });
    expect(PIN_ITERATIONS).toBe(100_000);
    expect(c.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(c)).not.toContain('123456');
    expect((await hashPin('123456')).salt).not.toBe(c.salt);
  });

  it('matches a known PBKDF2-SHA256 vector', async () => {
    const salt = new Uint8Array(16).fill(1);
    const c = await hashPin('123456', salt);
    const { pbkdf2Sync } = await import('node:crypto');
    expect(c.hash).toBe(
      pbkdf2Sync('123456', Buffer.from(salt), 100_000, 32, 'sha256').toString('hex'),
    );
  });

  it('verifies and rejects', async () => {
    const c = await hashPin('432100');
    expect(await verifyPin('432100', c)).toBe(true);
    expect(await verifyPin('432101', c)).toBe(false);
    expect(await verifyPin('', c)).toBe(false);
    expect(await verifyPin('432100', { ...c, salt: 'zz' })).toBe(false);
  });

  it('validates the PIN format: 4 to 8 digits to verify, 6 to 8 digits for a new PIN', async () => {
    for (const bad of ['123', '123456789', 'abcd', '12 4', '']) {
      expect(isValidPinFormat(bad)).toBe(false);
      await expect(hashPin(bad)).rejects.toThrow();
    }
    expect(isValidPinFormat('0000')).toBe(true);
    expect(isValidPinFormat('123456')).toBe(true);

    for (const bad of ['123', '1234', '12345', '123456789', 'abcdef', '12 45 6', '']) {
      expect(isValidNewPinFormat(bad)).toBe(false);
    }
    for (const good of ['123456', '1234567', '12345678']) {
      expect(isValidNewPinFormat(good)).toBe(true);
    }
    await expect(hashPin('1234')).rejects.toThrow('6 to 8 digits');
  });

  it('refuses a 4-digit or 5-digit new PIN on create, change and bootstrap', async () => {
    const store = mk();
    await expect(
      createUser(store, { name: 'Awa', role: 'cashier', pin: '1234', actor: 's' }),
    ).rejects.toThrow('6 to 8 digits');
    await expect(
      createUser(store, { name: 'Awa', role: 'cashier', pin: '12345', actor: 's' }),
    ).rejects.toThrow('6 to 8 digits');
    expect(await listUsers(store)).toHaveLength(0);

    const u = await createUser(store, { name: 'Awa', role: 'cashier', pin: '123456', actor: 's' });
    await expect(changePin(store, u.id, '1234', u.id)).rejects.toThrow('6 to 8 digits');
    expect((await store.all()).map((e) => e.type)).toEqual(['user.created']);
    expect((await signIn(store, 'Awa', '123456')).ok).toBe(true);

    await expect(ensureBootstrapManager(mk(), { name: 'G', pin: '1234' })).rejects.toThrow(
      '6 to 8 digits',
    );
    // A bad PIN is refused even when users already exist, so nothing is silently skipped.
    await expect(ensureBootstrapManager(store, { name: 'G', pin: '1234' })).rejects.toThrow(
      '6 to 8 digits',
    );
  });

  it('a legacy 4-digit credential still verifies and signs in', async () => {
    const { pbkdf2Sync } = await import('node:crypto');
    const salt = new Uint8Array(16).fill(3);
    const legacy = {
      algo: 'PBKDF2-SHA256' as const,
      iterations: PIN_ITERATIONS,
      salt: Buffer.from(salt).toString('hex'),
      hash: pbkdf2Sync('1234', Buffer.from(salt), PIN_ITERATIONS, 32, 'sha256').toString('hex'),
    };
    expect(await verifyPin('1234', legacy)).toBe(true);
    expect(await verifyPin('1235', legacy)).toBe(false);

    const store = mk();
    await store.append({
      type: 'user.created',
      actor: 'system',
      payload: {
        user: { id: 'legacy-user', name: 'Awa', role: 'cashier' },
        credential: legacy,
      },
    });
    expect(await signInUserById(store, 'legacy-user', '1234')).toEqual({
      ok: true,
      user: { id: 'legacy-user', name: 'Awa', role: 'cashier' },
    });
    expect(await signIn(store, 'Awa', '1234')).toMatchObject({ ok: true });
    expect(await signIn(store, 'Awa', '123400')).toEqual({ ok: false, reason: 'invalid' });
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

  it('does not exit early: every byte is read even after a mismatch', () => {
    const reads: number[] = [];
    const probe = (bytes: number[]) =>
      new Proxy(new Uint8Array(bytes), {
        get(target, prop) {
          if (typeof prop === 'string' && /^\d+$/.test(prop)) reads.push(Number(prop));
          return Reflect.get(target, prop, target);
        },
      });
    const a = probe([0, 1, 2, 3, 4, 5, 6, 7]);
    const b = new Uint8Array([9, 1, 2, 3, 4, 5, 6, 7]);
    expect(timingSafeEqualBytes(a, b)).toBe(false);
    expect(new Set(reads)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  });
});

describe('users', () => {
  it('stores no PIN in the event log', async () => {
    const store = mk();
    await createUser(store, { name: 'Awa', role: 'manager', pin: '987654', actor: 'system' });
    expect(JSON.stringify(await store.all())).not.toContain('987654');
    expect((await store.all())[0]!.type).toBe('user.created');
  });

  it('signs in with the right PIN only', async () => {
    const store = mk();
    const awa = await createUser(store, {
      name: 'Awa',
      role: 'cashier',
      pin: '111111',
      actor: 'system',
    });
    expect(await signIn(store, 'awa', '111111')).toEqual({ ok: true, user: awa });
    expect(await signIn(store, 'Awa', '111112')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signIn(store, 'Nobody', '111111')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signIn(store, 'Awa', 'x')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('changes the PIN through an event and the old one stops working', async () => {
    const store = mk();
    const u = await createUser(store, {
      name: 'Awa',
      role: 'receiver',
      pin: '111111',
      actor: 'system',
    });
    await changePin(store, u.id, '222222', u.id);
    expect((await store.all()).map((e) => e.type)).toEqual(['user.created', 'user.pin_changed']);
    expect((await signIn(store, 'Awa', '111111')).ok).toBe(false);
    expect((await signIn(store, 'Awa', '222222')).ok).toBe(true);
    await expect(changePin(store, 'ghost', '222222', 'x')).rejects.toThrow();
  });

  it('rejects duplicate names, bad roles and empty names', async () => {
    const store = mk();
    await createUser(store, { name: 'Awa', role: 'cashier', pin: '111111', actor: 's' });
    await expect(
      createUser(store, { name: ' awa ', role: 'cashier', pin: '111111', actor: 's' }),
    ).rejects.toThrow();
    await expect(
      createUser(store, { name: 'B', role: 'boss' as UserRole, pin: '111111', actor: 's' }),
    ).rejects.toThrow();
    await expect(
      createUser(store, { name: ' ', role: 'cashier', pin: '111111', actor: 's' }),
    ).rejects.toThrow();
  });

  it('bootstraps one manager on first run, even when called concurrently', async () => {
    const store = mk();
    const [a, b] = await Promise.all([
      ensureBootstrapManager(store, { name: 'Gérant', pin: '123456' }),
      ensureBootstrapManager(store, { name: 'Gérant', pin: '123456' }),
    ]);
    expect(a).toEqual(b);
    expect(a?.role).toBe('manager');
    expect(await ensureBootstrapManager(store, { name: 'Autre', pin: '123456' })).toBeUndefined();
    expect(await listUsers(store)).toHaveLength(1);
  });

  it('converges on the latest PIN change regardless of import order', async () => {
    const a = mk('A');
    const u = await createUser(a, { name: 'Awa', role: 'cashier', pin: '111111', actor: 's' });
    await changePin(a, u.id, '222222', 's');
    const events = await a.all();
    const b = mk('B');
    await b.importRemote([events[1]!]);
    await b.importRemote([events[0]!]);
    expect((await signIn(b, 'Awa', '222222')).ok).toBe(true);
  });
});

describe('PIN iteration bound', () => {
  it('rejects a credential whose iterations differ from PIN_ITERATIONS, even with a correct PIN', async () => {
    const salt = new Uint8Array(16).fill(7);
    const { pbkdf2Sync } = await import('node:crypto');
    // The correct hash for the claimed count, so only the iteration bound can reject it.
    for (const iterations of [1, 1_000, PIN_ITERATIONS - 1, PIN_ITERATIONS + 1]) {
      const hash = pbkdf2Sync('432100', Buffer.from(salt), iterations, 32, 'sha256').toString(
        'hex',
      );
      const credential = {
        algo: 'PBKDF2-SHA256' as const,
        iterations,
        salt: Buffer.from(salt).toString('hex'),
        hash,
      };
      expect(await verifyPin('432100', credential)).toBe(false);
    }
    // Huge counts are refused before any derivation, so a synced event cannot freeze sign-in.
    const huge = {
      algo: 'PBKDF2-SHA256' as const,
      iterations: 2_000_000_000,
      salt: '00'.repeat(16),
      hash: '00'.repeat(32),
    };
    expect(await verifyPin('432100', huge)).toBe(false);
    const good = await hashPin('432100');
    expect(await verifyPin('432100', good)).toBe(true);
  });
});

describe('sign-in by id', () => {
  it('two users with the same name each sign in only with their own PIN', async () => {
    const a = mk('A');
    const first = await createUser(a, { name: 'Awa', role: 'cashier', pin: '111111', actor: 's' });
    // Simulate a duplicate name arriving from another device through sync.
    const b = mk('B');
    const second = await createUser(b, {
      name: 'Awa',
      role: 'receiver',
      pin: '222222',
      actor: 's',
    });
    await a.importRemote(await b.all());
    const users = await listUsers(a);
    expect(users.filter((u) => u.name === 'Awa')).toHaveLength(2);

    expect(await signInById(users, second.id, '222222')).toEqual({ ok: true, user: second });
    expect(await signInById(users, second.id, '111111')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signInById(users, first.id, '111111')).toEqual({ ok: true, user: first });
    expect(await signInById(users, first.id, '222222')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signInById(users, 'ghost', '111111')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signInUserById(a, second.id, '222222')).toEqual({ ok: true, user: second });
  });

  it('refuses a name shared by several users rather than checking the wrong credential', async () => {
    const a = mk('A');
    await createUser(a, { name: 'Awa', role: 'cashier', pin: '111111', actor: 's' });
    const b = mk('B');
    await createUser(b, { name: 'Awa', role: 'receiver', pin: '222222', actor: 's' });
    await a.importRemote(await b.all());
    const users = await listUsers(a);
    expect(await signInWith(users, 'Awa', '111111')).toEqual({ ok: false, reason: 'invalid' });
    expect(await signInWith(users, 'Awa', '222222')).toEqual({ ok: false, reason: 'invalid' });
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
      'period.close': true,
      'price.validate': true,
      'label.print': true,
      'register.export': true,
      'chain.audit': true,
      'product.photo': true,
      settings: true,
    },
    cashier: {
      receive: false,
      sell: true,
      refund: true,
      drawer: true,
      'day.close': false,
      'period.close': false,
      'price.validate': false,
      'label.print': true,
      'register.export': false,
      'chain.audit': false,
      'product.photo': false,
      settings: false,
    },
    receiver: {
      receive: true,
      sell: false,
      refund: false,
      drawer: false,
      'day.close': false,
      'period.close': false,
      'price.validate': false,
      'label.print': true,
      'register.export': false,
      'chain.audit': false,
      'product.photo': true,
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
