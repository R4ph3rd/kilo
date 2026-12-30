import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TextField } from './TextField';

describe('TextField', () => {
  it('links label and input', () => {
    render(<TextField label="N° de lot" />);
    expect(screen.getByLabelText('N° de lot')).toBeInTheDocument();
  });
  it('flags required, hint and error', () => {
    const { rerender } = render(<TextField label="Lot" required hint="Lu dans le code" />);
    expect(screen.getByText('obligatoire')).toBeInTheDocument();
    expect(screen.getByText('Lu dans le code')).toBeInTheDocument();
    rerender(<TextField label="Lot" error="Obligatoire" />);
    expect(screen.getByLabelText('Lot')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Obligatoire')).toBeInTheDocument();
  });
  it('passes input attributes through and types', async () => {
    const onChange = vi.fn();
    render(<TextField label="Prix" suffix="€" inputMode="decimal" onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Prix'), '3');
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByText('€')).toBeInTheDocument();
    expect(screen.getByLabelText('Prix')).toHaveAttribute('inputmode', 'decimal');
  });
  it('is disabled: not typable, described as before', async () => {
    const onChange = vi.fn();
    render(<TextField label="Lot" disabled defaultValue="L1" onChange={onChange} />);
    const input = screen.getByLabelText('Lot');
    expect(input).toBeDisabled();
    await userEvent.type(input, '2');
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('L1');
  });
});
