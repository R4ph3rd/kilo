import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

const options = [
  { value: 'u', label: 'Unité' },
  { value: 'w', label: 'Poids' },
];
describe('SegmentedControl', () => {
  it('selects the first option by default and exposes the group label', () => {
    render(<SegmentedControl label="Mode de vente" options={options} />);
    expect(screen.getByRole('group', { name: 'Mode de vente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unité' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('changes selection and calls onChange', async () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Mode" options={options} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Poids' }));
    expect(onChange).toHaveBeenCalledWith('w');
    expect(screen.getByRole('button', { name: 'Poids' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Unité' })).toHaveAttribute('aria-pressed', 'false');
  });
  it('is controllable', () => {
    render(<SegmentedControl label="Mode" options={options} value="w" />);
    expect(screen.getByRole('button', { name: 'Poids' })).toHaveAttribute('aria-pressed', 'true');
  });
});
