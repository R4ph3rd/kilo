import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CartDrawer } from './CartDrawer';

describe('CartDrawer', () => {
  it('renders nothing when closed', () => {
    render(
      <CartDrawer open={false} title="Votre panier" onClose={() => {}}>
        x
      </CartDrawer>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('is a named modal dialog with body and pinned footer', () => {
    render(
      <CartDrawer open title="Votre panier" onClose={() => {}} footer={<p>Pied</p>}>
        <p>Lignes</p>
      </CartDrawer>,
    );
    const d = screen.getByRole('dialog', { name: 'Votre panier' });
    expect(d).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Lignes')).toBeInTheDocument();
    expect(screen.getByText('Pied')).toBeInTheDocument();
  });
  it('focuses the close button on open and traps Tab', () => {
    render(
      <CartDrawer open title="T" onClose={() => {}}>
        <a href="#/x">lien</a>
      </CartDrawer>,
    );
    const close = screen.getByRole('button', { name: 'Fermer le panier' });
    expect(close).toHaveFocus();
    const link = screen.getByRole('link', { name: 'lien' });
    link.focus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });
    expect(link).toHaveFocus();
  });
  it('Escape, the close button and the scrim close it', () => {
    const onClose = vi.fn();
    const { container } = render(
      <CartDrawer open title="T" onClose={onClose}>
        x
      </CartDrawer>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le panier' }));
    fireEvent.mouseDown(container.querySelector('.kl-drawer-scrim') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
  it('a click inside the panel does not close it', () => {
    const onClose = vi.fn();
    render(
      <CartDrawer open title="T" onClose={onClose}>
        <p>in</p>
      </CartDrawer>,
    );
    fireEvent.mouseDown(screen.getByText('in'));
    expect(onClose).not.toHaveBeenCalled();
  });
  it('full screen on phones and inline variants', () => {
    render(
      <CartDrawer open inline fullScreenOnMobile title="T" onClose={() => {}} data-testid="d">
        x
      </CartDrawer>,
    );
    expect(screen.getByTestId('d')).toHaveClass('kl-drawer--full', 'kl-drawer--inline');
    expect(screen.getByTestId('d')).toHaveAttribute('aria-modal', 'false');
  });
  it('gives focus back to the opener on close and locks the page scroll', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Panier</button>
          <CartDrawer open={open} title="T" onClose={() => setOpen(false)}>
            x
          </CartDrawer>
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Panier' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('button', { name: 'Fermer le panier' })).toHaveFocus();
    expect(document.body).toHaveAttribute('data-scroll-locked');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(opener).toHaveFocus());
    expect(document.body).not.toHaveAttribute('data-scroll-locked');
  });
});
