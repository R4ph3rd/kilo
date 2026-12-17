import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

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
    expect(onRow).toHaveBeenCalledWith(rows[0]);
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
    expect(onRow).toHaveBeenLastCalledWith(rows[0]);
    await userEvent.tab();
    await userEvent.keyboard(' ');
    expect(onRow).toHaveBeenLastCalledWith(rows[1]);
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
});
