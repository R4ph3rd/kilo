import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface DataTableColumn {
  key: string;
  label: string;
  /** Right-aligned numeric column. */
  num?: boolean;
  /** Shrink the column to its content (no wide gap before the next column). Pair a left-aligned `fit` column with the one before it; free space goes to the last column. */
  fit?: boolean;
}

export type DataTableRow = Record<string, ReactNode>;

export interface DataTableProps extends CommonProps {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  caption?: string;
  /** Makes rows clickable and keyboard accessible (tabIndex 0, Enter and Space, focus ring). */
  onRow?: (row: DataTableRow) => void;
  /** Accessible name of a clickable row (aria-label). Only used with `onRow`. */
  rowLabel?: (row: DataTableRow) => string;
}

const NESTED = 'button, a, input, select, textarea, label, [role="button"], [role="link"]';

export function DataTable({
  columns,
  rows,
  caption,
  onRow,
  rowLabel,
  className,
  id,
  'data-testid': testId,
}: DataTableProps) {
  return (
    <div className={cx('kl-table', className)} id={id} data-testid={testId}>
      <table>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cx(c.num && 'is-num', c.fit && 'is-fit') || undefined}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={i}
              className={onRow ? 'is-clickable' : undefined}
              tabIndex={onRow ? 0 : undefined}
              aria-label={onRow && rowLabel ? rowLabel(r) : undefined}
              onClick={
                onRow
                  ? (e: MouseEvent<HTMLTableRowElement>) => {
                      // A control inside a cell handles its own click.
                      const inner = (e.target as HTMLElement).closest(NESTED);
                      if (inner && inner !== e.currentTarget) return;
                      onRow(r);
                    }
                  : undefined
              }
              onKeyDown={
                onRow
                  ? (e: KeyboardEvent<HTMLTableRowElement>) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onRow(r);
                      }
                    }
                  : undefined
              }
            >
              {columns.map((c) => (
                <td key={c.key} className={cx(c.num && 'is-num', c.fit && 'is-fit') || undefined}>
                  {r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
