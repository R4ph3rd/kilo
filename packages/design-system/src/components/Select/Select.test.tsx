import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

describe('Select', () => {
  it('renders options and reports change', async () => {
    const onChange = vi.fn();
    render(<Select label="Fournisseur" options={['A', 'B']} onChange={onChange} />);
    const sel = screen.getByLabelText('Fournisseur');
    expect(within(sel).getAllByRole('option')).toHaveLength(2);
    await userEvent.selectOptions(sel, 'B');
    expect(onChange).toHaveBeenCalled();
    expect(sel).toHaveValue('B');
  });
  it('shows a hint', () => {
    render(<Select label="F" options={['A']} hint="Aide" />);
    expect(screen.getByText('Aide')).toBeInTheDocument();
  });
  it('accepts value/label options and matches value to the option value', async () => {
    const onChange = vi.fn();
    render(
      <Select
        label="Fournisseur"
        value="s2"
        onChange={onChange}
        options={[
          { value: 's1', label: 'Biovrac Ouest' },
          { value: 's2', label: 'Ferme du Pré' },
        ]}
      />,
    );
    const sel = screen.getByLabelText('Fournisseur');
    expect(sel).toHaveValue('s2');
    expect(screen.getByRole('option', { name: 'Ferme du Pré' })).toHaveValue('s2');
    await userEvent.selectOptions(sel, 's1');
    expect(onChange).toHaveBeenCalled();
  });
  it('is disabled: keeps its value and cannot be changed', async () => {
    const onChange = vi.fn();
    render(<Select label="F" options={['A', 'B']} disabled onChange={onChange} />);
    const sel = screen.getByLabelText('F');
    expect(sel).toBeDisabled();
    await userEvent.selectOptions(sel, 'B');
    expect(onChange).not.toHaveBeenCalled();
    expect(sel).toHaveValue('A');
  });
});
