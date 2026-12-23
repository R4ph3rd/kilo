import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type DataTableSort } from './DataTable';

const columns = [
  { key: 'p', label: 'Produit' },
  { key: 'q', label: 'Restant', num: true },
];
const rows = [
  { p: 'Yaourt fermier', q: '14 pots' },
  { p: 'Lentilles vertes', q: '17,8 kg' },
];
describe('DataTable', () => {
  it('renders caption, headers and cells', () => {
    render(<DataTable caption="Lots en stock" columns={columns} rows={rows} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Lots en stock')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('17,8 kg')).toHaveClass('is-num');
  });
  it('renders node cells', () => {
    render(<DataTable columns={columns} rows={[{ p: <b>gras</b>, q: '1' }]} />);
    expect(screen.getByText('gras').tagName).toBe('B');
  });
  it('calls onRow with the row', async () => {
    const onRow = vi.fn();
    render(<DataTable columns={columns} rows={rows} onRow={onRow} />);
    await userEvent.click(screen.getByText('Yaourt fermier'));
    expect(onRow).toHaveBeenCalledWith(rows[0], expect.any(HTMLTableRowElement));
  });
  it('passes the row element as second argument on click and keyboard', async () => {
    const onRow = vi.fn();
    render(
      <DataTable
        columns={columns}
        rows={rows}
        onRow={onRow}
        rowLabel={(r) => `Lot ${String(r.p)}`}
      />,
    );
    const row = screen.getByRole('row', { name: 'Lot Yaourt fermier' });
    await userEvent.click(screen.getByText('Yaourt fermier'));
    expect(onRow).toHaveBeenLastCalledWith(rows[0], row);
    expect(onRow.mock.calls[0]![1]).toBeInstanceOf(HTMLTableRowElement);
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRow).toHaveBeenLastCalledWith(rows[0], row);
    expect(onRow.mock.calls[1]![1]).toBe(row);
  });
  it('leaves rows non-interactive without onRow', () => {
    render(<DataTable columns={columns} rows={rows} rowLabel={() => 'x'} />);
    const row = screen.getAllByRole('row')[1]!;
    expect(row).not.toHaveAttribute('tabindex');
    expect(row).not.toHaveAttribute('aria-label');
  });
  it('makes clickable rows keyboard accessible with Enter and Space', async () => {
    const onRow = vi.fn();
    render(
      <DataTable
        columns={columns}
        rows={rows}
        onRow={onRow}
        rowLabel={(r) => `Lot ${String(r.p)}`}
      />,
    );
    const row = screen.getByRole('row', { name: 'Lot Lentilles vertes' });
    expect(row).toHaveAttribute('tabindex', '0');
    await userEvent.tab();
    expect(screen.getByRole('row', { name: 'Lot Yaourt fermier' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onRow.mock.lastCall![0]).toEqual(rows[0]);
    await userEvent.tab();
    await userEvent.keyboard(' ');
    expect(onRow.mock.lastCall![0]).toEqual(rows[1]);
    expect(onRow).toHaveBeenCalledTimes(2);
  });
  it('does not double-trigger the row from a button in a cell', async () => {
    const onRow = vi.fn();
    const onBtn = vi.fn();
    render(
      <DataTable
        columns={columns}
        rows={[{ p: 'A', q: <button onClick={onBtn}>Corriger</button> }]}
        onRow={onRow}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(onBtn).toHaveBeenCalledTimes(1);
    screen.getByRole('button', { name: 'Corriger' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onBtn).toHaveBeenCalledTimes(2);
    expect(onRow).not.toHaveBeenCalled();
  });

  describe('fit columns and row hover', () => {
    it('marks a fit column on header and cells, and keeps price cells not right-aligned', () => {
      const { container } = render(
        <DataTable
          columns={[
            { key: 'a', label: 'Produit', fit: true },
            { key: 'b', label: 'Prix' },
          ]}
          rows={[{ a: 'Riz', b: '6,30 €' }]}
        />,
      );
      expect(container.querySelectorAll('.is-fit')).toHaveLength(2);
      expect(container.querySelectorAll('.is-num')).toHaveLength(0);
    });
    it('a clickable row is one hit area: a click on any cell triggers it', async () => {
      const onRow = vi.fn();
      render(
        <DataTable
          columns={[
            { key: 'a', label: 'Produit' },
            { key: 'b', label: 'Prix' },
          ]}
          rows={[{ a: 'Riz', b: '6,30 €' }]}
          onRow={onRow}
        />,
      );
      await userEvent.click(screen.getByText('6,30 €'));
      expect(onRow).toHaveBeenCalledTimes(1);
      expect(screen.getByText('6,30 €').closest('tr')).toHaveClass('is-clickable');
    });
  });

  it('is compact by default and fills on request', () => {
    const { container, rerender } = render(<DataTable columns={columns} rows={rows} />);
    expect(container.firstChild).not.toHaveClass('kl-table--fill');
    rerender(<DataTable columns={columns} rows={rows} layout="fill" />);
    expect(container.firstChild).toHaveClass('kl-table--fill');
  });
  it('gives only clickable rows a hover state', () => {
    const { rerender } = render(<DataTable columns={columns} rows={rows} />);
    expect(screen.getAllByRole('row')[1]).not.toHaveClass('is-clickable');
    rerender(<DataTable columns={columns} rows={rows} onRow={() => undefined} />);
    expect(screen.getAllByRole('row')[1]).toHaveClass('is-clickable');
  });

  describe('sorting', () => {
    const cols = [
      { key: 'p', label: 'Produit', sortable: true },
      { key: 'q', label: 'Restant', num: true },
    ];
    function Harness({ spy }: { spy: (s: DataTableSort | null) => void }) {
      const [sort, setSort] = useState<DataTableSort | null>(null);
      return (
        <DataTable
          columns={cols}
          rows={rows}
          sort={sort}
          onSortChange={(s) => {
            spy(s);
            setSort(s);
          }}
        />
      );
    }
    it('cycles asc, desc, none and sets aria-sort', async () => {
      const spy = vi.fn();
      render(<Harness spy={spy} />);
      const th = screen.getByRole('columnheader', { name: /Produit/ });
      const btn = screen.getByRole('button', { name: 'Produit' });
      expect(th).toHaveAttribute('aria-sort', 'none');
      await userEvent.click(btn);
      expect(spy).toHaveBeenLastCalledWith({ key: 'p', dir: 'asc' });
      expect(th).toHaveAttribute('aria-sort', 'ascending');
      await userEvent.click(btn);
      expect(spy).toHaveBeenLastCalledWith({ key: 'p', dir: 'desc' });
      expect(th).toHaveAttribute('aria-sort', 'descending');
      await userEvent.click(btn);
      expect(spy).toHaveBeenLastCalledWith(null);
      expect(th).toHaveAttribute('aria-sort', 'none');
    });
    it('leaves other headers plain and works from the keyboard', async () => {
      const spy = vi.fn();
      render(<Harness spy={spy} />);
      expect(screen.getByRole('columnheader', { name: 'Restant' })).not.toHaveAttribute(
        'aria-sort',
      );
      await userEvent.tab();
      await userEvent.keyboard('{Enter}');
      expect(spy).toHaveBeenCalledWith({ key: 'p', dir: 'asc' });
    });
  });

  describe('groups', () => {
    it('inserts a hidden spacer row between groups only', () => {
      const data = [{ d: 'a' }, { d: 'a' }, { d: 'b' }];
      const { container } = render(
        <DataTable
          columns={[{ key: 'd', label: 'Date' }]}
          rows={data}
          groupBy={(r) => String(r.d)}
        />,
      );
      const gaps = container.querySelectorAll('tr.kl-table__gap');
      expect(gaps).toHaveLength(1);
      expect(gaps[0]).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getAllByRole('row')).toHaveLength(4);
      expect(gaps[0]!.nextElementSibling).toHaveTextContent('b');
    });
  });

  describe('reorderable', () => {
    const data = [{ n: 'A' }, { n: 'B' }, { n: 'C' }];
    const setup = () => {
      const onReorder = vi.fn();
      render(
        <DataTable
          columns={[{ key: 'n', label: 'Nom' }]}
          rows={data}
          reorderable
          onReorder={onReorder}
          handleLabel={(r) => `Déplacer ${String(r.n)}`}
          reorderAnnounce={(e) => `${e.type} ${String(e.row.n)} ${e.to}`}
        />,
      );
      return onReorder;
    };
    it('labels each handle', () => {
      setup();
      expect(screen.getByRole('button', { name: 'Déplacer B' })).toBeInTheDocument();
    });
    it('moves a row with the keyboard and announces it', async () => {
      const onReorder = setup();
      screen.getByRole('button', { name: 'Déplacer A' }).focus();
      await userEvent.keyboard(' ');
      expect(screen.getByRole('status')).toHaveTextContent('grab A 0');
      await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
      expect(screen.getByRole('status')).toHaveTextContent('move A 2');
      await userEvent.keyboard('{Enter}');
      expect(onReorder).toHaveBeenCalledWith(0, 2);
      expect(screen.getByRole('status')).toHaveTextContent('drop A 2');
    });
    it('cancels with Escape', async () => {
      const onReorder = setup();
      screen.getByRole('button', { name: 'Déplacer C' }).focus();
      await userEvent.keyboard(' {ArrowUp}{Escape}');
      expect(onReorder).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent('cancel C 2');
    });
    it('does not call onReorder when dropped in place', async () => {
      const onReorder = setup();
      screen.getByRole('button', { name: 'Déplacer B' }).focus();
      await userEvent.keyboard(' {Enter}');
      expect(onReorder).not.toHaveBeenCalled();
    });
    it('marks the drop target while a row is held', async () => {
      setup();
      screen.getByRole('button', { name: 'Déplacer A' }).focus();
      await userEvent.keyboard(' {ArrowDown}');
      expect(screen.getAllByRole('row')[2]).toHaveClass('is-drop-after');
      expect(screen.getAllByRole('row')[1]).toHaveClass('is-dragging');
    });
    it('does not fire the row action from the handle', async () => {
      const onRow = vi.fn();
      render(
        <DataTable
          columns={[{ key: 'n', label: 'Nom' }]}
          rows={data}
          reorderable
          onRow={onRow}
          handleLabel={() => 'h'}
        />,
      );
      await userEvent.click(screen.getAllByRole('button', { name: 'h' })[0]!);
      expect(onRow).not.toHaveBeenCalled();
    });
  });

  it('tints a row being edited', () => {
    render(<DataTable columns={columns} rows={rows} rowEditing={(_, i) => i === 1} />);
    expect(screen.getAllByRole('row')[2]).toHaveClass('is-editing');
  });
  describe('wrap columns (R-F5)', () => {
    it('marks a wrap text column on header and cells', () => {
      const { container } = render(
        <DataTable
          columns={[
            { key: 'a', label: 'Produit', wrap: true },
            { key: 'b', label: 'Quantité', num: true },
          ]}
          rows={[{ a: 'Barquette de fruits (etiquette prix)', b: '12,5 kg' }]}
        />,
      );
      expect(container.querySelectorAll('.is-wrap')).toHaveLength(2);
      expect(screen.getByText('Barquette de fruits (etiquette prix)')).toHaveClass('is-wrap');
    });
    it('ignores wrap on a numeric column: a value is never split', () => {
      const { container } = render(
        <DataTable
          columns={[{ key: 'b', label: 'Quantité', num: true, wrap: true }]}
          rows={[{ b: '1 234,50 €' }]}
        />,
      );
      expect(container.querySelector('.is-wrap')).toBeNull();
    });
    it('columns without wrap stay on one line', () => {
      const { container } = render(
        <DataTable columns={[{ key: 'a', label: 'Produit' }]} rows={[{ a: 'x' }]} />,
      );
      expect(container.querySelector('.is-wrap')).toBeNull();
    });
  });
});
