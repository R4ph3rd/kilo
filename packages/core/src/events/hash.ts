import type { KiloEvent, UnhashedEvent } from './types.js';

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Canonical JSON: sorted keys, no whitespace, undefined object properties omitted.
 * Throws on anything that is not plain JSON data (Date, Map, Set, class instances,
 * functions, symbols, bigint, non-finite numbers, undefined in arrays or at top level),
 * so such values can never be silently hashed as `{}` or `null`.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return JSON.stringify(value);
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('Non-finite number in event');
      return JSON.stringify(value);
    case 'bigint':
      throw new TypeError('BigInt in event');
    case 'object':
      break;
    default:
      throw new TypeError(`Unsupported ${typeof value} in event`);
  }
  if (Array.isArray(value)) {
    return `[${value
      .map((v, i) => {
        if (v === undefined) throw new TypeError(`undefined in array at index ${i}`);
        return canonicalJson(v);
      })
      .join(',')}]`;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new TypeError('Non-plain object in event');
  }
  const obj = value as Record<string, unknown>;
  const parts: string[] = [];
  for (const key of Object.keys(obj).sort()) {
    if (obj[key] === undefined) continue;
    parts.push(`${JSON.stringify(key)}:${canonicalJson(obj[key])}`);
  }
  return `{${parts.join(',')}}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashEvent(prevHash: string, event: UnhashedEvent): Promise<string> {
  return sha256Hex(canonicalJson({ ...event, prevHash }));
}

/** Recompute the hash of a stored event from its own fields. */
export async function computeEventHash(event: KiloEvent): Promise<string> {
  const { hash: _hash, prevHash, ...rest } = event;
  void _hash;
  return hashEvent(prevHash, rest as UnhashedEvent);
}
