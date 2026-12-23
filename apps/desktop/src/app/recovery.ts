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
 * The lines of the ticket just taken back. A line id is its position in the draft: lines are only
 * appended or marked cancelled, never removed or reordered. The till flags those whose pinned
 * snapshot price differs from the current one (invariant 3); lines added later, and every other
 * ticket, are never flagged.
 */
export interface RecoveredLines {
  /** `recoveredFrom` of the recovered draft: it survives hold and resume, the ticket id does not. */
  recoveredFrom: string;
  lineIds: readonly string[];
}

export interface RecoveredLinesState {
  recovered: RecoveredLines | null;
  /** Forgets the lines once that ticket is validated, cancelled or abandoned. */
  forget(recoveredFrom: string | undefined): void;
}

export const RecoveredLinesContext = createContext<RecoveredLinesState>({
  recovered: null,
  forget: () => undefined,
});

export function useRecoveredLines(): RecoveredLinesState {
  return useContext(RecoveredLinesContext);
}
