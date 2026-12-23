import { createContext, useContext } from 'react';

/**
 * True once the open ticket left by a previous run was recorded (or none was left). The sale
 * screen persists its own open ticket only after this, so recovery can never meet a new ticket.
 */
export const RecoveryContext = createContext(true);

export function useRecovered(): boolean {
  return useContext(RecoveryContext);
}

/**
 * Products of the ticket just taken back whose price changed since it was abandoned. The
 * recovered lines keep their old price snapshots (invariant 3), the till flags them.
 */
export const PriceChangedContext = createContext<readonly string[]>([]);

export function usePriceChanged(): readonly string[] {
  return useContext(PriceChangedContext);
}
