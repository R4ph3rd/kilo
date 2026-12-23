import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SectionIntro } from './SectionIntro';

describe('SectionIntro', () => {
  it('renders the headline as h2 with the lead', () => {
    render(<SectionIntro headline="Quelle que soit votre semaine" lead="On a de quoi." />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Quelle que soit');
    expect(screen.getByText('On a de quoi.')).toBeInTheDocument();
  });
  it('supports eyebrow and h3, and omits the lead when absent', () => {
    const { container } = render(<SectionIntro headline="x" eyebrow="Notre histoire" level={3} />);
    expect(screen.getByText('Notre histoire')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(container.querySelector('.kl-intro__lead')).toBeNull();
  });
});
