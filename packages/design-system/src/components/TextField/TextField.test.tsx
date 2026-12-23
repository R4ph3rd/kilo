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
  it('hideLabel hides the label visually but keeps the accessible name', () => {
    render(<TextField label="Quantité" hideLabel />);
    expect(screen.getByLabelText('Quantité')).toBeInTheDocument();
    expect(screen.getByText('Quantité')).toHaveClass('kl-sr');
  });
  it('merges description, hint and error ids into aria-describedby', () => {
    const { rerender } = render(<TextField label="Lot" description="Lu sur l'étiquette" />);
    const input = screen.getByLabelText('Lot');
    expect(input).toHaveAccessibleDescription("Lu sur l'étiquette");
    expect(screen.getByText("Lu sur l'étiquette")).toHaveClass('kl-sr');
    rerender(<TextField label="Lot" description="Aide" hint="Indice" />);
    expect(screen.getByLabelText('Lot')).toHaveAccessibleDescription('Aide Indice');
    rerender(<TextField label="Lot" description="Aide" error="Obligatoire" />);
    expect(screen.getByLabelText('Lot')).toHaveAccessibleDescription('Aide Obligatoire');
  });
  it('has no aria-describedby without hint, error or description', () => {
    render(<TextField label="Lot" />);
    expect(screen.getByLabelText('Lot')).not.toHaveAttribute('aria-describedby');
  });
});
