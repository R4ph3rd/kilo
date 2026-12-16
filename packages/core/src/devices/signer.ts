// FISCAL: record signing port (ECDSA P-256 / SHA-256 over WebCrypto, no dependency).
import { sha256Hex } from '../events/hash.js';

export const SIGNATURE_ALGORITHM = 'ECDSA-P256-SHA256' as const;

/** Signs bytes with the register private key. Signature: base64url of the raw r||s (64 bytes). */
export interface Signer {
  readonly algorithm: typeof SIGNATURE_ALGORITHM;
  /** Public key as JWK, to register with `device.key_registered`. */
  readonly publicKeyJwk: JsonWebKey;
  sign(bytes: Uint8Array): Promise<string>;
}

export interface Verifier {
  verify(bytes: Uint8Array, signature: string): Promise<boolean>;
}

const enc = new TextEncoder();

/** Copy into a plain ArrayBuffer-backed array (what WebCrypto's BufferSource type wants). */
const buf = (b: Uint8Array): Uint8Array<ArrayBuffer> => Uint8Array.from(b);

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Signature input: canonical bytes of the record, a newline, then the previous signature. */
export function signingInput(
  canonical: string,
  prevSignature: string | null | undefined,
): Uint8Array {
  return enc.encode(`${canonical}\n${prevSignature ?? ''}`);
}

export async function signRecord(
  signer: Signer,
  canonical: string,
  prevSignature: string | null | undefined,
): Promise<string> {
  return signer.sign(signingInput(canonical, prevSignature));
}

export async function verifyRecord(
  verifier: Verifier,
  canonical: string,
  prevSignature: string | null | undefined,
  signature: string,
): Promise<boolean> {
  return verifier.verify(signingInput(canonical, prevSignature), signature);
}

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export class WebCryptoSigner implements Signer {
  readonly algorithm = SIGNATURE_ALGORITHM;
  private constructor(
    private readonly privateKey: CryptoKey,
    readonly publicKeyJwk: JsonWebKey,
  ) {}

  /** New key pair. The private key is non-extractable: it can sign but never leave the device. */
  static async generate(): Promise<WebCryptoSigner> {
    const pair = await globalThis.crypto.subtle.generateKey(ECDSA, false, ['sign', 'verify']);
    const jwk = await globalThis.crypto.subtle.exportKey('jwk', pair.publicKey);
    return new WebCryptoSigner(pair.privateKey, jwk);
  }

  /** Rebuild from a stored (non-extractable) key pair, e.g. kept in IndexedDB. */
  static async fromKeyPair(pair: CryptoKeyPair): Promise<WebCryptoSigner> {
    const jwk = await globalThis.crypto.subtle.exportKey('jwk', pair.publicKey);
    return new WebCryptoSigner(pair.privateKey, jwk);
  }

  async sign(bytes: Uint8Array): Promise<string> {
    const sig = await globalThis.crypto.subtle.sign(SIGN, this.privateKey, buf(bytes));
    return toBase64Url(new Uint8Array(sig));
  }
}

export class WebCryptoVerifier implements Verifier {
  private constructor(private readonly publicKey: CryptoKey) {}

  static async fromJwk(jwk: JsonWebKey): Promise<WebCryptoVerifier> {
    const key = await globalThis.crypto.subtle.importKey('jwk', jwk, ECDSA, true, ['verify']);
    return new WebCryptoVerifier(key);
  }

  async verify(bytes: Uint8Array, signature: string): Promise<boolean> {
    const raw = fromBase64Url(signature);
    if (!raw || raw.length !== 64) return false;
    return globalThis.crypto.subtle.verify(SIGN, this.publicKey, buf(raw), buf(bytes));
  }
}

/**
 * Deterministic simulator for tests: signature = SHA-256(secret, bytes). Not a real signature;
 * the same secret verifies, any other secret or byte change fails.
 */
export class SimulatedSigner implements Signer, Verifier {
  readonly algorithm = SIGNATURE_ALGORITHM;
  readonly publicKeyJwk: JsonWebKey;
  constructor(private readonly secret: string) {
    this.publicKeyJwk = { kty: 'EC', crv: 'P-256', x: toBase64Url(enc.encode(secret)), y: 'sim' };
  }
  private async digest(bytes: Uint8Array): Promise<string> {
    return sha256Hex(`${this.secret}|${Array.from(bytes, (b) => b.toString(16)).join('.')}`);
  }
  async sign(bytes: Uint8Array): Promise<string> {
    return this.digest(bytes);
  }
  async verify(bytes: Uint8Array, signature: string): Promise<boolean> {
    return (await this.digest(bytes)) === signature;
  }
}
