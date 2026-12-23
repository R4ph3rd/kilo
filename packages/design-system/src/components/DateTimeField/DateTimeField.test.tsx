import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DateTimeField } from './DateTimeField';

describe('DateTimeField', () => {
  it('is a labelled datetime-local input with the local string value', () => {
    render(<DateTimeField label="Début" value="2026-12-31T08:30" onChange={() => {}} />);
    const i = screen.getByLabelText('Début') as HTMLInputElement;
    expect(i.type).toBe('datetime-local');
    expect(i.value).toBe('2026-12-31T08:30');
  });
  it('calls onChange with the string, not an event', () => {
    const onChange = vi.fn();
    render(<DateTimeField label="Début" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Début'), { target: { value: '2027-01-15T09:00' } });
    expect(onChange).toHaveBeenCalledWith('2027-01-15T09:00');
  });
  it('hint, error, min, max, disabled', () => {
    render(
      <DateTimeField
        label="Fin"
        value=""
        onChange={() => {}}
        error="Avant le début"
        min="2026-01-01T00:00"
        max="2030-01-01T00:00"
        disabled
      />,
    );
    const i = screen.getByLabelText('Fin');
    expect(i).toHaveAttribute('aria-invalid', 'true');
    expect(i).toHaveAttribute('min', '2026-01-01T00:00');
    expect(i).toBeDisabled();
    expect(screen.getByText('Avant le début')).toBeInTheDocument();
  });
});
