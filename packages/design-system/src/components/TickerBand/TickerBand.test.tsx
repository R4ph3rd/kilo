import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TickerBand } from './TickerBand';

describe('TickerBand', () => {
  it('exposes one accessible text and hides every scrolling copy', () => {
    const { container } = render(<TickerBand items={['Vrac', 'Local', 'De saison']} />);
    expect(screen.getByText('Vrac, Local, De saison')).toHaveClass('kl-sr');
    const track = container.querySelector('.kl-ticker__track');
    expect(track).toHaveAttribute('aria-hidden', 'true');
    expect(track?.querySelectorAll('.kl-ticker__half')).toHaveLength(2);
  });
  it('repeats the words to fill each half of the loop', () => {
    const { container } = render(<TickerBand items={['A', 'B']} repeat={3} />);
    expect(
      container.querySelectorAll('.kl-ticker__half:first-child .kl-ticker__item'),
    ).toHaveLength(6);
  });
  it('has speed and tone variants', () => {
    const { container } = render(<TickerBand items={['A']} speed="fast" tone="hero" />);
    expect(container.firstChild).toHaveClass('kl-ticker--fast', 'kl-ticker--hero');
  });
  it('defaults to a normal ink band', () => {
    const { container } = render(<TickerBand items={['A']} />);
    expect(container.firstChild).toHaveClass('kl-ticker--normal', 'kl-ticker--ink');
  });
});
