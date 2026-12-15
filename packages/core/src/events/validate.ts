import { validateEventPayload } from './payload.js';
import { isKiloEventType } from './types.js';

const HEX64 = /^[0-9a-f]{64}$/;
const ISO_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/;

/** Structural validation of an untrusted event. Returns the problem, or undefined if fine. */
export function validateEventShape(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return 'not an object';
  }
  const e = value as Record<string, unknown>;
  for (const key of ['id', 'storeId', 'deviceId', 'actor'] as const) {
    if (typeof e[key] !== 'string' || e[key] === '') return `${key} must be a non-empty string`;
  }
  if (typeof e.seq !== 'number' || !Number.isSafeInteger(e.seq) || e.seq < 1) {
    return 'seq must be an integer >= 1';
  }
  if (typeof e.at !== 'string' || !ISO_AT.test(e.at) || Number.isNaN(Date.parse(e.at))) {
    return 'at must be an ISO 8601 UTC timestamp';
  }
  if (!isKiloEventType(e.type)) return 'unknown type';
  if (typeof e.payload !== 'object' || e.payload === null || Array.isArray(e.payload)) {
    return 'payload must be an object';
  }
  const badPayload = validateEventPayload(e.type, e.payload);
  if (badPayload) return badPayload;
  if (typeof e.prevHash !== 'string' || !HEX64.test(e.prevHash)) return 'prevHash must be 64 hex';
  if (typeof e.hash !== 'string' || !HEX64.test(e.hash)) return 'hash must be 64 hex';
  return undefined;
}
