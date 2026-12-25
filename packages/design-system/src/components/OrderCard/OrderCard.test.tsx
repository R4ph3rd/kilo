import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OrderCard } from './OrderCard';

const base = { number: 'K-4821', slot: '10:30', lineCount: 3, total: 12_400_000 } as const;
const handlers = () => ({
  onAccept: vi.fn(),
  onReady: vi.fn(),
  onCollect: vi.fn(),
  onCancel: vi.fn(),
  onOpen: vi.fn(),
});

describe('OrderCard', () => {
  it.each([
    ['placed', 'Accepter', 'onAccept', 'kl-btn--primary'],
    ['accepted', 'Marquer prête', 'onReady', 'kl-btn--primary'],
    ['ready', 'Encaisser', 'onCollect', 'kl-btn--pay'],
  ] as const)('%s: primary action and cancel', async (status, label, key, variant) => {
    const h = handlers();
    render(<OrderCard {...base} status={status} {...h} />);
    const button = screen.getByRole('button', { name: label });
    expect(button).toHaveClass(variant);
    await userEvent.click(button);
    expect(h[key]).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await userEvent.click(screen.getByRole('button', { name: 'Détail' }));
    expect(h.onCancel).toHaveBeenCalledOnce();
    expect(h.onOpen).toHaveBeenCalledOnce();
  });
  it.each(['collected', 'cancelled'] as const)('%s: no action but the detail', (status) => {
    render(<OrderCard {...base} status={status} {...handlers()} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
  it('new, customer slot, estimated and plural count', () => {
    render(
      <OrderCard {...base} status="placed" isNew estimated customer={<span>Camille D.</span>} />,
    );
    expect(screen.getByRole('article', { name: 'K-4821' })).toHaveClass('is-new');
    expect(screen.getByText('Nouveau')).toBeInTheDocument();
    expect(screen.getByText('Camille D.')).toBeInTheDocument();
    expect(screen.getByText('3 lignes')).toBeInTheDocument();
    expect(screen.getByText('estimé')).toBeInTheDocument();
  });
  it('singular line count and busy actions', () => {
    render(<OrderCard {...base} lineCount={1} status="placed" busy {...handlers()} />);
    expect(screen.getByText('1 ligne')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accepter' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
  });
});
