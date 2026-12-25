import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OrderStatusTimeline } from './OrderStatusTimeline';

const current = () => document.querySelector('[aria-current="step"]');

describe('OrderStatusTimeline', () => {
  it.each([
    ['placed', 'Commande passée'],
    ['accepted', 'Acceptée par la boutique'],
    ['ready', 'Prête à retirer'],
    ['collected', 'Retirée'],
  ] as const)('%s: highlights the current step', (status, label) => {
    render(
      <OrderStatusTimeline orderNumber="K-4821" status={status} times={{ placed: '10:02' }} />,
    );
    expect(screen.getByText('K-4821')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(current()).toHaveTextContent(label);
    expect(current()).toHaveTextContent('étape en cours');
    expect(screen.getByText('10:02')).toBeInTheDocument();
  });
  it('cancelled: ends the flow, keeping the accepted step if reached', () => {
    const { rerender } = render(<OrderStatusTimeline orderNumber="K-1" status="cancelled" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(current()).toHaveTextContent('Annulée');
    rerender(
      <OrderStatusTimeline
        orderNumber="K-1"
        status="cancelled"
        times={{ accepted: '10:05' }}
        detail="Annulée par la boutique."
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Annulée par la boutique.')).toBeInTheDocument();
  });
});
