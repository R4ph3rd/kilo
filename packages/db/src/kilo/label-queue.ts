// Print queue rules shared by the commands and the queries (module 3, "Printing").
//
// Model: `label.queued` creates a job. A job is never edited. Its effective price snapshot is the
// latest `label.bound` binding when there is one, else the snapshot named in the job. Status is
// derived, so replaying the same events in any order gives the same queue:
//   printed: at least one `label.printed` record exists;
//   blocked: the effective snapshot is not a validated snapshot ("prix à valider");
//   ready:   otherwise.
// A price validation command appends, in the same call as `price.validated`, one `label.bound` per
// job to bind and one `label.queued` for the shelf label to redo (see `labelDraftsForPrice`).
import {
  buildRepackLabel,
  buildShelfLabel,
  buildWeighedLabel,
  decodeWeighedLayout,
  DEFAULT_TEMPLATES,
  POS_WEIGHED_LAYOUT_KEY,
  type EventDraft,
  type Id,
  type LabelDocument,
  type LabelKind,
  type LabelTemplateConfig,
  type PrintJob,
} from '@kilo/core';
import type { KiloState } from './state.js';

/** Snapshot id of a job queued while the product had no validated price. */
export const NO_SNAPSHOT = 'pending';

export type LabelJobStatus = 'blocked' | 'ready' | 'printed';

export const PENDING_PRICE_REASON = 'prix à valider';

export function jobKind(job: PrintJob): LabelKind {
  return job.kind ?? 'shelf';
}

/** Snapshot the job prints with: the latest binding, else the one it was queued with. */
export function effectiveSnapshotId(s: KiloState, job: PrintJob): Id {
  return s.labelBindings.get(job.id)?.snapshotId ?? job.priceSnapshotId;
}

export function jobStatus(s: KiloState, job: PrintJob): LabelJobStatus {
  if ((s.printRecords.get(job.id)?.length ?? 0) > 0) return 'printed';
  return s.snapshots.has(effectiveSnapshotId(s, job)) ? 'ready' : 'blocked';
}

/** Active template of a kind: the latest saved one, else the shipped default. */
export function activeTemplate(s: KiloState, kind: LabelKind): LabelTemplateConfig {
  return s.labelTemplates.get(kind)?.template ?? DEFAULT_TEMPLATES[kind];
}

