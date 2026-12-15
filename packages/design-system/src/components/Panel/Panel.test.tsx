import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Panel } from './Panel';

describe('Panel', () => {
  it('renders an optional heading and children', () => {
    render(<Panel title="Zone épinglée">contenu</Panel>);
    expect(screen.getByRole('heading', { name: 'Zone épinglée' })).toHaveClass('heading');
    expect(screen.getByText('contenu')).toBeInTheDocument();
  });
  it('tone and raised modifiers, padding token', () => {
    render(
      <Panel data-testid="p" tone="sunken" raised padding={6}>
        x
      </Panel>,
    );
    const el = screen.getByTestId('p');
    expect(el).toHaveClass('kl-panel', 'kl-panel--sunken', 'kl-panel--raised');
    expect(el.style.getPropertyValue('--kl-pad')).toBe('var(--space-6)');
  });
  it('has no heading without title', () => {
    render(<Panel>x</Panel>);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});
