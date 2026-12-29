/** What the update check remembers on this device: when it ran, what it found, « Plus tard ». */
import { isNewer, type Update } from './release';

export const UPDATE_KEY = 'kilo.update';
export const DAY_MS = 24 * 60 * 60 * 1000;
/** A failed check (offline, rate limit) is tried again after this. */
export const RETRY_MS = 60 * 60 * 1000;

export interface UpdateMemory {
  checkedAt?: number;
  failed?: boolean;
  update?: Update;
  snoozedUntil?: number;
}

export function loadMemory(current: string): UpdateMemory {
  try {
    const m = JSON.parse(localStorage.getItem(UPDATE_KEY) ?? '{}') as UpdateMemory;
    // Installed meanwhile (or anything unexpected): forget the release.
    if (m.update && !isNewer(m.update.version, current)) delete m.update;
    return m;
  } catch {
    return {};
  }
}

export function saveMemory(memory: UpdateMemory): void {
  try {
    localStorage.setItem(UPDATE_KEY, JSON.stringify(memory));
  } catch {
    // without storage the check simply runs again
  }
}

export function checkDue(m: UpdateMemory, now: number): boolean {
  if (m.checkedAt === undefined) return true;
  const age = now - m.checkedAt;
  // A clock moved backwards never blocks the check for long.
  return age < 0 || age >= (m.failed ? RETRY_MS : DAY_MS);
}
