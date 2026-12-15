import { computeEventHash, GENESIS_HASH, type KiloEvent } from '@kilo/core';

export interface DeviceChainReport {
  deviceId: string;
  count: number;
  maxSeq: number;
  ok: boolean;
  /** Missing seq ranges still in transit. Not a failure. */
  gaps: { from: number; to: number }[];
  error?: { seq: number; reason: string };
}

export async function verifyDeviceChain(
  deviceId: string,
  events: KiloEvent[],
): Promise<DeviceChainReport> {
  const report: DeviceChainReport = {
    deviceId,
    count: events.length,
    maxSeq: events.at(-1)?.seq ?? 0,
    ok: true,
    gaps: [],
  };
  let prev: KiloEvent | undefined;
  for (const e of events) {
    const fail = (reason: string) => {
      report.ok = false;
      report.error = { seq: e.seq, reason };
      return report;
    };
    if ((await computeEventHash(e)) !== e.hash) return fail('hash mismatch');
    if (!prev) {
      if (e.seq === 1 && e.prevHash !== GENESIS_HASH)
        return fail('first event does not link to genesis');
    } else if (e.seq === prev.seq) {
      return fail('duplicate seq');
    } else if (e.seq === prev.seq + 1) {
      if (e.prevHash !== prev.hash) return fail(`prevHash does not match event seq ${prev.seq}`);
    } else {
      report.gaps.push({ from: prev.seq + 1, to: e.seq - 1 });
    }
    prev = e;
  }
  if (events[0] && events[0].seq > 1) report.gaps.unshift({ from: 1, to: events[0].seq - 1 });
  return report;
}