/** Jobs in the order they were queued (event time, then event id). */
export function orderedJobs(s: KiloState): PrintJob[] {
  return [...s.printJobs.values()].sort((a, b) => {
    const x = s.printJobAt.get(a.id);
    const y = s.printJobAt.get(b.id);
    if (x && y && x.at !== y.at) return x.at < y.at ? -1 : 1;
    if (x && y && x.eventId !== y.eventId) return x.eventId < y.eventId ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Drafts to append next to a `price.validated` of `productId`:
 * - every unprinted job of the product that is blocked gets bound to the new snapshot;
 * - every unprinted shelf job of the product is rebound to it too (an old shelf price is never
 *   worth printing; weighed and repack jobs keep the price they were weighed with);
 * - when no unprinted shelf job is left for the product, one shelf label is queued to redo;
 * - every printed weighed or repack label of the product that is not sold yet (its lot still has
 *   stock, and no sale line carries its EAN) gets a new reprint job at the new price, unless one
 *   is already waiting (it is bound to the new snapshot instead).
 * Printed jobs and their records are never touched (invariant 3): a reprint is a new job.
 */
export function labelDraftsForPrice(
  s: KiloState,
  productId: Id,
  snapshotId: Id,
  actor: string,
  makeId: () => Id,
): EventDraft[] {
  const drafts: EventDraft[] = [];
  let shelfPending = false;
  const jobs = orderedJobs(s).filter((j) => j.productId === productId);
  const replaced = new Set<Id>();
  const waitingReprint = new Map<Id, PrintJob>();
  for (const j of jobs) {
    if (!j.reprintOf) continue;
    if (jobStatus(s, j) === 'printed') replaced.add(j.reprintOf);
    else waitingReprint.set(j.reprintOf, j);
  }
  for (const job of jobs) {
    const status = jobStatus(s, job);
    if (status === 'printed') {
      const kind = jobKind(job);
      if (kind === 'shelf' || replaced.has(job.id)) continue;
      const first = (s.printRecords.get(job.id) ?? []).find((r) => !r.reprint);
      if (!first || first.snapshotId === snapshotId) continue;
      const ean = first.document?.ean13;
      if (ean && s.soldEans.has(ean)) continue;
      if (!job.lotId || (s.stockByLot.get(job.lotId) ?? 0) <= 0) continue;
      // A reprint already waiting is rebound by the unprinted-job branch below.
      if (waitingReprint.has(job.id)) continue;
      drafts.push({
        type: 'label.queued',
        actor,
        payload: {
          job: {
            id: makeId(),
            templateId: job.templateId,
            productId,
            priceSnapshotId: snapshotId,
            lotId: job.lotId,
            status: 'queued',
            kind,
            copies: job.copies ?? 1,
            ...(job.netGrams !== undefined ? { netGrams: job.netGrams } : {}),
            ...(job.ingredients !== undefined ? { ingredients: job.ingredients } : {}),
            reprintOf: job.id,
          },
        },
      });
      continue;
    }
    if (job.reprintOf) {
      if (effectiveSnapshotId(s, job) !== snapshotId)
        drafts.push({ type: 'label.bound', actor, payload: { jobId: job.id, snapshotId } });
      continue;
    }
    const shelf = jobKind(job) === 'shelf';
    if (shelf) shelfPending = true;
    if ((status === 'blocked' || shelf) && effectiveSnapshotId(s, job) !== snapshotId)
      drafts.push({ type: 'label.bound', actor, payload: { jobId: job.id, snapshotId } });
  }
  if (!shelfPending)
    drafts.push({
      type: 'label.queued',
      actor,
      payload: {
        job: {
          id: makeId(),
          templateId: DEFAULT_TEMPLATES.shelf.id,
          productId,
          priceSnapshotId: snapshotId,
          lotId: null,
          status: 'queued',
          kind: 'shelf',
          copies: 1,
        },
      },
    });
  return drafts;
}

/**
 * Draft of the shelf label queued by a bin refill: one per product and lot, none when an unprinted
 * shelf job of the same product and lot already exists. Blocked ("prix à valider") when the
 * product has no validated price yet.
 */
export function labelDraftForRefill(
  s: KiloState,
  productId: Id,
  lotId: Id,
  actor: string,
  makeId: () => Id,
): EventDraft | null {
  for (const job of s.printJobs.values())
    if (
      job.productId === productId &&
      job.lotId === lotId &&
      jobKind(job) === 'shelf' &&
      jobStatus(s, job) !== 'printed'
    )
      return null;
  return {
    type: 'label.queued',
    actor,
    payload: {
      job: {
        id: makeId(),
        templateId: DEFAULT_TEMPLATES.shelf.id,
        productId,
        priceSnapshotId: s.latestSnapshotByProduct.get(productId) ?? NO_SNAPSHOT,
        lotId,
        status: 'queued',
        kind: 'shelf',
        copies: 1,
      },
    },
  };
}

/** Bin code shown as QR on the shelf label of a product: the bin that holds the product. */
function binCodeFor(s: KiloState, productId: Id, lotId: Id | null): string | null {
  let first: string | null = null;
  for (const c of s.containers.values()) {
    // A bin holds the product it is assigned to, else the product of the lot it is filled with.
    const held =
      c.container.productId ?? (c.currentLotId ? s.lots.get(c.currentLotId)?.productId : null);
    if (held !== productId) continue;
    if (lotId && c.currentLotId === lotId) return c.container.qrCode;
    first ??= c.container.qrCode;
  }
  return first;
}

export function productHasBin(s: KiloState, productId: Id): boolean {
  return binCodeFor(s, productId, null) !== null;
}

export type BuildJobResult =
  { ok: true; document: LabelDocument } | { ok: false; error: string; message: string };

/** Builds the label of a job from the given snapshot (never from the current price). */
export function buildJobDocument(s: KiloState, job: PrintJob, snapshotId: Id): BuildJobResult {
  const snapshot = s.snapshots.get(snapshotId);
  const product = s.products.get(job.productId);
  if (!snapshot) return { ok: false, error: 'no_snapshot', message: 'prix à valider' };
  if (!product)
    return { ok: false, error: 'product_not_found', message: `product ${job.productId}` };
  const lot = job.lotId ? (s.lots.get(job.lotId) ?? null) : null;
  if (job.lotId && !lot) return { ok: false, error: 'lot_not_found', message: `lot ${job.lotId}` };
  const kind = jobKind(job);
  const r =
    kind === 'shelf'
      ? buildShelfLabel({
          snapshot,
          product,
          lot,
          binCode: binCodeFor(s, product.id, job.lotId),
        })
      : lot === null
        ? null
        : kind === 'weighed'
          ? buildWeighedLabel({
              snapshot,
              product,
              lot,
              netGrams: job.netGrams ?? 0,
              layout: weighedLayout(s),
            })
          : buildRepackLabel({
              snapshot,
              product,
              lot,
              netGrams: job.netGrams ?? 0,
              ingredients: job.ingredients ?? '',
            });
  if (r === null) return { ok: false, error: 'missing_lot', message: 'a lot is required' };
  return r.ok ? { ok: true, document: r.value } : { ok: false, error: r.error, message: r.error };
}

export function weighedLayout(s: KiloState): { pattern: string } | undefined {
  const pattern = decodeWeighedLayout(s.settings.get(POS_WEIGHED_LAYOUT_KEY));
  return pattern ? { pattern } : undefined;
}
