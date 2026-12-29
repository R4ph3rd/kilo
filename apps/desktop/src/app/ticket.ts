/**
 * « A ticket is in progress » as known by the sale screen, so that nothing (an update, its
 * banner) ever interrupts a sale. Counted holds like `app/busy`. The open ticket persisted in
 * the draft store is the second source: it survives leaving the sale screen.
 */
import type { DraftStore } from '@kilo/db';
import { isAppBusy } from './busy';

let holders = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Marks a ticket (or a line) as in progress. Returns the release function (idempotent). */
export function holdTicket(): () => void {
  holders += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
    emit();
  };
}

export const isTicketHeld = (): boolean => holders > 0;

export function subscribeTicket(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * True while a sale, a line entry or a blocking operation is under way. An unreadable draft
 * store counts as in progress: better to wait than to cut a ticket.
 */
export async function ticketInProgress(drafts: DraftStore): Promise<boolean> {
  if (isTicketHeld() || isAppBusy()) return true;
  try {
    const open = await drafts.loadOpen();
    return isTicketHeld() || (open?.draft.lines.length ?? 0) > 0;
  } catch {
    return true;
  }
}
