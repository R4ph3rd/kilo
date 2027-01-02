// Deterministic event order. Timestamps can tie (a clock that does not move) and event ids are
// random, so neither may decide which of two events is the later one: the chain position does.

export interface EventOrigin {
  deviceId: string;
  /** Position in the device's hash chain, from 1. */
  seq: number;
}

export interface EventStamp extends EventOrigin {
  /** UTC ISO 8601. */
  at: string;
}

/** Chain position: by `seq` within a device (the order of writing), by device id across devices. */
export function compareEventOrigins(a: EventOrigin, b: EventOrigin): number {
  if (a.deviceId !== b.deviceId) return a.deviceId < b.deviceId ? -1 : 1;
  return a.seq - b.seq;
}

/**
 * Total order on events by (at, deviceId, seq): independent of arrival order, and on one device
 * a tie on `at` keeps the order of writing. Across devices a tie is settled by device id only.
 */
export function compareEventStamps(a: EventStamp, b: EventStamp): number {
  if (a.at !== b.at) return a.at < b.at ? -1 : 1;
  return compareEventOrigins(a, b);
}
