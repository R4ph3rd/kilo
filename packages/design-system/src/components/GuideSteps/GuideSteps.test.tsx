import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GuideSteps } from './GuideSteps';

const steps = [{ title: 'Installer', children: <p>Contenu</p> }, { title: 'Publier' }];

describe('GuideSteps', () => {
  it('is a named numbered list with a heading and content per step', () => {
    render(<GuideSteps label="Guide" steps={steps} />);
    const list = screen.getByRole('list', { name: 'Guide' });
    expect(list.tagName).toBe('OL');
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByRole('heading', { level: 3 })).toHaveTextContent('Installer');
    expect(within(items[0]!).getByText('Contenu')).toBeInTheDocument();
    expect(items[1]!.querySelector('.kl-guide__num')).toHaveTextContent('2');
    expect(items[1]!.querySelector('.kl-guide__body')).toBeNull();
  });
  it('takes the heading level', () => {
    render(<GuideSteps label="Guide" steps={steps} level={2} />);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
  });
});
