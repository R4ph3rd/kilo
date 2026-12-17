import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QrCode } from './QrCode';

describe('QrCode', () => {
  it('uses the given accessible label and passthrough props', () => {
    render(<QrCode value="secret" label="Code de jumelage" data-testid="qr" className="x" />);
    const svg = screen.getByRole('img', { name: 'Code de jumelage' });
    expect(svg).toHaveAttribute('data-testid', 'qr');
    expect(svg).toHaveClass('kl-qr', 'x');
  });
  it('renders an svg named after its value', () => {
    render(<QrCode value="BAC-007" />);
    const svg = screen.getByRole('img', { name: 'QR BAC-007' });
    expect(svg).toHaveAttribute('width', '72');
    expect(svg.querySelector('path')?.getAttribute('d')).toMatch(/^M\d+ \d+h1v1h-1z/);
  });
  it('honours size and is deterministic', () => {
    const a = render(<QrCode value="BAC-007" size={96} />);
    const d1 = a.container.querySelector('path')?.getAttribute('d');
    a.unmount();
    const b = render(<QrCode value="BAC-007" size={96} />);
    expect(b.container.querySelector('svg')).toHaveAttribute('height', '96');
    expect(b.container.querySelector('path')?.getAttribute('d')).toBe(d1);
  });
  it('different values give different codes', () => {
    const a = render(<QrCode value="BAC-007" />);
    const d1 = a.container.querySelector('path')?.getAttribute('d');
    a.unmount();
    const b = render(<QrCode value="BAC-008" />);
    expect(b.container.querySelector('path')?.getAttribute('d')).not.toBe(d1);
  });
});
