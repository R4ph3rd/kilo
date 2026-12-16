// Module 3 label commands: print queue, printing, reprint, templates, weighing at the shelf.
// Rules live in `label-queue.ts`; see it for how blocked jobs get bound to a validated price.
import {
  validateTemplate,
  type EventDraft,
  type Id,
  type LabelDocument,
  type LabelKind,
  type LabelTemplateConfig,
  type PrintJob,
  type TemplateError,
} from '@kilo/core';
import { can, type Action } from '../users/roles.js';
import { KiloError } from './errors.js';
import {
  activeTemplate,
  buildJobDocument,
  effectiveSnapshotId,
  jobKind,
  jobStatus,
  NO_SNAPSHOT,
  PENDING_PRICE_REASON,
  productHasBin,
} from './label-queue.js';
import type { PosDeps } from './pos-commands.js';
import type { KiloState } from './state.js';

/** What the label printer port receives for one job: `copies` prints of `document`. */
export interface LabelPrintBatch {
  jobId: Id;
  kind: LabelKind;
  template: LabelTemplateConfig;
  document: LabelDocument;
  copies: number;
  /** True for a reprint of an already printed job. */
  reprint: boolean;
}

export interface QueueWeighedLabelInput {
  productId: Id;
  lotId: Id;
  /** Net weight in grams exactly as read from the scale (invariant 4). */
  netGrams: number;
}

export interface QueueRepackLabelsInput {
  lotId: Id;
  /** Number of labels (copies of one job), 1 to 1000. */
  count: number;
  netGrams: number;
  ingredients: string;
}

const MAX_BATCH = 200;
const MAX_COPIES = 1000;

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}

const posInt = (v: unknown, name: string): number => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0)
    bad(`${name} must be a positive integer`);
  return v;
};

function templateProblems(errors: TemplateError[]): {
  missing: string[];
  problems: string[];
} {
  const missing = errors.flatMap((e) => (e.code === 'missing_mandatory_fields' ? e.missing : []));
  const problems = errors.map((e) =>
    e.code === 'unknown_field' ? `unknown_field:${e.field}` : e.code,
  );
  return { missing, problems };
}

function templateInvalid(errors: TemplateError[]): never {
  const data = templateProblems(errors);
  throw new KiloError(
    'template_invalid',
    `template refused: ${data.problems.join(', ')}`,
    undefined,
    data,
  );
}

