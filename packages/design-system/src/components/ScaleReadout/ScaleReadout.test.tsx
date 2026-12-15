import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ScaleReadout } from './ScaleReadout';

describe('ScaleReadout', () => {
  it('shows the weight untouched, price per kilo and total', () => {
    render(
      <ScaleReadout
        product="Lentilles vertes"
        weight="0,742"
        pricePerKg={6_300_000}
        total={4_670_000}
      />,
    );
    expect(screen.getByRole('region', { name: 'Balance' })).toBeInTheDocument();
    expect(screen.getByText(/0,742/, { selector: 'output' })).toBeInTheDocument();
    expect(screen.getByText('Poids stable')).toBeInTheDocument();
    expect(screen.getByText('4,67 €')).toBeInTheDocument();
    expect(screen.getByText('0,000 kg')).toBeInTheDocument();
  });
  it('adds to ticket when stable', async () => {
    const onAdd = vi.fn();
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        onAdd={onAdd}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter au ticket' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
  it('unstable: add is disabled and total hidden', () => {
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        stable={false}
        tare="0,412"
      />,
    );
    expect(screen.getByRole('button', { name: 'Ajouter au ticket' })).toBeDisabled();
    expect(screen.getByText('En cours de pesée')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('0,412 kg')).toBeInTheDocument();
  });
});
