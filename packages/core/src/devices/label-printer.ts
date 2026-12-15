import type { LabelDocument } from '../labels/document.js';
import { validateTemplate, type LabelTemplateConfig } from '../labels/template.js';

export type LabelPrintStatus = 'printed' | 'unavailable' | 'invalid';

export interface LabelPrintResult {
  /** Index in the submitted list. */
  index: number;
  status: LabelPrintStatus;
}

/** Port: print label documents with a template. One result per document, in order. */
export interface LabelPrinter {
  print(template: LabelTemplateConfig, documents: LabelDocument[]): Promise<LabelPrintResult[]>;
}

export interface PrintedLabel {
  template: LabelTemplateConfig;
  document: LabelDocument;
}

/** Simulator: records what was printed. Refuses invalid templates and mismatched kinds. */
export class SimulatedLabelPrinter implements LabelPrinter {
  readonly printed: PrintedLabel[] = [];
  available = true;

  async print(
    template: LabelTemplateConfig,
    documents: LabelDocument[],
  ): Promise<LabelPrintResult[]> {
    const templateOk =
      validateTemplate(template, { hasBin: documents.some((d) => d.binQr) }).length === 0;
    return documents.map((document, index) => {
      if (!templateOk || document.kind !== template.kind) return { index, status: 'invalid' };
      if (!this.available) return { index, status: 'unavailable' };
      this.printed.push({ template, document });
      return { index, status: 'printed' };
    });
  }
}
