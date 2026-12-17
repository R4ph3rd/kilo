import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Container } from './Container';

describe('Container', () => {
  it('wraps children in the centred column', () => {
    render(
      <Container gap={8} data-testid="c">
        hello
      </Container>,
    );
    expect(screen.getByTestId('c')).toHaveClass('kl-container', 'kl-container--gap-8');
    expect(screen.getByText('hello')).toBeInTheDocument();
  });
  it('has no gap class by default', () => {
    render(<Container data-testid="c">x</Container>);
    expect(screen.getByTestId('c').className).toBe('kl-container');
  });
});
