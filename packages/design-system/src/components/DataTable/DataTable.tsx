import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface DataTableColumn {
  key: string;
  label: string;
  /** Right-aligned numeric column. */
  num?: boolean;
}

export type DataTableRow = Record<string, ReactNode>;

export interface DataTableProps extends CommonProps {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  caption?: string;
  onRow?: (row: DataTableRow) => void;
}

export function DataTable({
  columns,
  rows,
  caption,
  onRow,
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
              <th key={c.key} scope="col" className={c.num ? 'is-num' : ''}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} onClick={onRow ? () => onRow(r) : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={c.num ? 'is-num' : ''}>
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
