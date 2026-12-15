import type { KiloIdb } from '@kilo/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { idbIdentityStore, loadIdentity, reconcileIdentity } from './identity';

/** The part of the IndexedDB handle the identity store uses: `meta` get and put. */
function fakeDb(): KiloIdb & { meta: Map<string, string> } {
  const meta = new Map<string, string>();
  return {
    meta,
    get: async (_store: string, key: string) => meta.get(key),
    put: async (_store: string, value: string, key: string) => {
      meta.set(key, value);
      return key;
    },
  } as unknown as KiloIdb & { meta: Map<string, string> };
}

beforeEach(() => localStorage.clear());

describe('identity kept in the database', () => {
  it('round-trips through the meta store and ignores a corrupt value', async () => {
    const db = fakeDb();
    const store = idbIdentityStore(db);
    expect(await store.load()).toBeNull();
    await store.save({ storeId: 's1', deviceId: 'd1' });
    expect(await store.load()).toEqual({ storeId: 's1', deviceId: 'd1' });
    db.meta.set('identity', '{oops');
    expect(await store.load()).toBeNull();
  });

  it('restores into localStorage when only the database has it', async () => {
    const store = idbIdentityStore(fakeDb());
    await store.save({ storeId: 's1', deviceId: 'd1' });
    expect(await reconcileIdentity(null, store)).toEqual({ storeId: 's1', deviceId: 'd1' });
    expect(loadIdentity()).toEqual({ storeId: 's1', deviceId: 'd1' });
  });

  it('returns null when neither holds an identity: nothing is invented or adopted', async () => {
    expect(await reconcileIdentity(null, idbIdentityStore(fakeDb()))).toBeNull();
    expect(loadIdentity()).toBeNull();
  });

  it('keeps localStorage as is and copies it into the database when missing there', async () => {
    const db = fakeDb();
    const store = idbIdentityStore(db);
    const local = { storeId: 'local-abcd1234', deviceId: 'old' };
    expect(await reconcileIdentity(local, store)).toEqual(local);
    expect(await store.load()).toEqual(local);
  });
});
