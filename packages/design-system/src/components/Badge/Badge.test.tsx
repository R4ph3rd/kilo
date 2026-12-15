import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from './Badge';

describe('Badge', () => {
  it('renders neutral by default', () => {
    render(<Badge>12/01/2027</Badge>);
    expect(screen.getByText('12/01/2027')).toHaveClass('kl-badge', 'kl-tone-neutral');
  });
  it.each(['leaf', 'blush', 'lilac', 'citrus', 'amber', 'info', 'danger'] as const)(
    'tone %s',
    (tone) => {
      render(<Badge tone={tone}>x</Badge>);
      expect(screen.getByText('x')).toHaveClass('kl-tone-' + tone);
    },
  );
  it('renders an icon', () => {
    const { container } = render(<Badge icon="alert">Stock bas</Badge>);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
