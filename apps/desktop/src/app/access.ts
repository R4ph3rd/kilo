import type { User, UserRole } from '@kilo/core';
import { can, type Action } from '@kilo/db';
import type { Route } from './router';

/** The action a role needs to open each section. */
const SECTION_ACTION: Record<Route, Action> = {
  sale: 'sell',
  orders: 'sell',
  returns: 'refund',
  closing: 'day.close',
  reception: 'receive',
  stock: 'receive',
  prices: 'price.validate',
  labels: 'label.print',
  register: 'register.export',
  compliance: 'chain.audit',
  management: 'settings',
  settings: 'settings',
};

/** Sections a `mobile` device (paired with a mobile setup code) may open: scanning received orders. */
export const MOBILE_ROUTES: readonly Route[] = ['reception'];

/**
 * Server device ids of mobile devices start with `mobile-` (K-PLT-094); the pairing response does
 * not carry the role, so the id is the marker.
 */
export const MOBILE_DEVICE_PREFIX = 'mobile-';

export function isMobileDeviceId(deviceId: string | null | undefined): boolean {
  return typeof deviceId === 'string' && deviceId.startsWith(MOBILE_DEVICE_PREFIX);
}

/** Mobile device: `role === 'mobile'`; the id prefix only covers identities stored before roles. */
export function isMobileIdentity(
  identity: { deviceId: string; role?: string } | null | undefined,
): boolean {
  if (!identity) return false;
  return identity.role !== undefined
    ? identity.role === 'mobile'
    : isMobileDeviceId(identity.deviceId);
}

/** User of a mobile device: no PIN, the device token is the credential. */
export function mobileUser(deviceId: string): User {
  return { id: deviceId, name: 'Mobile', role: 'receiver' };
}

/** `mobile`: the device is a mobile-role device, whatever the signed-in user. */
export function canOpen(role: UserRole, route: Route, mobile = false): boolean {
  if (mobile && !MOBILE_ROUTES.includes(route)) return false;
  return can(role, SECTION_ACTION[route]);
}

/** First section a role may open, used after sign-in when the current one is forbidden. */
export function homeRoute(role: UserRole, routes: readonly Route[], mobile = false): Route {
  return routes.find((r) => canOpen(role, r, mobile)) ?? 'sale';
}
