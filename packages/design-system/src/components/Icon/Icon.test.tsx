import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Icon } from './Icon';

import { iconNames } from './icons';

describe('Icon', () => {
  it('is decorative without a label', () => {
    const { container } = render(<Icon name="search" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).not.toHaveAttribute('role');
    expect(svg).toHaveAttribute('width', '20');
  });
  it('exposes an accessible name when labelled', () => {
    render(<Icon name="pin" size={16} label="Épinglé" />);
    expect(screen.getByRole('img', { name: 'Épinglé' })).toBeInTheDocument();
  });
  it('ships the 58 icons (42 hand-off plus phone, edit, log-in, file-text, copy, trend-down, chevron-up, cart, menu, chevron-left, map-pin, upload, pin-edit, flashlight, flashlight-off and keyboard), all with markup', () => {
    expect(iconNames).toHaveLength(58);
    for (const n of iconNames) {
      const { container, unmount } = render(<Icon name={n} />);
      expect(container.querySelector('svg')?.innerHTML).not.toBe('');
      unmount();
    }
  });
});
