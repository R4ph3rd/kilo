import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { newId, type TicketDraft } from '@kilo/core';

/** A held ticket. Drafts are not business writes: they live outside the event log. */
export interface HeldDraft {
  id: string;
  /** UTC ISO 8601. */
  heldAt: string;
  draft: TicketDraft;
}

export interface DraftStore {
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
  constructor(private readonly options: DraftStoreOptions = {}) {}

  async hold(draft: TicketDraft): Promise<HeldDraft> {
    const e = entry(draft, this.options);
    this.items.set(e.id, e);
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
}

export function openDraftDb(name = 'kilo-drafts'): Promise<IDBPDatabase<DraftDbSchema>> {
  return openDB<DraftDbSchema>(name, 1, {
    upgrade(db) {
      db.createObjectStore('drafts', { keyPath: 'id' });
    },
  });
}

/** Survives a restart. A separate database from the event log. */
export class IndexedDbDraftStore implements DraftStore {
  constructor(
    private readonly db: IDBPDatabase<DraftDbSchema>,
    private readonly options: DraftStoreOptions = {},
  ) {}

  async hold(draft: TicketDraft): Promise<HeldDraft> {
    const e = entry(draft, this.options);
    await this.db.put('drafts', e);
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
