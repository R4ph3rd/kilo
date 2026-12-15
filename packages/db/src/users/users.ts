import {
  newId,
  type Id,
  type KiloEvent,
  type PinCredential,
  type User,
  type UserRole,
} from '@kilo/core';
import type { EventStore } from '../event-store.js';
import { hashPin, isValidNewPinFormat, verifyPin } from './pin.js';

const NEW_PIN_ERROR = 'PIN must be 6 to 8 digits';

export const USER_ROLES: readonly UserRole[] = ['manager', 'cashier', 'receiver'];

export interface UserRecord extends User {
  credential: PinCredential | null;
}

/** Projection of user.created and user.pin_changed. The latest change wins, whatever the arrival order. */
export function projectUsers(events: readonly KiloEvent[]): UserRecord[] {
  const users = new Map<Id, UserRecord>();
  const key = (e: KiloEvent) => `${e.at}|${e.deviceId}|${String(e.seq).padStart(12, '0')}`;
  const sorted = [...events].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  for (const e of sorted) {
    if (e.type === 'user.created') {
      const { user, credential } = e.payload;
      if (users.has(user.id)) continue;
      users.set(user.id, { ...user, credential: credential ?? null });
    } else if (e.type === 'user.pin_changed') {
      const u = users.get(e.payload.userId);
      if (u) users.set(u.id, { ...u, credential: e.payload.credential });
    }
  }
  return [...users.values()];
}

/** Reads only the user events (type index), so the cost does not grow with sales history. */
export async function listUsers(store: Pick<EventStore, 'byType'>): Promise<UserRecord[]> {
  const [created, changed] = await Promise.all([
    store.byType('user.created'),
    store.byType('user.pin_changed'),
  ]);
  return projectUsers([...created, ...changed]);
}

export interface NewUser {
  name: string;
  role: UserRole;
  pin: string;
  /** Who performs the action: a user id or 'system'. */
  actor: string;
}

export async function createUser(store: EventStore, input: NewUser): Promise<User> {
  const name = input.name.trim();
  if (name === '') throw new Error('name is required');
  if (!USER_ROLES.includes(input.role)) throw new Error('unknown role');
  if (!isValidNewPinFormat(input.pin)) throw new Error(NEW_PIN_ERROR);
  const existing = await listUsers(store);
  if (existing.some((u) => sameName(u.name, name))) throw new Error('a user with this name exists');
  const credential = await hashPin(input.pin);
  const user: User = { id: newId(), name, role: input.role };
  await store.append({
    type: 'user.created',
    actor: input.actor,
    payload: { user, credential },
  });
  return user;
}

export async function changePin(
  store: EventStore,
  userId: Id,
  newPin: string,
  actor: string,
): Promise<void> {
  if (!isValidNewPinFormat(newPin)) throw new Error(NEW_PIN_ERROR);
  const users = await listUsers(store);
  if (!users.some((u) => u.id === userId)) throw new Error('unknown user');
  const credential = await hashPin(newPin);
  await store.append({
    type: 'user.pin_changed',
    actor,
    payload: { userId, credential },
  });
}

export type SignInResult = { ok: true; user: User } | { ok: false; reason: 'invalid' };

let decoy: Promise<PinCredential> | undefined;
/** Only used to spend the same work on unknown users. Never stored. */
const DECOY_PIN = '000000';

/**
 * Sign in by user id. Same error for unknown id and wrong PIN, and the same work,
 * so neither is distinguishable.
 */
export async function signInById(
  users: readonly UserRecord[],
  userId: Id,
  pin: string,
): Promise<SignInResult> {
  const user = typeof userId === 'string' ? users.find((u) => u.id === userId) : undefined;
  const credential = user?.credential ?? (await (decoy ??= hashPin(DECOY_PIN)));
  const match = await verifyPin(pin, credential);
  if (!user || !user.credential || !match) return { ok: false, reason: 'invalid' };
  return { ok: true, user: { id: user.id, name: user.name, role: user.role } };
}

/**
 * Deprecated: sign-in by name. Kept only for compatibility. A name shared by several users
 * (possible after sync) is refused, so a PIN is never checked against the wrong credential.
 * Use signInById.
 */
export async function signInWith(
  users: readonly UserRecord[],
  name: string,
  pin: string,
): Promise<SignInResult> {
  const matches =
    typeof name === 'string' ? users.filter((u) => sameName(u.name, name.trim())) : [];
  if (matches.length !== 1) {
    await verifyPin(pin, await (decoy ??= hashPin(DECOY_PIN)));
    return { ok: false, reason: 'invalid' };
  }
  return signInById(users, matches[0]!.id, pin);
}

export async function signIn(
  store: Pick<EventStore, 'byType'>,
  name: string,
  pin: string,
): Promise<SignInResult> {
  return signInWith(await listUsers(store), name, pin);
}

export async function signInUserById(
  store: Pick<EventStore, 'byType'>,
  userId: Id,
  pin: string,
): Promise<SignInResult> {
  return signInById(await listUsers(store), userId, pin);
}

const bootstrapping = new WeakMap<object, Promise<User | undefined>>();

/** First run: create the manager when no user exists. Returns undefined if users already exist. */
export function ensureBootstrapManager(
  store: EventStore,
  input: { name: string; pin: string },
): Promise<User | undefined> {
  if (!isValidNewPinFormat(input.pin)) return Promise.reject(new Error(NEW_PIN_ERROR));
  const running = bootstrapping.get(store);
  if (running) return running;
  const task = (async () => {
    if ((await listUsers(store)).length > 0) return undefined;
    return createUser(store, { ...input, role: 'manager', actor: 'system' });
  })().finally(() => bootstrapping.delete(store));
  bootstrapping.set(store, task);
  return task;
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;
}
