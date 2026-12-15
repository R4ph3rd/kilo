import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CategoryTabs } from './CategoryTabs';

describe('CategoryTabs', () => {
  it('selects the first category and changes on click', async () => {
    const onSelect = vi.fn();
    render(<CategoryTabs categories={['Tout', 'Fruits']} onSelect={onSelect} />);
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tout' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Fruits' }));
    expect(onSelect).toHaveBeenCalledWith('Fruits');
    expect(screen.getByRole('tab', { name: 'Fruits' })).toHaveAttribute('aria-selected', 'true');
  });
});
