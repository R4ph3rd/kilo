import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('renders the label with variant and size classes', () => {
    render(
      <Button variant="pay" size="xl" block>
        Encaisser 24,60 €
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Encaisser 24,60 €' });
    expect(b).toHaveClass('kl-btn', 'kl-btn--pay', 'kl-btn--xl', 'kl-block');
  });
  it('fires onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Valider</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('does not fire when disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Indisponible
      </Button>,
    );
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
  it('renders an icon before the label', () => {
    const { container } = render(<Button icon="printer">Imprimer</Button>);
    expect(container.querySelector('svg.kl-icon')).toBeInTheDocument();
  });
  it('is type=button by default', () => {
    render(<Button>Ok</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
  it('renders iconEnd after the label', () => {
    const { container } = render(<Button iconEnd="external">Ouvrir le design system</Button>);
    const b = screen.getByRole('button', { name: 'Ouvrir le design system' });
    expect(b.lastElementChild).toBe(container.querySelector('svg.kl-icon'));
    expect(b.firstElementChild?.tagName).toBe('SPAN');
  });
  it('supports the small size and the outlined danger variant', () => {
    render(
      <Button size="sm" variant="danger-outline">
        Supprimer
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Supprimer' })).toHaveClass(
      'kl-btn--sm',
      'kl-btn--danger-outline',
    );
  });
});
