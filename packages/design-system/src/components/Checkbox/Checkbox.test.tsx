import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  it('is labelled and toggles', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Étiquette de bac" onChange={onChange} />);
    const cb = screen.getByRole('checkbox', { name: 'Étiquette de bac' });
    expect(cb).not.toBeChecked();
    await userEvent.click(cb);
    expect(cb).toBeChecked();
    expect(onChange).toHaveBeenCalled();
  });
  it('honours defaultChecked', () => {
    render(<Checkbox label="X" defaultChecked />);
    expect(screen.getByRole('checkbox')).toBeChecked();
  });
  it('is disabled: keeps its value and ignores clicks', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="X" defaultChecked disabled onChange={onChange} />);
    await userEvent.click(screen.getByText('X'));
    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });
});
