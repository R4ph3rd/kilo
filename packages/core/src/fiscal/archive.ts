// FISCAL: monthly archive of the event log, manifest and offline consistency checks.
// Pure: no I/O. The server signs and stores; `verifyArchive` (server CLI) adds signature and audit.
import { canonicalJson, computeEventHash, GENESIS_HASH } from '../events/hash.js';
import { validateEventShape } from '../events/validate.js';
import type { KiloEvent } from '../events/types.js';
import { signingInput } from '../devices/signer.js';
import type { ClosureTotals, GrandTotals } from './totals.js';

export const ARCHIVE_FORMAT = 'kilo-archive/1' as const;
export const ARCHIVE_ALGORITHM = 'ECDSA-P256-SHA256' as const;

export interface ArchiveDeviceRange {
  count: number;
  firstSeq: number;
  lastSeq: number;
  firstHash: string;
  lastHash: string;
}

/** Totals copied from the `month.closed` event the archive is built for. */
export interface ArchiveClosure {
  eventId: string;
  deviceId: string;
  salesCount: number;
  totalMicros: number;
  headHash: string;
  totals?: ClosureTotals;
  grand?: GrandTotals;
}

export interface ArchiveManifestBody {
  format: typeof ARCHIVE_FORMAT;
  algorithm: typeof ARCHIVE_ALGORITHM;
  storeId: string;
  /** YYYY-MM (Europe/Paris). */
  month: string;
  eventCount: number;
  counts: Record<string, number>;
  closure: ArchiveClosure;
  devices: Record<string, ArchiveDeviceRange>;
  /** UTC ISO 8601. */
  createdAt: string;
  softwareVersion: string;
  /** Public key of the signing server key (JWK). */
  publicKeyJwk: JsonWebKey;
}

export interface ArchiveManifest extends ArchiveManifestBody {
  /** base64url ECDSA signature over `manifestSigningBytes(body)`. */
  signature: string;
}

const parisMonthFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
});

/** YYYY-MM of an instant in Europe/Paris. Empty string when the instant is invalid. */
export function parisMonthOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = parisMonthFmt.formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  return `${y}-${m}`;
}

/**
 * The events of the archive of `month`, per device in seq order, devices sorted by id.
 * FISCAL choice: the archive is cumulative, so it can be audited alone (the audit needs the chain
 * from seq 1). Per device: the contiguous prefix from seq 1 of events dated up to the end of
 * `month`; for the device that wrote the closure, up to the closure event and its JET entry.
 */
export function selectArchiveEvents(
  byDevice: ReadonlyMap<string, readonly KiloEvent[]>,
  month: string,
  closure: { deviceId: string; seq: number },
): KiloEvent[] {
  const out: KiloEvent[] = [];
  for (const deviceId of [...byDevice.keys()].sort()) {
    const list = [...(byDevice.get(deviceId) ?? [])].sort((a, b) => a.seq - b.seq);
    let expected = 1;
    for (const e of list) {
      if (e.seq !== expected) break; // gap: the rest is not yet synced
      const isClosingDevice = deviceId === closure.deviceId;
      const keep = isClosingDevice
        ? e.seq <= closure.seq ||
          // the JET entry the device writes right after the closure (the audit expects it)
          (e.seq === closure.seq + 1 && e.type === 'tech.event' && e.payload.kind === 'closure')
        : (parisMonthOf(e.at) || '9999-99') <= month;
      if (!keep) break;
      out.push(e);
      expected++;
    }
  }
  return out;
}

