import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProvisionalNotice } from './ProvisionalNotice';

describe('ProvisionalNotice', () => {
  it('is a note labelled by its title, with the description', () => {
    render(
      <ProvisionalNotice title="Décision provisoire">
        Ticket sans mention fiscale.
      </ProvisionalNotice>,
    );
    const note = screen.getByRole('note', { name: 'Décision provisoire' });
    expect(note).toHaveTextContent('Ticket sans mention fiscale.');
    expect(note).toHaveClass('kl-tone-amber');
    expect(note).not.toHaveAttribute('data-compact');
    expect(note.querySelector('p')).not.toBeNull();
  });
  it('renders the tag only when given', () => {
    const { rerender } = render(<ProvisionalNotice title="T">D</ProvisionalNotice>);
    expect(document.querySelector('.kl-badge')).toBeNull();
    rerender(
      <ProvisionalNotice title="T" tag="en cours de validation">
        D
      </ProvisionalNotice>,
    );
    expect(screen.getByRole('note')).toHaveTextContent('en cours de validation');
    expect(document.querySelector('.kl-badge')).toHaveClass('kl-tone-amber');
  });
  it('compact form is one inline line without a paragraph', () => {
    render(
      <ProvisionalNotice compact title="T" tag="x">
        D
      </ProvisionalNotice>,
    );
    const note = screen.getByRole('note', { name: 'T' });
    expect(note).toHaveAttribute('data-compact', 'true');
    expect(note).toHaveClass('kl-provisional--compact');
    expect(note.querySelector('p')).toBeNull();
    expect(note).toHaveTextContent('Dx');
  });
  it('gives distinct label ids to several notices and forwards className, id, testid', () => {
    render(
      <>
        <ProvisionalNotice title="A" id="a" className="extra" data-testid="n1">
          1
        </ProvisionalNotice>
        <ProvisionalNotice title="B">2</ProvisionalNotice>
      </>,
    );
    expect(screen.getByRole('note', { name: 'A' })).toHaveClass('extra');
    expect(screen.getByTestId('n1')).toHaveAttribute('id', 'a');
    expect(screen.getByRole('note', { name: 'B' })).toBeInTheDocument();
  });
});
