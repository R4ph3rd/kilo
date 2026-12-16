// FISCAL: the register signing key. A non-extractable ECDSA P-256 key pair is generated once and
// kept in IndexedDB (structured clone keeps it non-extractable: the private key never leaves the
// device). The Tauri shell reuses this same web store for now.
import { WebCryptoSigner, type Signer } from '@kilo/core';

/** Where the key pair lives. Replaced in tests. */
export interface KeyPairStore {
  load(): Promise<CryptoKeyPair | null>;
  save(pair: CryptoKeyPair): Promise<void>;
}

const DB_NAME = 'kilo-keys';
const STORE = 'keys';
const KEY = 'register-signing';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('key store unavailable'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('key store failed'));
  });
}

/** The IndexedDB store of the key pair (own database, separate from the event store). */
export const idbKeyPairStore: KeyPairStore = {
  async load() {
    const db = await openDb();
    try {
      const value = await request(db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY));
      const pair = value as CryptoKeyPair | undefined;
      return pair?.privateKey && pair.publicKey ? pair : null;
    } finally {
      db.close();
    }
  },
  async save(pair) {
    const db = await openDb();
    try {
      await request(db.transaction(STORE, 'readwrite').objectStore(STORE).put(pair, KEY));
    } finally {
      db.close();
    }
  },
};

/** Generates a non-extractable key pair (the private key can sign, never be exported). */
async function generatePair(): Promise<CryptoKeyPair> {
  return globalThis.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ]);
}

/**
 * The register signer: the stored key pair, or a new one generated and stored once. Returns null
 * when WebCrypto or the key store is unavailable (closures then stay unsigned and the Conformité
 * screen says so). Never throws.
 */
export async function loadOrCreateSigner(
  store: KeyPairStore = idbKeyPairStore,
): Promise<Signer | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    let pair = await store.load();
    if (!pair) {
      pair = await generatePair();
      await store.save(pair);
    }
    return await WebCryptoSigner.fromKeyPair(pair);
  } catch {
    return null;
  }
}

/**
 * A new register key pair, generated and stored (it replaces the stored one). The next command
 * registers its public key (`device.key_registered`); signatures made with the old key stay valid.
 * Returns null when WebCrypto or the key store fails. Never throws.
 */
export async function createNewSigner(
  store: KeyPairStore = idbKeyPairStore,
): Promise<Signer | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const pair = await generatePair();
    await store.save(pair);
    return await WebCryptoSigner.fromKeyPair(pair);
  } catch {
    return null;
  }
}
