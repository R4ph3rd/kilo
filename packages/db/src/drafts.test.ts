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

    it('gives an id-less draft a fresh id, never the slot ticket id', async () => {
      const s = await make();
      const a = await s.saveOpen(draft(1000));
      await s.clearOpen();
      const b = await s.saveOpen(draft(2000));
      expect(b.id).not.toBe(a.id);
      expect(b.draft.id).toBe(b.id);
      // an id-less save over an empty-lines slot ticket replaces it with a fresh id
      await s.saveOpen({ id: b.id, lines: [] });
      const c = await s.saveOpen(draft(3000));
      expect(c.id).not.toBe(b.id);
      expect((await s.loadOpen())!.id).toBe(c.id);
    });
    it('keeps openedAt across saves of the same id only', async () => {
      const s = await make();
      const a = await s.saveOpen(draft(1000));
      const a2 = await s.saveOpen({ ...draft(2000), id: a.id });
      expect(a2.id).toBe(a.id);
      expect(a2.openedAt).toBe(a.openedAt);
      await s.clearOpen();
      const b = await s.saveOpen({ ...draft(1000), id: 'other' });
      expect(b.openedAt).not.toBe(a.openedAt);
    });
    it('rejects a save that would drop another ticket with lines, then succeeds after clearOpen', async () => {
      const s = await make();
      const a = await s.saveOpen(draft(1000));
      for (const next of [draft(2000), { ...draft(2000), id: 'other' }])
        await expect(s.saveOpen(next)).rejects.toMatchObject({
          name: 'KiloError',
          code: 'open_ticket_conflict',
        });
      expect(await s.loadOpen()).toEqual(a);
      await s.clearOpen();
      const b = await s.saveOpen(draft(2000));
      expect(b.id).not.toBe(a.id);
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
