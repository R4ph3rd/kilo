import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Banner } from './Banner';

describe('Banner', () => {
  it('uses role status except for danger which is an alert', () => {
    const { rerender } = render(
      <Banner tone="success" title="Réception enregistrée">
        20 lots
      </Banner>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Réception enregistrée');
    expect(screen.getByRole('status')).toHaveClass('kl-tone-leaf');
    rerender(<Banner tone="danger" title="Prix sous la marge plancher" />);
    expect(screen.getByRole('alert')).toHaveClass('kl-tone-danger');
  });
  it('maps warning to amber and renders the action', () => {
    render(<Banner tone="warning" title="T" action={<button type="button">Vendre</button>} />);
    expect(screen.getByRole('status')).toHaveClass('kl-tone-amber');
    expect(screen.getByRole('button', { name: 'Vendre' })).toBeInTheDocument();
  });
});
