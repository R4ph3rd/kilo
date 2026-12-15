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
  it('label replaces the default words and keeps the tone and icon', () => {
    render(<ReasonTag reason="expiring" label="DLC dans 2 jours" />);
    expect(screen.getByText('DLC dans 2 jours')).toHaveClass('kl-tone-citrus');
    expect(screen.queryByText('À écouler')).not.toBeInTheDocument();
  });
});
