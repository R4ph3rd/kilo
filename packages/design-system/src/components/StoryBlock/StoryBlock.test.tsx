import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StoryBlock } from './StoryBlock';

describe('StoryBlock', () => {
  it('renders media, headline and text, media on the left by default', () => {
    const { container } = render(
      <StoryBlock media={<i data-testid="m" />} headline="Le vrac">
        <p>Texte</p>
      </StoryBlock>,
    );
    expect(screen.getByTestId('m')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Le vrac' })).toBeInTheDocument();
    expect(screen.getByText('Texte')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('kl-story--left');
  });
  it('mirrors with side right and supports h3', () => {
    const { container } = render(<StoryBlock media={<i />} headline="x" side="right" level={3} />);
    expect(container.firstChild).toHaveClass('kl-story--right');
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
  });
  it('shows the big stat with its label', () => {
    render(<StoryBlock media={<i />} headline="x" stat={{ value: '70 %', label: 'en vrac' }} />);
    expect(screen.getByText('70 %')).toHaveClass('kl-story__value');
    expect(screen.getByText('en vrac')).toBeInTheDocument();
  });
  it('has no stat block without stat', () => {
    const { container } = render(<StoryBlock media={<i />} headline="x" />);
    expect(container.querySelector('.kl-story__stat')).toBeNull();
  });
});
