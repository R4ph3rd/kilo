import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from './Chip';

describe('Chip', () => {
  it('toggles and reports the new state', async () => {
    const onChange = vi.fn();
    render(
      <Chip count={3} onChange={onChange}>
        À écouler
      </Chip>,
    );
    const chip = screen.getByRole('button', { name: /À écouler/ });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(chip);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(chip);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
  it('shows the count', () => {
    render(
      <Chip count={14} defaultSelected>
        En stock
      </Chip>,
    );
    expect(screen.getByText('14')).toHaveClass('kl-chip__n');
  });
});
