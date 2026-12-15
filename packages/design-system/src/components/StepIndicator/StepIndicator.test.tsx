import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StepIndicator } from './StepIndicator';

describe('StepIndicator', () => {
  it('marks done, current and upcoming steps', () => {
    render(<StepIndicator steps={['Fournisseur', 'Scan des colis', 'Validation']} current={1} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveClass('is-done');
    expect(items[1]).toHaveClass('is-current');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[2]).not.toHaveClass('is-done', 'is-current');
    expect(items[2]).toHaveTextContent('3Validation');
  });
});
