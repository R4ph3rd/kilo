import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SideNav } from './SideNav';

describe('SideNav', () => {
  it('renders the seven default sections with Caisse current', () => {
    render(<SideNav />);
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(nav).getAllByRole('button')).toHaveLength(7);
    expect(screen.getByRole('button', { name: /Caisse/ })).toHaveAttribute('aria-current', 'page');
  });
  it('shows badges and selects', async () => {
    const onSelect = vi.fn();
    render(<SideNav badges={{ print: 12 }} onSelect={onSelect} />);
    expect(screen.getByText('12')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Stock/ }));
    expect(onSelect).toHaveBeenCalledWith('stock');
    expect(screen.getByRole('button', { name: /Stock/ })).toHaveAttribute('aria-current', 'page');
  });
  it('accepts custom items with translated labels', () => {
    render(
      <SideNav
        active="a"
        items={[
          { id: 'a', label: 'Till', icon: 'grid' },
          { id: 'b', label: 'Stock', icon: 'box' },
        ]}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Till' })).toHaveAttribute('aria-current', 'page');
  });
});
