import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Text } from './Text';

describe('Text', () => {
  it('is a body paragraph by default', () => {
    render(<Text data-testid="t">Bonjour</Text>);
    const el = screen.getByTestId('t');
    expect(el.tagName).toBe('P');
    expect(el).toHaveClass('kl-text--body');
    expect(el).not.toHaveClass('kl-text--muted');
  });
  it('caption, muted, span', () => {
    render(
      <Text variant="caption" muted as="span" data-testid="t">
        x
      </Text>,
    );
    const el = screen.getByTestId('t');
    expect(el.tagName).toBe('SPAN');
    expect(el).toHaveClass('kl-text--caption', 'kl-text--muted');
  });
});
