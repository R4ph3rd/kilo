import type { UserRole } from '@kilo/core';

export type Action = 'receive' | 'sell' | 'price.validate' | 'register.export' | 'settings';

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Action[]>> = {
  manager: ['receive', 'sell', 'price.validate', 'register.export', 'settings'],
  cashier: ['sell'],
  receiver: ['receive'],
};

export function can(role: UserRole, action: Action): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}
