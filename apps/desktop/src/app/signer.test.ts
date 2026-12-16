import { describe, expect, it } from 'vitest';
import { loadOrCreateSigner, type KeyPairStore } from './signer';

function memoryKeys(): KeyPairStore & { saves: number } {
  let pair: CryptoKeyPair | null = null;
  const store = {
    saves: 0,
    load: async () => pair,
    save: async (p: CryptoKeyPair) => {
      pair = p;
      store.saves += 1;
    },
  };
  return store;
}

describe('register signing key', () => {
  it('generates a non-extractable key once and reuses it', async () => {
    const keys = memoryKeys();
    const first = await loadOrCreateSigner(keys);
    const second = await loadOrCreateSigner(keys);
    expect(first).not.toBeNull();
    expect(keys.saves).toBe(1);
    expect(second!.publicKeyJwk).toEqual(first!.publicKeyJwk);
    const stored = await keys.load();
    expect(stored!.privateKey.extractable).toBe(false);
    await expect(
      globalThis.crypto.subtle.exportKey('jwk', stored!.privateKey),
    ).rejects.toBeDefined();
    expect(typeof (await first!.sign(new Uint8Array([1, 2, 3])))).toBe('string');
  });

  it('gives null, never an error, when the key store fails', async () => {
    const broken: KeyPairStore = {
      load: async () => {
        throw new Error('no indexeddb');
      },
      save: async () => undefined,
    };
    expect(await loadOrCreateSigner(broken)).toBeNull();
  });
});
