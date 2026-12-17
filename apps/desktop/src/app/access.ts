import type { UserRole } from '@kilo/core';
import { can, type Action } from '@kilo/db';
import type { Route } from './router';

/** The action a role needs to open each section. */
const SECTION_ACTION: Record<Route, Action> = {
  sale: 'sell',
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

export function canOpen(role: UserRole, route: Route): boolean {
  return can(role, SECTION_ACTION[route]);
}

/** First section a role may open, used after sign-in when the current one is forbidden. */
export function homeRoute(role: UserRole, routes: readonly Route[]): Route {
  return routes.find((r) => canOpen(role, r)) ?? 'sale';
}
