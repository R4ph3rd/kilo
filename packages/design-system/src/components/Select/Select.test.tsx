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
});
