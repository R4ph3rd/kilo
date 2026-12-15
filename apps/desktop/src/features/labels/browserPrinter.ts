import {
  validateTemplate,
  type LabelDocument,
  type LabelPrinter,
  type LabelPrintResult,
  type LabelTemplateConfig,
} from '@kilo/core';
import { useSyncExternalStore } from 'react';

export interface LabelSheetJob {
  template: LabelTemplateConfig;
  documents: LabelDocument[];
}

/**
 * Label printer through the system driver: the documents are shown alone on the page (the shell
 * drops its navigation, see LabelsScreen) and the browser print dialog is requested. The pending
 * job lives here, not in a component, so it survives the shell swapping to the print view.
 */
export class BrowserLabelPrinter implements LabelPrinter {
  private job: LabelSheetJob | null = null;
  private done: (() => void) | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  /** The sheet waiting for the print dialog, or null. Stable between changes. */
  get sheet(): LabelSheetJob | null {
    return this.job;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private notify() {
    for (const l of [...this.listeners]) l();
  }

  print(template: LabelTemplateConfig, documents: LabelDocument[]): Promise<LabelPrintResult[]> {
    const run = async (): Promise<LabelPrintResult[]> => {
      const valid =
        validateTemplate(template, { hasBin: documents.some((d) => d.binQr) }).length === 0 &&
        documents.every((d) => d.kind === template.kind);
      if (!valid) return documents.map((_, index) => ({ index, status: 'invalid' as const }));
      await new Promise<void>((resolve) => {
        this.job = { template, documents };
        this.done = resolve;
        this.notify();
      });
      return documents.map((_, index) => ({ index, status: 'printed' as const }));
    };
    const next = this.chain.then(run, run);
    this.chain = next.catch(() => undefined);
    return next;
  }

  /** Called by the sheet once the print dialog was requested. */
  finish(): void {
    const done = this.done;
    this.job = null;
    this.done = null;
    this.notify();
    done?.();
  }
}

export const browserLabelPrinter = new BrowserLabelPrinter();

export function useLabelSheet(printer: BrowserLabelPrinter = browserLabelPrinter) {
  return useSyncExternalStore(printer.subscribe, () => printer.sheet);
}
