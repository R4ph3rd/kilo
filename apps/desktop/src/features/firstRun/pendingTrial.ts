import type { AutoSetupRequest, AutoSetupResult } from '@kilo/core';

/**
 * The trial dataset the wizard still has to load, kept on the device so that a start cut short is
 * finished at the next one. Store name and address only: no PIN, no secret.
 */
export interface PendingTrial {
  storeId: string;
  kind: NonNullable<AutoSetupResult['trialKind']>;
  storeName: string;
  addressLines: AutoSetupRequest['addressLines'];
}

export const PENDING_TRIAL_KEY = 'kilo.trialPending';

export function notePendingTrial(pending: PendingTrial): void {
  try {
    localStorage.setItem(PENDING_TRIAL_KEY, JSON.stringify(pending));
  } catch {
    // Storage refused: the dataset can still be loaded from Réglages.
  }
}

export function readPendingTrial(): PendingTrial | null {
  try {
    const raw = JSON.parse(
      localStorage.getItem(PENDING_TRIAL_KEY) ?? 'null',
    ) as Partial<PendingTrial> | null;
    if (
      typeof raw?.storeId !== 'string' ||
      (raw.kind !== 'bulk' && raw.kind !== 'greengrocer') ||
      typeof raw.storeName !== 'string' ||
      !Array.isArray(raw.addressLines) ||
      !raw.addressLines.every((l) => typeof l === 'string')
    ) {
      return null;
    }
    return raw as PendingTrial;
  } catch {
    return null;
  }
}

export function clearPendingTrial(): void {
  try {
    localStorage.removeItem(PENDING_TRIAL_KEY);
  } catch {
    // Nothing to do: an already loaded store is never loaded twice.
  }
}
