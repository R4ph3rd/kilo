import type { ProductKind } from '@kilo/core';
import type { ImportOptions } from '@kilo/db';

export interface Defaults {
  category: string;
  vatBps: number;
  /** '': no default, the type comes from the sale unit, else the line is rejected. */
  kind: ProductKind | '';
  queueLabels: boolean;
}

export const VAT_CHOICES = [550, 1000, 2000, 210];

export function planOptions(
  d: Defaults,
  resolutions: NonNullable<ImportOptions['resolutions']>,
): ImportOptions {
  return {
    resolutions,
    queueLabels: d.queueLabels,
    defaults: {
      vatBps: d.vatBps,
      ...(d.category.trim() ? { category: d.category.trim() } : {}),
      ...(d.kind ? { kind: d.kind } : {}),
    },
  };
}