export function archiveCounts(events: readonly KiloEvent[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const e of events) counts[e.type] = (counts[e.type] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export function archiveDeviceRanges(
  events: readonly KiloEvent[],
): Record<string, ArchiveDeviceRange> {
  const out: Record<string, ArchiveDeviceRange> = {};
  for (const e of events) {
    const r = out[e.deviceId];
    if (!r) {
      out[e.deviceId] = {
        count: 1,
        firstSeq: e.seq,
        lastSeq: e.seq,
        firstHash: e.hash,
        lastHash: e.hash,
      };
    } else {
      r.count++;
      r.lastSeq = e.seq;
      r.lastHash = e.hash;
    }
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export function closureOf(e: Extract<KiloEvent, { type: 'month.closed' }>): ArchiveClosure {
  const p = e.payload;
  return {
    eventId: e.id,
    deviceId: e.deviceId,
    salesCount: p.salesCount,
    totalMicros: p.totalMicros,
    headHash: p.headHash,
    ...(p.totals ? { totals: p.totals } : {}),
    ...(p.grand ? { grand: p.grand } : {}),
  };
}

/** Manifest without signature, from the selected events and the closure event. */
export function buildArchiveManifestBody(input: {
  storeId: string;
  month: string;
  events: readonly KiloEvent[];
  closureEvent: Extract<KiloEvent, { type: 'month.closed' }>;
  createdAt: string;
  softwareVersion: string;
  publicKeyJwk: JsonWebKey;
}): ArchiveManifestBody {
  return {
    format: ARCHIVE_FORMAT,
    algorithm: ARCHIVE_ALGORITHM,
    storeId: input.storeId,
    month: input.month,
    eventCount: input.events.length,
    counts: archiveCounts(input.events),
    closure: closureOf(input.closureEvent),
    devices: archiveDeviceRanges(input.events),
    createdAt: input.createdAt,
    softwareVersion: input.softwareVersion,
    publicKeyJwk: input.publicKeyJwk,
  };
}

/** The exact bytes the server signs: canonical JSON of the manifest without `signature`. */
export function manifestSigningBytes(body: ArchiveManifestBody): Uint8Array {
  return signingInput(canonicalJson(body), null);
}

/**
 * Archive file: manifest line (canonical JSON, signature included) then one canonical event per
 * line, each line ending with a newline.
 */
export function serializeArchive(manifest: ArchiveManifest, events: readonly KiloEvent[]): string {
  return [manifest, ...events].map((x) => `${canonicalJson(x)}\n`).join('');
}

export type ParsedArchive =
  { ok: true; manifest: ArchiveManifest; events: KiloEvent[] } | { ok: false; error: string };

export function parseArchive(text: string): ParsedArchive {
  if (typeof text !== 'string' || text === '') return { ok: false, error: 'empty archive' };
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  let manifest: unknown;
  try {
    manifest = JSON.parse(lines[0] ?? '');
  } catch {
    return { ok: false, error: 'manifest line is not JSON' };
  }
  const m = manifest as Partial<ArchiveManifest> | null;
  if (
    typeof m !== 'object' ||
    m === null ||
    m.format !== ARCHIVE_FORMAT ||
    typeof m.storeId !== 'string' ||
    typeof m.month !== 'string' ||
    typeof m.signature !== 'string' ||
    typeof m.eventCount !== 'number' ||
    typeof m.counts !== 'object' ||
    m.counts === null ||
    typeof m.devices !== 'object' ||
    m.devices === null ||
    typeof m.closure !== 'object' ||
    m.closure === null ||
    typeof m.publicKeyJwk !== 'object' ||
    m.publicKeyJwk === null
  ) {
    return { ok: false, error: 'manifest is missing fields or has an unknown format' };
  }
  const events: KiloEvent[] = [];
  for (let i = 1; i < lines.length; i++) {
    let v: unknown;
    try {
      v = JSON.parse(lines[i]!);
    } catch {
      return { ok: false, error: `line ${i + 1} is not JSON` };
    }
    const bad = validateEventShape(v);
    if (bad) return { ok: false, error: `line ${i + 1}: malformed event: ${bad}` };
    events.push(v as KiloEvent);
  }
  return { ok: true, manifest: m as ArchiveManifest, events };
}

const same = (a: unknown, b: unknown): boolean => {
  try {
    return canonicalJson(a) === canonicalJson(b);
  } catch {
    return false;
  }
};

/**
 * Consistency of the events with the manifest (no signature, no audit): store, hashes, chains,
 * counts, per-device first and last hash, and the closure totals against the `month.closed`
 * event. Returns human readable problems, empty when consistent.
 */
export async function checkArchiveConsistency(
  manifest: ArchiveManifest,
  events: readonly KiloEvent[],
): Promise<string[]> {
  const errors: string[] = [];
  if (events.length !== manifest.eventCount)
    errors.push(`event count ${events.length} differs from the manifest (${manifest.eventCount})`);
  for (const e of events) {
    if (e.storeId !== manifest.storeId) errors.push(`event ${e.id} belongs to another store`);
    let h: string | null;
    try {
      h = await computeEventHash(e);
    } catch {
      h = null;
    }
    if (h !== e.hash) errors.push(`event ${e.id} (seq ${e.seq}): content does not match its hash`);
  }
  const last = new Map<string, KiloEvent>();
  for (const e of events) {
    const prev = last.get(e.deviceId);
    if (!prev) {
      if (e.seq === 1 && e.prevHash !== GENESIS_HASH)
        errors.push(`device ${e.deviceId}: first event does not link to genesis`);
    } else if (e.seq !== prev.seq + 1) {
      errors.push(`device ${e.deviceId}: seq ${e.seq} follows seq ${prev.seq} (gap or reorder)`);
    } else if (e.prevHash !== prev.hash) {
      errors.push(`device ${e.deviceId}: chain broken at seq ${e.seq}`);
    }
    last.set(e.deviceId, e);
  }
  if (!same(archiveCounts(events), manifest.counts))
    errors.push('counts by type differ from the manifest');
  if (!same(archiveDeviceRanges(events), manifest.devices))
    errors.push('first/last hash per device differ from the manifest');
  const closing = events.find((e) => e.id === manifest.closure.eventId);
  if (!closing || closing.type !== 'month.closed') {
    errors.push('the month.closed event of the manifest is not in the archive');
  } else {
    if (closing.payload.month !== manifest.month)
      errors.push('closure event is for another month than the manifest');
    if (!same(closureOf(closing), manifest.closure))
      errors.push('closure totals differ from the month.closed event');
  }
  return errors;
}
