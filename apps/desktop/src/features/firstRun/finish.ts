import { STORE_SETTING_KEYS, type AutoSetupRequest, type AutoSetupResult } from '@kilo/core';
import {
  listUsers,
  loadPilotDataset,
  type Kilo,
  type PilotDataset,
  type UserRecord,
} from '@kilo/db';
import type { MutableRefObject } from 'react';
import type { Services } from '../../app/services';
import { loadTrialFixture } from '../settings/pilotFixtures';
import { SetupFailure } from './setupApi';

const WAIT_STEP_MS = 250;
const WAIT_TRIES = 80;

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Services of the latest render: a pairing reopens the store and restarts the sync engine. */
export type Latest = MutableRefObject<Services>;

/**
 * Pulls until the users created on the server are in the local store, so the sign-in screen (never
 * the account creation one) follows. Without a `wanted` user, a successful cycle is enough.
 */
export async function pullUsers(latest: Latest, wanted?: string): Promise<UserRecord[]> {
  for (let i = 0; i < WAIT_TRIES; i++) {
    const { store, paired, syncNow } = latest.current;
    if (store && paired) {
      await syncNow();
      const now = latest.current;
      const users = now.store ? await listUsers(now.store) : [];
      const done = wanted
        ? users.some((u) => u.id === wanted)
        : users.length > 0 || (now.sync.lastSyncAt !== undefined && !now.sync.error);
      if (done) return users;
    }
    await sleep(WAIT_STEP_MS);
  }
  throw new SetupFailure('unreachable');
}

/** Waits for the register key: the trial history holds signed day closures. */
async function signerReady(latest: Latest): Promise<void> {
  for (let i = 0; i < WAIT_TRIES && latest.current.signerState === 'loading'; i++) {
    await sleep(WAIT_STEP_MS);
  }
}

/**
 * Loads the trial dataset as Réglages does, then writes the wizard's store name and address again
 * (the dataset has its own). `loaded` is false when the dataset did not load entirely. `accounts`
 * are the trial accounts, with their public PINs, that are now in the store.
 */
export async function loadTrial(
  latest: Latest,
  manager: UserRecord,
  kind: NonNullable<AutoSetupResult['trialKind']>,
  input: Pick<AutoSetupRequest, 'storeName' | 'addressLines'>,
  onProgress: (done: number, total: number) => void,
): Promise<{ loaded: boolean; accounts: PilotDataset['users'] }> {
  await signerReady(latest);
  const { store, kiloFor, now, setClockOverride, tillLocked } = latest.current;
  const kilo = kiloFor({ id: manager.id, name: manager.name, role: 'manager' });
  if (!kilo || !store) throw new SetupFailure('fault');
  let loaded = false;
  let users: PilotDataset['users'] = [];
  if (!tillLocked) {
    try {
      const dataset = await loadTrialFixture(kind);
      users = dataset.users;
      await loadPilotDataset(kilo, dataset, {
        now: now(),
        store,
        setClock: setClockOverride,
        onProgress: (p) => onProgress(p.done, p.total),
      });
      loaded = true;
    } catch {
      loaded = false;
    } finally {
      // The real clock comes back whatever happened.
      setClockOverride(null);
    }
  }
  await writeStoreIdentity(kilo, input);
  void latest.current.syncNow();
  return { loaded, accounts: await trialAccounts(store, users, manager, loaded) };
}

/**
 * A fixture user named like the wizard's manager is that account, with its own PIN: left out. After
 * a load cut short, only the accounts that were created are listed.
 */
async function trialAccounts(
  store: Parameters<typeof listUsers>[0],
  users: PilotDataset['users'],
  manager: UserRecord,
  loaded: boolean,
): Promise<PilotDataset['users']> {
  const key = (name: string) => name.trim().toLowerCase();
  const others = users.filter((u) => key(u.name) !== key(manager.name));
  if (loaded) return others;
  const created = new Set((await listUsers(store)).map((u) => key(u.name)));
  return others.filter((u) => created.has(key(u.name)));
}

export async function writeStoreIdentity(
  kilo: Kilo,
  input: Pick<AutoSetupRequest, 'storeName' | 'addressLines'>,
): Promise<void> {
  await kilo.setSetting(STORE_SETTING_KEYS.name, input.storeName);
  await kilo.setSetting(STORE_SETTING_KEYS.address, input.addressLines.join('\n'));
}
