import { createContext, useContext } from 'react';

/**
 * True once the open ticket left by a previous run was recorded (or none was left). The sale
 * screen persists its own open ticket only after this, so recovery can never meet a new ticket.
 */
export const RecoveryContext = createContext(true);

export function useRecovered(): boolean {
  return useContext(RecoveryContext);
}
