import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductDetail } from './ProductDetail';

describe('ProductDetail', () => {
  it('renders media first, then the information', () => {
    const { container } = render(
      <ProductDetail media={<p>Photo</p>} data-testid="d">
        <h1>Pommes</h1>
      </ProductDetail>,
    );
    const kids = Array.from(container.querySelector('.kl-pdetail__main')?.children ?? []);
    expect(kids[0]).toHaveClass('kl-pdetail__sticky');
    expect(kids[1]).toHaveClass('kl-pdetail__info');
    expect(screen.getByText('Photo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pommes' })).toBeInTheDocument();
  });
  it('aside sits with the media, footer spans below', () => {
    const { container } = render(
      <ProductDetail media={<p>m</p>} aside={<p>Retrait</p>} footer={<p>Voir aussi</p>}>
        x
      </ProductDetail>,
    );
    expect(container.querySelector('.kl-pdetail__sticky')).toHaveTextContent('Retrait');
    expect(container.querySelector('.kl-pdetail__footer')).toHaveTextContent('Voir aussi');
  });
  it('without aside and footer they are absent', () => {
    const { container } = render(<ProductDetail media="m">x</ProductDetail>);
    expect(container.querySelector('.kl-pdetail__aside')).toBeNull();
    expect(container.querySelector('.kl-pdetail__footer')).toBeNull();
  });
});
