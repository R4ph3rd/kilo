import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QuantityStepper } from './QuantityStepper';

describe('QuantityStepper', () => {
  it('increments and decrements', async () => {
    const onChange = vi.fn();
    render(<QuantityStepper defaultValue={2} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Augmenter' }));
    expect(onChange).toHaveBeenLastCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: 'Diminuer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Diminuer' }));
    expect(onChange).toHaveBeenLastCalledWith(1);
  });
  it('disables minus at min and plus at max', () => {
    const { rerender } = render(<QuantityStepper defaultValue={0} />);
    expect(screen.getByRole('button', { name: 'Diminuer' })).toBeDisabled();
    rerender(<QuantityStepper value={5} max={5} />);
    expect(screen.getByRole('button', { name: 'Augmenter' })).toBeDisabled();
  });
  it('never goes below min', async () => {
    const onChange = vi.fn();
    render(<QuantityStepper defaultValue={1} min={1} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Diminuer' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Quantité' })).toHaveTextContent('1');
  });
});
