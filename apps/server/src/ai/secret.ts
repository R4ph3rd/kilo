// The provider API key at rest: AES-256-GCM under a key derived from the server secret
// (`KILO_SECRET_KEY`). The store id is authenticated data, so a sealed key cannot be moved to
// another store. Security placeholder to review before internet exposure.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

export const SECRET_MIN_LENGTH = 16;
const SALT = 'kilo/ai-api-key/v1';

export interface SecretBox {
  seal(plain: string, storeId: string): string;
  /** Undefined when the text cannot be opened (other secret, other store, altered). */
  open(sealed: string, storeId: string): string | undefined;
}

/** Undefined when the secret is unset or too short: nothing can then be saved. */
export function secretBox(secret: string | undefined): SecretBox | undefined {
  if (!secret || secret.length < SECRET_MIN_LENGTH) return undefined;
  const key = scryptSync(secret, SALT, 32);
  return {
    seal(plain, storeId) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(storeId));
      const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return ['v1', iv, cipher.getAuthTag(), data]
        .map((x) => (typeof x === 'string' ? x : x.toString('base64url')))
        .join('.');
    },
    open(sealed, storeId) {
      const [version, iv, tag, data] = sealed.split('.');
      if (version !== 'v1' || !iv || !tag || !data) return undefined;
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), {
          authTagLength: 16,
        });
        decipher.setAAD(Buffer.from(storeId));
        decipher.setAuthTag(Buffer.from(tag, 'base64url'));
        return Buffer.concat([
          decipher.update(Buffer.from(data, 'base64url')),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        return undefined;
      }
    },
  };
}
