import {
  Fragment,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface DataTableColumn {
  key: string;
  label: string;
  /** Right-aligned numeric column. */
  num?: boolean;
  /** Only meaningful with `layout="fill"`: shrink the column to its content, free space goes to the last column. Compact tables (default) already size every column to its content, so this is a no-op there. */
  fit?: boolean;
  /** The header becomes a button that cycles asc, desc, none (see `sort`, `onSortChange`). The caller sorts `rows`. */
  sortable?: boolean;
  /** Lets a long text column wrap at word boundaries when the table would overflow its container (never inside a word). Ignored on `num` columns: a number or an amount is never split. Other columns stay on one line. */
  wrap?: boolean;
}

export type DataTableRow = Record<string, ReactNode>;

export interface DataTableSort {
  key: string;
  dir: 'asc' | 'desc';
}

export interface DataTableReorderEvent {
  type: 'grab' | 'move' | 'drop' | 'cancel';
  /** Index of the row being moved. */
  from: number;
  /** Index the row would land on (equals `from` for grab and cancel). */
  to: number;
  row: DataTableRow;
}

export interface DataTableProps extends CommonProps {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  caption?: string;
  /** `compact` (default): every column takes its content width plus the column gap, the table hugs the left. `fill`: full width, `fit` columns shrink. */
  layout?: 'compact' | 'fill';
  /** Makes rows clickable and keyboard accessible (tabIndex 0, Enter and Space, focus ring), with hover and pressed feedback. Receives the row data and its `tr` element (e.g. as `Dialog` `origin`), so the app needs no DOM query. Extra argument is backward compatible. */
  onRow?: (row: DataTableRow, element: HTMLTableRowElement) => void;
  /** Accessible name of a clickable row (aria-label). Only used with `onRow`. */
  rowLabel?: (row: DataTableRow) => string;
  /** Controlled sort state. `null` is the caller's default order. */
  sort?: DataTableSort | null;
  /** Called with the next state when a sortable header is pressed: asc, then desc, then `null`. */
  onSortChange?: (sort: DataTableSort | null) => void;
  /** Group key of a row. Consecutive rows with the same key stay tight, a space separates groups. */
  groupBy?: (row: DataTableRow, index: number) => string;
  /** Adds a drag handle at the start of each row. Pointer drag and keyboard (Space or Enter grab, arrows move, Space or Enter drop, Escape cancel). */
  reorderable?: boolean;
  /** Called on drop with the source and destination indexes of `rows`. The caller reorders its data. */
  onReorder?: (fromIndex: number, toIndex: number) => void;
  /** Accessible name of a row handle, e.g. « Déplacer la remise Vrac ». Required with `reorderable`. */
  handleLabel?: (row: DataTableRow) => string;
  /** Translated live-region text for keyboard reordering. */
  reorderAnnounce?: (event: DataTableReorderEvent) => string;
  /** Marks a row as being edited inline (tinted); cells hold the caller's inputs. */
  rowEditing?: (row: DataTableRow, index: number) => boolean;
}

const NESTED = 'button, a, input, select, textarea, label, [role="button"], [role="link"]';

const NEXT_DIR = { none: 'asc', asc: 'desc', desc: null } as const;

export function DataTable({
  columns,
  rows,
  caption,
  layout = 'compact',
  onRow,
  rowLabel,
  sort,
  onSortChange,
  groupBy,
  reorderable,
  onReorder,
  handleLabel,
  reorderAnnounce,
  rowEditing,
  className,
  id,
  'data-testid': testId,
}: DataTableProps) {
  const rowEls = useRef<(HTMLTableRowElement | null)[]>([]);
  // Active move: `from` is the row held, `to` the current target, `kind` how it was started.
  const [drag, setDrag] = useState<{ from: number; to: number; kind: 'key' | 'pointer' } | null>(
    null,
  );
  const [live, setLive] = useState('');

  const announce = (type: DataTableReorderEvent['type'], from: number, to: number) => {
    const row = rows[from];
    if (row && reorderAnnounce) setLive(reorderAnnounce({ type, from, to, row }));
  };

  const clamp = (n: number) => Math.max(0, Math.min(rows.length - 1, n));

  const onHandleKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (drag?.kind === 'key' && drag.from === i) {
        if (drag.to !== i) onReorder?.(i, drag.to);
        announce('drop', i, drag.to);
        setDrag(null);
      } else {
        setDrag({ from: i, to: i, kind: 'key' });
        announce('grab', i, i);
      }
    } else if (drag?.kind === 'key' && drag.from === i) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const to = clamp(drag.to + (e.key === 'ArrowUp' ? -1 : 1));
        setDrag({ ...drag, to });
        announce('move', i, to);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        announce('cancel', i, i);
        setDrag(null);
      }
    }
  };

  const targetAt = (y: number, fallback: number) => {
    for (let k = 0; k < rows.length; k++) {
      const r = rowEls.current[k]?.getBoundingClientRect();
      if (r && y < r.top + r.height / 2) return k;
    }
    return rows.length ? rows.length - 1 : fallback;
  };

  const onHandlePointerDown = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ from: i, to: i, kind: 'pointer' });
  };
  const onHandlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag?.kind !== 'pointer') return;
    const to = targetAt(e.clientY, drag.to);
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const endPointer = (commit: boolean) => {
    if (drag?.kind !== 'pointer') return;
    if (commit && drag.to !== drag.from) onReorder?.(drag.from, drag.to);
    setDrag(null);
  };

  const colSpan = columns.length + (reorderable ? 1 : 0);

  return (
    <div
      className={cx('kl-table', layout === 'fill' && 'kl-table--fill', className)}
      id={id}
      data-testid={testId}
    >
      <table>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {reorderable && <th scope="col" className="is-handle" />}
            {columns.map((c) => {
              const dir = sort?.key === c.key ? sort.dir : null;
              const cls =
                cx(c.num && 'is-num', c.fit && 'is-fit', c.wrap && !c.num && 'is-wrap') ||
                undefined;
              if (!c.sortable) {
                return (
                  <th key={c.key} scope="col" className={cls}>
                    {c.label}
                  </th>
                );
              }
              return (
                <th
                  key={c.key}
                  scope="col"
                  className={cx(cls, 'is-sortable')}
                  aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
                >
                  <button
                    type="button"
                    className="kl-table__sort"
                    data-dir={dir ?? 'none'}
                    onClick={() =>
                      onSortChange?.(
                        NEXT_DIR[dir ?? 'none']
                          ? { key: c.key, dir: NEXT_DIR[dir ?? 'none']! }
                          : null,
                      )
                    }
                  >
                    <span>{c.label}</span>
                    <Icon
                      name={
                        dir === 'asc'
                          ? 'chevron-up'
                          : dir === 'desc'
                            ? 'chevron-down'
                            : 'chevrons-up-down'
                      }
                      size={16}
                    />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const newGroup = groupBy && i > 0 && groupBy(r, i) !== groupBy(rows[i - 1]!, i - 1);
            const isHeld = drag?.from === i;
            const dropMark =
              drag && drag.to === i && drag.to !== drag.from
                ? drag.to > drag.from
                  ? 'is-drop-after'
                  : 'is-drop-before'
                : undefined;
            return (
              <Fragment key={i}>
                {newGroup && (
                  <tr className="kl-table__gap" aria-hidden="true">
                    <td colSpan={colSpan} />
                  </tr>
                )}
                <tr
                  ref={(el) => {
                    rowEls.current[i] = el;
                  }}
                  className={
                    cx(
                      onRow && 'is-clickable',
                      rowEditing?.(r, i) && 'is-editing',
                      isHeld && 'is-dragging',
                      dropMark,
                    ) || undefined
                  }
                  tabIndex={onRow ? 0 : undefined}
                  aria-label={onRow && rowLabel ? rowLabel(r) : undefined}
                  onClick={
                    onRow
                      ? (e: MouseEvent<HTMLTableRowElement>) => {
                          // A control inside a cell handles its own click.
                          const inner = (e.target as HTMLElement).closest(NESTED);
                          if (inner && inner !== e.currentTarget) return;
                          onRow(r, e.currentTarget);
                        }
                      : undefined
                  }
                  onKeyDown={
                    onRow
                      ? (e: KeyboardEvent<HTMLTableRowElement>) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRow(r, e.currentTarget);
                          }
                        }
                      : undefined
                  }
                >
                  {reorderable && (
                    <td className="is-handle">
                      <button
                        type="button"
                        className="kl-table__handle"
                        aria-label={handleLabel?.(r)}
                        aria-pressed={drag?.kind === 'key' && isHeld}
                        onKeyDown={(e) => onHandleKey(e, i)}
                        onKeyUp={(e) => {
                          if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
                        }}
                        onClick={(e) => e.preventDefault()}
                        onPointerDown={(e) => onHandlePointerDown(e, i)}
                        onPointerMove={onHandlePointerMove}
                        onPointerUp={() => endPointer(true)}
                        onPointerCancel={() => endPointer(false)}
                        onBlur={() => drag?.kind === 'key' && setDrag(null)}
                      >
                        <Icon name="grip-vertical" size={20} />
                      </button>
                    </td>
                  )}
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={
                        cx(c.num && 'is-num', c.fit && 'is-fit', c.wrap && !c.num && 'is-wrap') ||
                        undefined
                      }
                    >
                      {r[c.key]}
                    </td>
                  ))}
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {reorderable && (
        <div className="kl-sr" role="status" aria-live="assertive">
          {live}
        </div>
      )}
    </div>
  );
}
