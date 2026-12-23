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
  it('hideLabel hides the label visually but keeps the accessible name', () => {
    render(<Select label="Type" hideLabel options={['A']} />);
    expect(screen.getByLabelText('Type')).toBeInTheDocument();
    expect(screen.getByText('Type')).toHaveClass('kl-sr');
  });
  it('merges description and hint into aria-describedby', () => {
    const { rerender } = render(<Select label="Type" description="Aide" options={['A']} />);
    expect(screen.getByLabelText('Type')).toHaveAccessibleDescription('Aide');
    rerender(<Select label="Type" description="Aide" hint="Indice" options={['A']} />);
    expect(screen.getByLabelText('Type')).toHaveAccessibleDescription('Aide Indice');
  });
  it('has no aria-describedby without hint or description', () => {
    render(<Select label="Type" options={['A']} />);
    expect(screen.getByLabelText('Type')).not.toHaveAttribute('aria-describedby');
  });
});
