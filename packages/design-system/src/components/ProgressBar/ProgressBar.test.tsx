import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('determinate exposes value, max and name', () => {
    render(<ProgressBar label="Chargement" value={30} max={120} />);
    const bar = screen.getByRole('progressbar', { name: 'Chargement' });
    expect(bar).toHaveAttribute('aria-valuenow', '30');
    expect(bar).toHaveAttribute('aria-valuemax', '120');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
  });
  it('clamps out-of-range values', () => {
    render(<ProgressBar label="x" value={500} max={100} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
  it('indeterminate has no aria-valuenow', () => {
    const { container } = render(<ProgressBar label="Patientez" />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(container.firstChild).toHaveClass('kl-progress--indeterminate');
  });
  it('shows the percentage on request', () => {
    render(<ProgressBar label="x" value={1} max={4} showValue />);
    expect(screen.getByText('25 %')).toBeInTheDocument();
  });
});
