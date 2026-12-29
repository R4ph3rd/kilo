// Pure reading of an import plan for the report screen and its export.
import type { ImportInput, ImportIssue, ProductRow } from '@kilo/core';
import type { ImportItem, ImportPlan, ImportResolution } from '@kilo/db';
import { t } from '../../i18n';

export const issueText = (i: {
  code: ImportIssue['code'] | string;
  column: string | null;
}): string =>
  i.column
    ? t('import.issue.column', { column: i.column, issue: t(`import.issue.${i.code}`) })
    : t(`import.issue.${i.code}`);

export const outcomeText = (item: ImportItem): string =>
  [t(`import.reason.${item.reason}`), ...item.notes.map((n) => t(`import.reason.${n}`))].join(
    ' · ',
  );

export function reportRows(items: ImportItem[]): string[][] {
  return [
    ['line', 'file', 'entity', 'action', 'label', 'detail', 'issues'].map((k) =>
      t(`import.col.${k}`),
    ),
    ...items.map((i) => [
      i.line === null ? '' : String(i.line),
      i.file ?? '',
      t(`import.entity.${i.entity}`),
      t(`import.action.${i.action}`),
      i.label,
      outcomeText(i),
      i.issues.map(issueText).join(' · '),
    ]),
  ];
}

export interface AppliedDefaults {
  newProducts: number;
  vat: number;
  category: number;
  /** New products whose type comes from the default choice. */
  kind: number;
  /** New products whose type is deduced from the sale unit. */
  kindFromUnit: number;
  unit: number;
}

/** What the import fills in by itself on new products, counted from their rows. */
export function appliedDefaults(
  plan: ImportPlan,
  input: ImportInput,
  hasDefaultKind: boolean,
): AppliedDefaults {
  const rows = new Map<string, ProductRow>(
    (input.products ?? []).map((r) => [`${r.file}:${r.line}`, r]),
  );
  const out = { newProducts: 0, vat: 0, category: 0, kind: 0, kindFromUnit: 0, unit: 0 };
  for (const item of plan.items) {
    if (item.entity !== 'product' || item.action !== 'create') continue;
    const row = rows.get(`${item.file}:${item.line}`);
    if (!row) continue;
    out.newProducts++;
    if (row.vatBps === undefined) out.vat++;
    if (row.category === undefined) out.category++;
    if (row.saleUnit === undefined) out.unit++;
    if (row.kind === undefined) {
      if (hasDefaultKind) out.kind++;
      else out.kindFromUnit++;
    }
  }
  return out;
}

export type Choice = 'create' | 'skip' | `link:${string}`;

export const toResolution = (choice: Choice): ImportResolution =>
  choice === 'create'
    ? { action: 'create' }
    : choice === 'skip'
      ? { action: 'skip' }
      : { action: 'link', targetId: choice.slice('link:'.length) };

/**
 * The choices the database honours for a conflict. A candidate created by this same file has no
 * lasting id, so only existing ones (`known`) can be linked.
 */
export function choicesOf(item: ImportItem, input: ImportInput, known: Set<string>): Choice[] {
  const links = (item.candidates ?? [])
    .filter((id) => known.has(id))
    .map((id): Choice => `link:${id}`);
  const fromReferenceFile = (input.references ?? []).some(
    (r) => `reference:${r.file}:${r.line}` === item.key,
  );
  const ownRow = item.entity === 'stock' || fromReferenceFile;
  switch (item.reason) {
    case 'dependency':
      return ownRow ? ['skip'] : [];
    case 'duplicate_in_file':
      // A repeated stock line may be a real second pallet: the person decides.
      if (item.entity === 'stock') return ['create', 'skip'];
      return item.entity === 'product' ? [...links, 'create', 'skip'] : [];
    case 'code_taken':
      return ownRow ? ['create', 'skip'] : ['create'];
    case 'product_has_stock':
      return ['create', 'skip'];
    default:
      if (item.entity === 'product') return [...links, 'create', 'skip'];
      if (item.entity === 'supplier' && item.reason === 'name_match')
        return item.file === null ? [...links, 'create'] : [...links, 'create', 'skip'];
      return [];
  }
}

/** A stock choice applies to every line of the same product. */
export function keysResolvedBy(item: ImportItem, items: ImportItem[]): string[] {
  if (item.reason !== 'product_has_stock') return [item.key];
  return items
    .filter((i) => i.reason === 'product_has_stock' && i.targetId === item.targetId)
    .map((i) => i.key);
}
