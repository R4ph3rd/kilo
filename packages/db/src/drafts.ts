import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { newId, type TicketDraft } from '@kilo/core';

/** A held ticket. Drafts are not business writes: they live outside the event log. */
export interface HeldDraft {
  id: string;
  /** UTC ISO 8601. */
  heldAt: string;
  draft: TicketDraft;
}

/**
 * The ticket being built at the register (working state, not a business event). It is saved
 * as it changes so that a crash or reload cannot lose it silently: the next start records it
 * as `sale.abandoned` (see `recoverOpenTicket`).
 */
export interface OpenTicket {
  /** Ticket id, also the idempotency key of the recovery event. */
  id: string;
  /** UTC ISO 8601, first save of this ticket. */
  openedAt: string;
  draft: TicketDraft;
}

export interface DraftStore {
  /**
   * Saves the open ticket (deep copy). The id is `draft.id` when set, otherwise a new one;
   * `openedAt` is kept across saves of the same id.
   */
  saveOpen(draft: TicketDraft): Promise<OpenTicket>;
  /** The persisted open ticket, or null. */
  loadOpen(): Promise<OpenTicket | null>;
  /** Empties the slot: call on complete, abandon and hold. */
  clearOpen(): Promise<void>;
  /** Keeps the draft (a deep copy) and returns the held entry. */
  hold(draft: TicketDraft): Promise<HeldDraft>;
  /** Held drafts, oldest first. */
  list(): Promise<HeldDraft[]>;
  /** Returns the draft and removes it from the list; null when unknown. */
  resume(id: string): Promise<TicketDraft | null>;
}

export interface DraftStoreOptions {
  now?: () => string;
  newId?: () => string;
}

function openEntry(draft: TicketDraft, prev: OpenTicket | null, o: DraftStoreOptions): OpenTicket {
  const id = draft.id ?? prev?.id ?? (o.newId ?? newId)();
  const openedAt =
    prev && prev.id === id ? prev.openedAt : (o.now ?? (() => new Date().toISOString()))();
  return { id, openedAt, draft: structuredClone({ ...draft, id }) };
}

function entry(draft: TicketDraft, o: DraftStoreOptions): HeldDraft {
  const id = (o.newId ?? newId)();
  return {
    id,
    heldAt: (o.now ?? (() => new Date().toISOString()))(),
    draft: structuredClone({ ...draft, id }),
  };
}

const byAge = (a: HeldDraft, b: HeldDraft) =>
  a.heldAt < b.heldAt ? -1 : a.heldAt > b.heldAt ? 1 : a.id < b.id ? -1 : 1;

export class MemoryDraftStore implements DraftStore {
  private readonly items = new Map<string, HeldDraft>();
  private open: OpenTicket | null = null;
  constructor(private readonly options: DraftStoreOptions = {}) {}

  async saveOpen(draft: TicketDraft): Promise<OpenTicket> {
    this.open = openEntry(draft, this.open, this.options);
    return structuredClone(this.open);
  }
  async loadOpen(): Promise<OpenTicket | null> {
    return this.open ? structuredClone(this.open) : null;
  }
  async clearOpen(): Promise<void> {
    this.open = null;
  }

  async hold(draft: TicketDraft): Promise<HeldDraft> {
    const e = entry(draft, this.options);
    this.items.set(e.id, e);
    this.open = null; // a held ticket is no longer the open one
    return structuredClone(e);
  }
  async list(): Promise<HeldDraft[]> {
    return structuredClone([...this.items.values()].sort(byAge));
  }
  async resume(id: string): Promise<TicketDraft | null> {
    const e = this.items.get(id);
    if (!e) return null;
    this.items.delete(id);
    return structuredClone(e.draft);
  }
}

interface DraftDbSchema extends DBSchema {
  drafts: { key: string; value: HeldDraft };
  current: { key: string; value: OpenTicket };
}

export function openDraftDb(name = 'kilo-drafts'): Promise<IDBPDatabase<DraftDbSchema>> {
  return openDB<DraftDbSchema>(name, 2, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('drafts'))
        db.createObjectStore('drafts', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('current')) db.createObjectStore('current');
    },
  });
}

const OPEN_KEY = 'open';

/** Survives a restart. A separate database from the event log. */
export class IndexedDbDraftStore implements DraftStore {
  constructor(
    private readonly db: IDBPDatabase<DraftDbSchema>,
    private readonly options: DraftStoreOptions = {},
  ) {}

  async saveOpen(draft: TicketDraft): Promise<OpenTicket> {
    const tx = this.db.transaction('current', 'readwrite');
    const e = openEntry(draft, (await tx.store.get(OPEN_KEY)) ?? null, this.options);
    await tx.store.put(e, OPEN_KEY);
    await tx.done;
    return e;
  }
  async loadOpen(): Promise<OpenTicket | null> {
    return (await this.db.get('current', OPEN_KEY)) ?? null;
  }
  async clearOpen(): Promise<void> {
    await this.db.delete('current', OPEN_KEY);
  }

  async hold(draft: TicketDraft): Promise<HeldDraft> {
    const e = entry(draft, this.options);
    const tx = this.db.transaction(['drafts', 'current'], 'readwrite');
    await tx.objectStore('drafts').put(e);
    await tx.objectStore('current').delete(OPEN_KEY);
    await tx.done;
    return e;
  }
  async list(): Promise<HeldDraft[]> {
    return (await this.db.getAll('drafts')).sort(byAge);
  }
  async resume(id: string): Promise<TicketDraft | null> {
    const tx = this.db.transaction('drafts', 'readwrite');
    const e = await tx.store.get(id);
    if (e) await tx.store.delete(id);
    await tx.done;
    return e ? e.draft : null;
  }
}
