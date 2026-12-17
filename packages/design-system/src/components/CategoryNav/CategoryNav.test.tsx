import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CategoryNav } from './CategoryNav';

const items = [
  { id: 'all', label: 'Tout', count: 42 },
  { id: 'fruits', label: 'Fruits', count: 12 },
  { id: 'vrac', label: 'Vrac' },
];

describe('CategoryNav', () => {
  it('is a named navigation with one entry per category', () => {
    render(<CategoryNav items={items} label="Catégories" />);
    expect(screen.getByRole('navigation', { name: 'Catégories' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('42')).toBeInTheDocument();
  });
  it('marks the selected category with aria-current and a check icon', () => {
    const { container } = render(<CategoryNav items={items} value="fruits" label="Catégories" />);
    expect(screen.getByRole('button', { name: /Fruits/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: /Vrac/ })).not.toHaveAttribute('aria-current');
    expect(container.querySelectorAll('[aria-current] svg')).toHaveLength(1);
  });
  it('calls onChange with the id', () => {
    const onChange = vi.fn();
    render(<CategoryNav items={items} label="Catégories" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Vrac/ }));
    expect(onChange).toHaveBeenCalledWith('vrac');
  });
  it('layout modifier', () => {
    render(<CategoryNav items={items} label="c" layout="list" data-testid="n" />);
    expect(screen.getByTestId('n')).toHaveClass('kl-catnav--list');
  });
});
