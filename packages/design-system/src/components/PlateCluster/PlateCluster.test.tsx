import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlateCluster } from './PlateCluster';

const plates = [
  { src: '/a.jpg', alt: 'Pommes', category: 'fruits' as const },
  { src: '/b.jpg', alt: 'Citrons', category: 'fruits' as const },
  { alt: 'Lentilles', category: 'vrac-sale' as const },
  { src: '/d.jpg', alt: 'Noix' },
  { src: '/e.jpg', alt: 'Cinquième' },
];

describe('PlateCluster', () => {
  it('shows at most four plates, photo first, eager by default', () => {
    const { container } = render(<PlateCluster plates={plates} />);
    expect(container.querySelectorAll('.kl-plate')).toHaveLength(4);
    expect(container.firstChild).toHaveClass('kl-plates--n4');
    expect(screen.getByRole('img', { name: 'Pommes' })).toHaveAttribute('loading', 'eager');
    expect(screen.queryByRole('img', { name: 'Cinquième' })).toBeNull();
  });
  it('shows the plate tint only (no illustration) for a plate without picture', () => {
    const { container } = render(<PlateCluster plates={plates} />);
    expect(container.querySelector('.kl-plate--3 svg')).toBeNull();
    expect(container.querySelector('.kl-plate--3 img')).toBeNull();
    expect(container.querySelector('.kl-plate--3 .kl-pimg--cat-vrac-sale')).toBeInTheDocument();
  });
  it('contains the cut-outs on the plate instead of cropping them', () => {
    const { container } = render(<PlateCluster plates={plates} />);
    expect(container.querySelector('.kl-plate--1 .kl-pimg')).toHaveClass('kl-pimg--contain');
  });
  it('drops to the tint when a picture fails', () => {
    const { container } = render(<PlateCluster plates={plates.slice(0, 2)} />);
    fireEvent.error(screen.getByRole('img', { name: 'Pommes' }));
    expect(container.querySelector('.kl-plate--1 svg')).toBeNull();
    expect(container.querySelector('.kl-plate--1 img')).toBeNull();
    expect(container.firstChild).toHaveClass('kl-plates--n2');
  });
  it('can be lazy', () => {
    render(<PlateCluster plates={plates.slice(0, 2)} eager={false} />);
    expect(screen.getByRole('img', { name: 'Pommes' })).toHaveAttribute('loading', 'lazy');
  });
});
