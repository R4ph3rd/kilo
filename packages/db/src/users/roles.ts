import type { UserRole } from '@kilo/core';

export type Action =
  | 'receive'
  | 'sell'
  | 'refund'
  | 'drawer'
  | 'price.validate'
  | 'day.close'
  | 'register.export'
  | 'settings';

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Action[]>> = {
  manager: [
    'receive',
    'sell',
    'refund',
    'drawer',
    'price.validate',
    'day.close',
    'register.export',
    'settings',
  ],
  cashier: ['sell', 'refund', 'drawer'],
  receiver: ['receive'],
};

export function can(role: UserRole, action: Action): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}
