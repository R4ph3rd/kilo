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
});
