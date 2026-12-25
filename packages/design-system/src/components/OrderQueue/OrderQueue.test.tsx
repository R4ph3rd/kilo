import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OrderQueue } from './OrderQueue';

const card = (n: string) => <article key={n}>{n}</article>;

describe('OrderQueue', () => {
  it('three columns with counts, order kept, empty state', () => {
    render(
      <OrderQueue incoming={[card('K-2'), card('K-1')]} preparing={[]} ready={[card('K-3')]} />,
    );
    const incoming = screen.getByRole('region', { name: 'À accepter 2' });
    expect(
      within(incoming)
        .getAllByRole('article')
        .map((a) => a.textContent),
    ).toEqual(['K-2', 'K-1']);
    expect(screen.getByRole('heading', { name: 'Rien en préparation' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prêtes 1' })).toBeInTheDocument();
  });
  it('tabs switch the shown column', async () => {
    const onActiveChange = vi.fn();
    render(
      <OrderQueue
        layout="tabs"
        incoming={[]}
        preparing={[]}
        ready={[]}
        onActiveChange={onActiveChange}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Prêtes (0)' }));
    expect(onActiveChange).toHaveBeenCalledWith('ready');
    expect(document.querySelector('[data-column="ready"]')).toHaveClass('is-active');
    expect(document.querySelector('[data-column="incoming"]')).not.toHaveClass('is-active');
  });
  it('columns layout has no tabs', () => {
    render(<OrderQueue layout="columns" incoming={[]} preparing={[]} ready={[]} />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });
});
