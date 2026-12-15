import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Toggle } from './Toggle';

describe('Toggle', () => {
  it('has role switch and toggles', async () => {
    const onChange = vi.fn();
    render(<Toggle label="Imprimer le ticket" onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Imprimer le ticket' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(onChange).toHaveBeenCalledWith(true);
  });
  it('honours defaultChecked and disabled', async () => {
    const onChange = vi.fn();
    render(<Toggle label="Tiroir" defaultChecked disabled onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Tiroir' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(sw);
    expect(onChange).not.toHaveBeenCalled();
  });
});
