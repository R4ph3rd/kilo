import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { TicketDraft } from '@kilo/core';
import { IndexedDbDraftStore, MemoryDraftStore, openDraftDb, type DraftStore } from './drafts.js';

const draft = (q: number): TicketDraft => ({
  lines: [{ kind: 'unit', productId: 'p', quantityMilli: q }],
});

function contract(name: string, make: () => Promise<DraftStore>) {
  describe(name, () => {
    it('holds, lists oldest first, resumes once and removes the draft', async () => {
      const s = await make();
      const a = await s.hold(draft(1000));
      const b = await s.hold(draft(2000));
      expect((await s.list()).map((h) => h.id)).toEqual([a.id, b.id]);
      const back = await s.resume(a.id);
      expect(back!.lines).toEqual(draft(1000).lines);
      expect(back!.id).toBe(a.id);
      expect((await s.list()).map((h) => h.id)).toEqual([b.id]);
      expect(await s.resume(a.id)).toBeNull();
    });
    it('keeps a copy: later edits of the caller object do not leak in', async () => {
      const s = await make();
      const d = draft(1000);
      const h = await s.hold(d);
      d.lines.push({ kind: 'unit', productId: 'x', quantityMilli: 1 });
      expect((await s.resume(h.id))!.lines).toHaveLength(1);
    });
  });
}

let t = 0;
const options = () => ({
  now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, t++)).toISOString(),
});
contract('MemoryDraftStore', async () => new MemoryDraftStore(options()));
let n = 0;
contract(
  'IndexedDbDraftStore',
  async () => new IndexedDbDraftStore(await openDraftDb(`drafts-${n++}`), options()),
);

describe('IndexedDbDraftStore', () => {
  it('survives a restart (reopening the database)', async () => {
    const name = `drafts-restart-${n++}`;
    const h = await new IndexedDbDraftStore(await openDraftDb(name)).hold(draft(1000));
    const again = new IndexedDbDraftStore(await openDraftDb(name));
    expect((await again.list()).map((x) => x.id)).toEqual([h.id]);
  });
  it('is separate from the event log database', async () => {
    const db = await openDraftDb(`drafts-sep-${n++}`);
    expect([...db.objectStoreNames]).toEqual(['current', 'drafts']);
  });
});
