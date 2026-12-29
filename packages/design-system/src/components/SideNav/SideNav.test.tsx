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
  it('follows the active prop when it changes (controlled)', () => {
    const { rerender } = render(<SideNav active="stock" />);
    expect(screen.getByRole('button', { name: /Stock/ })).toHaveAttribute('aria-current', 'page');
    rerender(<SideNav active="prices" />);
    expect(screen.getByRole('button', { name: /Prix/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /Stock/ })).not.toHaveAttribute('aria-current');
  });
  it('stays uncontrolled when active is undefined', async () => {
    const { rerender } = render(<SideNav />);
    await userEvent.click(screen.getByRole('button', { name: /Registre/ }));
    rerender(<SideNav badges={{ print: 1 }} />);
    expect(screen.getByRole('button', { name: /Registre/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
  it('marks a single section rail so the phone layout can hide it', () => {
    const { rerender } = render(<SideNav items={[{ id: 'a', label: 'A', icon: 'box' }]} />);
    expect(screen.getByRole('navigation')).toHaveClass('kl-nav--single');
    rerender(<SideNav />);
    expect(screen.getByRole('navigation')).not.toHaveClass('kl-nav--single');
  });
});