export function createLabelCommands(deps: PosDeps) {
  const { command, emit, makeId, actor } = deps;

  function need(s: KiloState, action: Action): void {
    const role = deps.role(s);
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  function job(s: KiloState, id: Id): PrintJob {
    const j = s.printJobs.get(id);
    if (!j) throw new KiloError('not_found', `label job ${id}`);
    return j;
  }

  /** Document and template of a job for the given snapshot, or the error to raise. */
  function render(s: KiloState, j: PrintJob, snapshotId: Id) {
    const built = buildJobDocument(s, j, snapshotId);
    if (!built.ok)
      throw new KiloError('label_build_failed', `label ${j.id}: ${built.message}`, built.error);
    const template = activeTemplate(s, jobKind(j));
    const errors = validateTemplate(template, { hasBin: built.document.binQr !== null });
    if (errors.length > 0) templateInvalid(errors);
    return { document: built.document, template };
  }

  function queueJob(s: KiloState, j: Omit<PrintJob, 'id' | 'status' | 'priceSnapshotId'>) {
    const snapshotId = s.latestSnapshotByProduct.get(j.productId) ?? NO_SNAPSHOT;
    const full: PrintJob = { ...j, id: makeId(), priceSnapshotId: snapshotId, status: 'queued' };
    // With a price in force, check now that the label can be built (weight, expiry, item code).
    if (s.snapshots.has(snapshotId)) {
      const built = buildJobDocument(s, full, snapshotId);
      if (!built.ok) bad(`label cannot be built: ${built.error}`);
    }
    return full;
  }

  return {
    /**
     * Prints jobs: refuses blocked ones (`label_blocked`, `data.jobIds`) and already printed ones,
     * builds each document from the job's bound snapshot, appends `label.printed` with the snapshot
     * id, the template and the rendered document, and returns what to send to the label printer.
     * All or nothing: one refused job writes nothing.
     */
    printLabels(jobIds: Id[]): Promise<LabelPrintBatch[]> {
      return command(async (s) => {
        need(s, 'label.print');
        if (!Array.isArray(jobIds) || jobIds.length === 0 || jobIds.length > MAX_BATCH)
          bad(`jobIds must hold 1 to ${MAX_BATCH} ids`);
        const ids = [...new Set(jobIds)];
        const jobs = ids.map((id) => {
          if (typeof id !== 'string' || id === '') bad('job id must be a non-empty string');
          return job(s, id);
        });
        // A blocked job binds to the product's validated snapshot when one exists now, even when
        // that price was validated on another device (the binding event is written with the print).
        const bindings = new Map<Id, Id>();
        for (const j of jobs) {
          if (jobStatus(s, j) !== 'blocked') continue;
          const latest = s.latestSnapshotByProduct.get(j.productId);
          if (latest && s.snapshots.has(latest)) bindings.set(j.id, latest);
        }
        const blocked = jobs.filter((j) => jobStatus(s, j) === 'blocked' && !bindings.has(j.id));
        if (blocked.length > 0)
          throw new KiloError(
            'label_blocked',
            `${PENDING_PRICE_REASON}: ${blocked.length} label(s) wait for a validated price`,
            undefined,
            { jobIds: blocked.map((j) => j.id) },
          );
        const printed = jobs.find((j) => jobStatus(s, j) === 'printed');
        if (printed) bad(`label ${printed.id} is already printed, use reprint`);
        const batches: LabelPrintBatch[] = [];
        const drafts: EventDraft[] = [];
        for (const [jobId, snapshotId] of bindings)
          drafts.push({ type: 'label.bound', actor, payload: { jobId, snapshotId } });
        for (const j of jobs) {
          const snapshotId = bindings.get(j.id) ?? effectiveSnapshotId(s, j);
          const { document, template } = render(s, j, snapshotId);
          const copies = j.copies ?? 1;
          batches.push({
            jobId: j.id,
            kind: jobKind(j),
            template,
            document,
            copies,
            reprint: false,
          });
          drafts.push({
            type: 'label.printed',
            actor,
            payload: {
              jobId: j.id,
              snapshotId,
              templateId: template.id,
              template,
              document,
              copies,
            },
          });
        }
        await emit(drafts);
        return batches;
      });
    },

    /**
     * Prints a printed job again with the same snapshot, template and values as the first print,
     * whatever the price is now. Appends `label.printed` with `reprint: true`.
     */
    reprint(jobId: Id): Promise<LabelPrintBatch> {
      return command(async (s) => {
        need(s, 'label.print');
        const j = job(s, jobId);
        const original = (s.printRecords.get(jobId) ?? []).find((r) => !r.reprint);
        if (!original) throw new KiloError('label_not_printed', `label ${jobId} was never printed`);
        const snapshotId = original.snapshotId ?? effectiveSnapshotId(s, j);
        // Events older than M3 kept no document: rebuild from the same snapshot.
        const frozen =
          original.document && original.template
            ? { document: original.document, template: original.template }
            : render(s, j, snapshotId);
        await emit([
          {
            type: 'label.printed',
            actor,
            payload: {
              jobId,
              snapshotId,
              templateId: frozen.template.id,
              template: frozen.template,
              document: frozen.document,
              copies: original.copies,
              reprint: true,
            },
          },
        ]);
        return {
          jobId,
          kind: jobKind(j),
          template: frozen.template,
          document: frozen.document,
          copies: original.copies,
          reprint: true,
        };
      });
    },

    /**
     * Manager only. Saves a template (`label_template.saved`); it becomes the active one of its
     * kind. A template without the mandatory fields is refused with `template_invalid`
     * (`data.missing`). For shelf templates the bin QR is mandatory when a bin exists.
     */
    saveLabelTemplate(template: LabelTemplateConfig): Promise<LabelTemplateConfig> {
      return command(async (s) => {
        need(s, 'settings');
        if (typeof template !== 'object' || template === null) bad('template must be an object');
        if (typeof template.id !== 'string' || template.id.trim() === '')
          bad('template id is required');
        if (!['shelf', 'weighed', 'repack'].includes(template.kind)) bad('unknown template kind');
        if (!Array.isArray(template.fields)) bad('fields must be an array');
        const clean: LabelTemplateConfig = {
          id: template.id.trim(),
          kind: template.kind,
          paper: { widthMm: template.paper?.widthMm, heightMm: template.paper?.heightMm },
          fontScalePermille: template.fontScalePermille,
          ...(typeof template.logo === 'string' && template.logo !== ''
            ? { logo: template.logo }
            : {}),
          fields: [...new Set(template.fields)],
        };
        const hasBin =
          clean.kind === 'shelf' && [...s.products.keys()].some((id) => productHasBin(s, id));
        const errors = validateTemplate(clean, { hasBin });
        if (errors.length > 0) templateInvalid(errors);
        if (JSON.stringify(activeTemplate(s, clean.kind)) !== JSON.stringify(clean))
          await emit([{ type: 'label_template.saved', actor, payload: { template: clean } }]);
        return clean;
      });
    },

    /**
     * Weighing at the shelf: queues a weighed label job that carries the grams as read from the
     * scale. It uses the price in force now, or waits (blocked) when none is validated.
     */
    queueWeighedLabel(input: QueueWeighedLabelInput): Promise<PrintJob> {
      return command(async (s) => {
        need(s, 'label.print');
        const product = s.products.get(input.productId);
        if (!product) throw new KiloError('not_found', `product ${input.productId}`);
        if (product.saleUnit !== 'kg') bad('only products sold by weight have a weighed label');
        const lot = s.lots.get(input.lotId);
        if (!lot) throw new KiloError('not_found', `lot ${input.lotId}`);
        if (lot.productId !== product.id) bad('lot does not belong to the product');
        const netGrams = posInt(input.netGrams, 'netGrams');
        const j = queueJob(s, {
          templateId: activeTemplate(s, 'weighed').id,
          productId: product.id,
          lotId: lot.id,
          kind: 'weighed',
          copies: 1,
          netGrams,
        });
        await emit([{ type: 'label.queued', actor, payload: { job: j } }]);
        return j;
      });
    },

    /**
     * "Reconditionner" a lot: queues `count` repack labels of the same net weight and ingredients
     * (one job with `copies = count`).
     */
    queueRepackLabels(input: QueueRepackLabelsInput): Promise<PrintJob> {
      return command(async (s) => {
        need(s, 'label.print');
        const lot = s.lots.get(input.lotId);
        if (!lot) throw new KiloError('not_found', `lot ${input.lotId}`);
        const product = s.products.get(lot.productId);
        if (!product) throw new KiloError('not_found', `product ${lot.productId}`);
        if (product.saleUnit !== 'kg') bad('only products sold by weight can be repacked');
        const count = posInt(input.count, 'count');
        if (count > MAX_COPIES) bad(`count must be at most ${MAX_COPIES}`);
        const netGrams = posInt(input.netGrams, 'netGrams');
        const ingredients = typeof input.ingredients === 'string' ? input.ingredients.trim() : '';
        if (ingredients === '' || ingredients.length > 2000)
          bad('ingredients must hold 1 to 2000 characters');
        const j = queueJob(s, {
          templateId: activeTemplate(s, 'repack').id,
          productId: product.id,
          lotId: lot.id,
          kind: 'repack',
          copies: count,
          netGrams,
          ingredients,
        });
        await emit([{ type: 'label.queued', actor, payload: { job: j } }]);
        return j;
      });
    },
  };
}
