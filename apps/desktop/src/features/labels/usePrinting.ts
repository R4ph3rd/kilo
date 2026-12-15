import type { Id, LabelPrinter } from '@kilo/core';
import type { LabelPrintBatch } from '@kilo/db';
import { useCallback } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { UiError } from '../../lib/errors';
import { browserLabelPrinter } from './browserPrinter';

/** printLabels accepts at most this many jobs at once. */
const BATCH_MAX = 200;

/** Sends each batch's document to the port `copies` times. Throws when the port refuses. */
export async function sendBatches(
  printer: LabelPrinter,
  batches: LabelPrintBatch[],
): Promise<void> {
  for (const b of batches) {
    const documents = Array.from({ length: b.copies }, () => b.document);
    const results = await printer.print(b.template, documents);
    if (results.length !== documents.length || results.some((r) => r.status !== 'printed')) {
      throw new UiError(t('labels.err.printer'));
    }
  }
}

/** Print commands bound to the label printer port (the browser adapter unless one is injected). */
export function useLabelPrinting() {
  const { kilo, devices } = useServices();
  const printer = devices.labelPrinter ?? browserLabelPrinter;
  const printJobs = useCallback(
    async (jobIds: Id[]): Promise<LabelPrintBatch[]> => {
      if (!kilo) return [];
      const done: LabelPrintBatch[] = [];
      for (let i = 0; i < jobIds.length; i += BATCH_MAX) {
        // The events are written first (all or nothing), then the paper comes out.
        const batches = await kilo.printLabels(jobIds.slice(i, i + BATCH_MAX));
        done.push(...batches);
        await sendBatches(printer, batches);
      }
      return done;
    },
    [kilo, printer],
  );
  const reprint = useCallback(
    async (jobId: Id): Promise<LabelPrintBatch | null> => {
      if (!kilo) return null;
      const batch = await kilo.reprint(jobId);
      await sendBatches(printer, [batch]);
      return batch;
    },
    [kilo, printer],
  );
  return { printJobs, reprint };
}
