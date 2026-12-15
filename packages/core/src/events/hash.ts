import type { KiloEvent, UnhashedEvent } from './types.js';

export const GENESIS_HASH = '0'.repeat(64);

/** Canonical JSON: sorted keys, no whitespace, undefined properties omitted. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new TypeError('Non-finite number in event');
    }
    if (typeof value === 'bigint') throw new TypeError('BigInt in event');
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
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
