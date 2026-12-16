import type { Id } from '../types/entities.js';

export type LabelKind = 'shelf' | 'weighed' | 'repack';

/**
 * Fields a template can show.
 * unitPrice: price TTC per kg or per piece (shelf). pricePerKg: price TTC per kg (weighed, repack).
 * price: price to pay (repack). priceToPay: price to pay (weighed).
 */
export type LabelField =
  | 'name'
  | 'origin'
  | 'allergens'
  | 'ingredients'
  | 'unitPrice'
  | 'pricePerKg'
  | 'price'
  | 'priceToPay'
  | 'netWeight'
  | 'expiry'
  | 'lot'
  | 'ean13'
  | 'binQr';

export const ALL_LABEL_FIELDS: readonly LabelField[] = [
  'name',
  'origin',
  'allergens',
  'ingredients',
  'unitPrice',
  'pricePerKg',
  'price',
  'priceToPay',
  'netWeight',
  'expiry',
  'lot',
  'ean13',
  'binQr',
];

export interface LabelTemplateConfig {
  id: Id;
  kind: LabelKind;
  /** Paper size in millimetres. */
  paper: { widthMm: number; heightMm: number };
  /** Font scale in per-mille (1000 = 100 percent). Integer, no floats. */
  fontScalePermille: number;
  /** Optional logo: data URL or design-system asset id. */
  logo?: string;
  fields: LabelField[];
}

/** Mandatory fields per kind (price per kg or unit is covered by unitPrice / pricePerKg). */
export const MANDATORY_FIELDS: Record<LabelKind, readonly LabelField[]> = {
  shelf: ['name', 'origin', 'allergens', 'unitPrice'],
  weighed: ['name', 'netWeight', 'pricePerKg', 'priceToPay', 'expiry', 'lot', 'ean13'],
  repack: ['name', 'netWeight', 'price', 'pricePerKg', 'expiry', 'lot', 'ingredients', 'allergens'],
};

export const DEFAULT_TEMPLATES: Record<LabelKind, LabelTemplateConfig> = {
  shelf: {
    id: 'default-shelf',
    kind: 'shelf',
    paper: { widthMm: 60, heightMm: 40 },
    fontScalePermille: 1000,
    fields: ['name', 'origin', 'allergens', 'unitPrice', 'binQr'],
  },
  weighed: {
    id: 'default-weighed',
    kind: 'weighed',
    paper: { widthMm: 58, heightMm: 40 },
    fontScalePermille: 1000,
    fields: ['name', 'netWeight', 'pricePerKg', 'priceToPay', 'expiry', 'lot', 'ean13'],
  },
  repack: {
    id: 'default-repack',
    kind: 'repack',
    paper: { widthMm: 58, heightMm: 60 },
    fontScalePermille: 1000,
    fields: [
      'name',
      'netWeight',
      'price',
      'pricePerKg',
      'expiry',
      'lot',
      'ingredients',
      'allergens',
    ],
  },
};

export type TemplateError =
  | { code: 'missing_mandatory_fields'; missing: LabelField[] }
  | { code: 'invalid_paper' }
  | { code: 'invalid_font_scale' }
  | { code: 'logo_too_large' }
  | { code: 'unknown_field'; field: string };

/** Largest accepted logo (data URL or asset id), in bytes. */
export const MAX_LOGO_BYTES = 64 * 1024;

export interface ValidateTemplateOptions {
  /** Shelf labels: when a bin is given, the bin QR becomes mandatory. */
  hasBin?: boolean;
}

/** Returns the list of problems; empty means the template is accepted. */
export function validateTemplate(
  t: LabelTemplateConfig,
  options: ValidateTemplateOptions = {},
): TemplateError[] {
  const errors: TemplateError[] = [];
  const isPos = (n: unknown): boolean =>
    typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1000;
  if (!isPos(t.paper?.widthMm) || !isPos(t.paper?.heightMm)) errors.push({ code: 'invalid_paper' });
  if (
    !Number.isSafeInteger(t.fontScalePermille) ||
    t.fontScalePermille < 500 ||
    t.fontScalePermille > 3000
  )
    errors.push({ code: 'invalid_font_scale' });
  if (typeof t.logo === 'string' && new TextEncoder().encode(t.logo).length > MAX_LOGO_BYTES)
    errors.push({ code: 'logo_too_large' });
  for (const f of t.fields) {
    if (!ALL_LABEL_FIELDS.includes(f)) errors.push({ code: 'unknown_field', field: String(f) });
  }
  const required = [...(MANDATORY_FIELDS[t.kind] ?? [])];
  if (t.kind === 'shelf' && options.hasBin) required.push('binQr');
  const missing = required.filter((f) => !t.fields.includes(f));
  if (missing.length > 0) errors.push({ code: 'missing_mandatory_fields', missing });
  return errors;
}
