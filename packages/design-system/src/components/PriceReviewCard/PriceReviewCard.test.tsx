import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PriceReviewCard } from './PriceReviewCard';

const props = {
  product: 'Tomates cœur de bœuf',
  cause: 'Réception du 15/12',
  costChange: '+8 %',
  oldPrice: 3_650_000,
  newPrice: 3_950_000,
};
describe('PriceReviewCard', () => {
  it('shows old and proposed prices and the cost change', () => {
    render(<PriceReviewCard {...props} />);
    expect(screen.getByText('Coût +8 %')).toBeInTheDocument();
    expect(screen.getByText('3,65 €')).toBeInTheDocument();
    expect(screen.getByText('3,95 €/kg')).toBeInTheDocument();
    expect(screen.getByText('Réception du 15/12')).toBeInTheDocument();
  });
  it('fires accept and ignore', async () => {
    const onAccept = vi.fn();
    const onIgnore = vi.fn();
    render(<PriceReviewCard {...props} onAccept={onAccept} onIgnore={onIgnore} />);
    await userEvent.click(screen.getByRole('button', { name: 'Accepter' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ignorer' }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onIgnore).toHaveBeenCalledTimes(1);
  });
  it('adjust opens an amount input prefilled with the proposed price', async () => {
    const onAdjust = vi.fn();
    render(<PriceReviewCard {...props} onAdjust={onAdjust} />);
    expect(screen.queryByLabelText('Nouveau prix')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ajuster' }));
    const input = screen.getByLabelText('Nouveau prix');
    expect(input).toHaveValue('3,95');
    await userEvent.clear(input);
    await userEvent.type(input, '3,90');
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
    expect(onAdjust).toHaveBeenCalledWith(3_900_000);
  });
  it('cancel closes the adjust form', async () => {
    render(<PriceReviewCard {...props} defaultAdjusting />);
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByLabelText('Nouveau prix')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajuster' })).toBeInTheDocument();
  });
  it('floor refusal: a price under minPrice is refused, shows the minimum and does not fire', async () => {
    const onAdjust = vi.fn();
    render(
      <PriceReviewCard {...props} minPrice={5_700_000} defaultAdjusting onAdjust={onAdjust} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
    expect(screen.getByText('Prix minimal : 5,70 €/kg')).toBeInTheDocument();
    expect(screen.getByLabelText('Nouveau prix')).toHaveAttribute('aria-invalid', 'true');
    expect(onAdjust).not.toHaveBeenCalled();
  });
  it('a price at or over the floor passes', async () => {
    const onAdjust = vi.fn();
    render(
      <PriceReviewCard
        {...props}
        minPrice={3_900_000}
        defaultAdjusting
        defaultAdjustValue="3,90"
        onAdjust={onAdjust}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
    expect(onAdjust).toHaveBeenCalledWith(3_900_000);
  });
  it('refused: shows the minimum, blocks accept', () => {
    render(<PriceReviewCard {...props} minPrice={5_700_000} refused />);
    expect(screen.getByRole('alert')).toHaveTextContent('Prix minimal : 5,70 €/kg');
    expect(screen.getByRole('button', { name: 'Accepter' })).toBeDisabled();
  });
  it('labels override the visible text', () => {
    render(<PriceReviewCard {...props} labels={{ accept: 'Accept', cost: 'Cost' }} />);
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(screen.getByText('Cost +8 %')).toBeInTheDocument();
  });
  it('without oldPrice shows « aucun » (or the label override)', () => {
    const rest = { ...props, oldPrice: undefined };
    const { rerender } = render(<PriceReviewCard {...rest} />);
    expect(screen.getByText('aucun')).toBeInTheDocument();
    expect(screen.queryByText('3,65 €')).toBeNull();
    rerender(<PriceReviewCard {...rest} labels={{ none: 'nouveau' }} />);
    expect(screen.getByText('nouveau')).toBeInTheDocument();
  });
  it('a long name stays on one line with its full text in title, badge on the first line', () => {
    const long =
      'Mélange de graines germées biologiques du Sud-Ouest, sachet vrac de grande taille';
    render(<PriceReviewCard {...props} product={long} />);
    const name = screen.getByText(long);
    expect(name).toHaveClass('kl-review__name');
    expect(name).toHaveAttribute('title', long);
    const header = name.parentElement!;
    expect(header.tagName).toBe('HEADER');
    // name and cost badge are the two children of one header row (styled nowrap, name truncates)
    expect(Array.from(header.children)).toEqual([name, screen.getByText('Coût +8 %')]);
    expect(screen.getByText('Coût +8 %')).toHaveClass('kl-review__cost');
    expect(screen.getByRole('article', { name: long })).toBeInTheDocument();
  });
});
