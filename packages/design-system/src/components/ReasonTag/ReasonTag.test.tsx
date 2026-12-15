import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReasonTag } from './ReasonTag';

describe('ReasonTag', () => {
  it.each([
    ['top', 'Top ventes', 'kl-tone-blush'],
    ['new', 'Nouvel arrivage', 'kl-tone-leaf'],
    ['expiring', 'À écouler', 'kl-tone-citrus'],
  ] as const)('%s', (reason, text, cls) => {
    render(<ReasonTag reason={reason} />);
    expect(screen.getByText(text)).toHaveClass(cls);
  });
});
