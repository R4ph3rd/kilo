import type { UserRole } from '@kilo/core';

export type Action =
  | 'receive'
  | 'sell'
  | 'refund'
  | 'drawer'
  | 'price.validate'
  | 'label.print'
  | 'day.close'
  | 'period.close'
  | 'register.export'
  | 'chain.audit'
  | 'product.photo'
  | 'settings';

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Action[]>> = {
  manager: [
    'receive',
    'sell',
    'refund',
    'drawer',
    'price.validate',
    'label.print',
    'day.close',
    'period.close',
    'register.export',
    'chain.audit',
    'product.photo',
    'settings',
  ],
  cashier: ['sell', 'refund', 'drawer', 'label.print'],
  receiver: ['receive', 'label.print', 'product.photo'],
};

/**
 * Action required to write a setting key. Every key needs `settings` (manager) today; a key
 * that a lower role may write gets its own action here and in `ROLE_PERMISSIONS`.
 */
/** Keys writable with an action other than `settings` (none yet). */
const SETTING_ACTIONS: Readonly<Record<string, Action>> = {};

export function settingAction(key: string): Action {
  return SETTING_ACTIONS[key] ?? 'settings';
}

export function can(role: UserRole, action: Action): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}
