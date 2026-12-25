import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

// jsdom loads no stylesheet: inject the real scrim rule, which gives the scrim its pointer events
// back while Radix turns them off on the page.
beforeAll(() => {
  const css = readFileSync(resolve(import.meta.dirname, '../../styles/kilo.css'), 'utf8');
  const style = document.createElement('style');
  style.textContent = css.match(/\.kl-scrim\{[^}]*\}/)![0];
  document.head.append(style);
});

describe('Dialog', () => {
  it('is a labelled modal dialog inside a scrim', () => {
    const { container } = render(
      <Dialog title="Vendre ?" confirmLabel="Vendre">
        Texte
      </Dialog>,
    );
    const d = screen.getByRole('dialog', { name: 'Vendre ?' });
    expect(container.querySelector('.kl-scrim')).not.toHaveAttribute('style');
    expect(d).toHaveAttribute('aria-modal', 'true');
    expect(container.querySelector('.kl-scrim')).toBeInTheDocument();
  });
  it('inline renders without scrim and not modal', () => {
    const { container } = render(
      <Dialog inline title="T" confirmLabel="Ok">
        x
      </Dialog>,
    );
    expect(container.querySelector('.kl-scrim')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'false');
  });
  it('confirm and cancel fire their callbacks', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <Dialog title="T" confirmLabel="Vendre" onConfirm={onConfirm} onCancel={onCancel}>
        x
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Vendre' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('danger styles the confirm button; cancel label is configurable', () => {
    render(
      <Dialog danger title="T" confirmLabel="Détruire" cancelLabel="Garder">
        x
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'Détruire' })).toHaveClass('kl-btn--danger');
    expect(screen.getByRole('button', { name: 'Garder' })).toBeInTheDocument();
  });
  it('Escape calls onCancel', async () => {
    const onCancel = vi.fn();
    render(
      <Dialog title="T" confirmLabel="Ok" onCancel={onCancel}>
        x
      </Dialog>,
    );
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('moves focus in on open, traps Tab and returns focus on close', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Ouvrir</button>
          {open && (
            <Dialog title="T" confirmLabel="Ok" onCancel={() => setOpen(false)}>
              x
            </Dialog>
          )}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Ouvrir' });
    await userEvent.click(opener);
    const cancel = screen.getByRole('button', { name: 'Annuler' });
    const ok = screen.getByRole('button', { name: 'Ok' });
    expect(cancel).toHaveFocus();
    await userEvent.tab();
    expect(ok).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Fermer la fenêtre' })).toHaveFocus();
    await userEvent.tab();
    expect(cancel).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Fermer la fenêtre' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
  it('confirmDisabled disables confirm only; cancel still works', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <Dialog
        title="T"
        confirmLabel="OK"
        confirmDisabled
        inline
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        body
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  describe('blocking', () => {
    it('renders no buttons, aria-busy, focus on the dialog', () => {
      render(
        <Dialog blocking title="Chargement">
          x
        </Dialog>,
      );
      const d = screen.getByRole('dialog', { name: 'Chargement' });
      expect(screen.queryAllByRole('button')).toHaveLength(0);
      expect(d).toHaveAttribute('aria-busy', 'true');
      expect(d).toHaveFocus();
    });
    it('ignores Escape and Tab, scrim click does nothing', async () => {
      const onCancel = vi.fn();
      const { container } = render(
        <Dialog blocking title="Chargement" onCancel={onCancel}>
          x
        </Dialog>,
      );
      await userEvent.keyboard('{Escape}{Tab}');
      await userEvent.click(container.querySelector('.kl-scrim') as HTMLElement);
      expect(onCancel).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toHaveFocus();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    it('non-blocking dialogs are not aria-busy', () => {
      render(
        <Dialog title="T" confirmLabel="Ok">
          x
        </Dialog>,
      );
      expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-busy');
    });
  });

  describe('info', () => {
    it('renders a single focused close button and closes on click and Escape', async () => {
      const onCancel = vi.fn();
      const onConfirm = vi.fn();
      render(
        <Dialog info title="Détail du lot" onCancel={onCancel} onConfirm={onConfirm}>
          Lot 123
        </Dialog>,
      );
      // The info button plus the close cross (named « Fermer la fenêtre »).
      expect(screen.getAllByRole('button')).toHaveLength(2);
      const close = screen.getByRole('button', { name: 'Fermer' });
      expect(close).toHaveFocus();
      await userEvent.keyboard('{Escape}');
      expect(onCancel).toHaveBeenCalledTimes(1);
      await userEvent.click(close);
      expect(onCancel).toHaveBeenCalledTimes(2);
      expect(onConfirm).not.toHaveBeenCalled();
    });
    it('accepts a custom closeLabel', () => {
      render(
        <Dialog info inline title="T" closeLabel="Compris">
          x
        </Dialog>,
      );
      expect(screen.getByRole('button', { name: 'Compris' })).toBeInTheDocument();
    });
  });

  describe('scroll, scrim and close cross', () => {
    it('locks the page scroll while open and restores it on close', () => {
      document.body.style.overflow = 'auto';
      const { unmount } = render(
        <Dialog title="T" confirmLabel="Ok">
          x
        </Dialog>,
      );
      expect(document.body.style.overflow).toBe('hidden');
      unmount();
      expect(document.body.style.overflow).toBe('auto');
      document.body.style.overflow = '';
    });
    it('keeps the lock until the last of two dialogs closes', () => {
      const a = render(<Dialog title="A">x</Dialog>);
      const b = render(<Dialog title="B">x</Dialog>);
      a.unmount();
      expect(document.body.style.overflow).toBe('hidden');
      b.unmount();
      expect(document.body.style.overflow).toBe('');
    });
    it('does not lock the page for an inline dialog', () => {
      render(
        <Dialog inline title="T">
          x
        </Dialog>,
      );
      expect(document.body.style.overflow).toBe('');
    });
    it('has a scrolling body between a fixed head and fixed actions', () => {
      const { container } = render(
        <Dialog title="T" confirmLabel="Ok">
          x
        </Dialog>,
      );
      const box = container.querySelector('.kl-dialog')!;
      expect(Array.from(box.children).map((c) => c.className)).toEqual([
        'kl-dialog__head',
        'kl-dialog__body',
        'kl-dialog__actions',
      ]);
    });
    it('a click on the scrim cancels, a click inside does not', async () => {
      const onCancel = vi.fn();
      const { container } = render(
        <Dialog title="T" confirmLabel="Ok" onCancel={onCancel}>
          <p>Texte</p>
        </Dialog>,
      );
      await userEvent.click(screen.getByText('Texte'));
      expect(onCancel).not.toHaveBeenCalled();
      await userEvent.click(container.querySelector('.kl-scrim')!);
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
    it('a danger dialog ignores the scrim unless dismissOnScrim is set', async () => {
      const onCancel = vi.fn();
      const { container, rerender } = render(
        <Dialog danger title="T" confirmLabel="Ok" onCancel={onCancel}>
          x
        </Dialog>,
      );
      await userEvent.click(container.querySelector('.kl-scrim')!);
      expect(onCancel).not.toHaveBeenCalled();
      rerender(
        <Dialog danger dismissOnScrim title="T" confirmLabel="Ok" onCancel={onCancel}>
          x
        </Dialog>,
      );
      await userEvent.click(container.querySelector('.kl-scrim')!);
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
    it('dismissOnScrim false keeps a normal dialog open on scrim click', async () => {
      const onCancel = vi.fn();
      const { container } = render(
        <Dialog dismissOnScrim={false} title="T" confirmLabel="Ok" onCancel={onCancel}>
          x
        </Dialog>,
      );
      await userEvent.click(container.querySelector('.kl-scrim')!);
      expect(onCancel).not.toHaveBeenCalled();
    });
    it('the close cross cancels, can be hidden and is absent when blocking', async () => {
      const onCancel = vi.fn();
      const { rerender } = render(
        <Dialog title="T" confirmLabel="Ok" onCancel={onCancel}>
          x
        </Dialog>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Fermer la fenêtre' }));
      expect(onCancel).toHaveBeenCalledTimes(1);
      rerender(
        <Dialog closeButton={false} title="T" confirmLabel="Ok">
          x
        </Dialog>,
      );
      expect(screen.queryByRole('button', { name: 'Fermer la fenêtre' })).toBeNull();
      rerender(
        <Dialog blocking title="T">
          x
        </Dialog>,
      );
      expect(screen.queryByRole('button', { name: 'Fermer la fenêtre' })).toBeNull();
    });
    it('a blocking dialog ignores the scrim', async () => {
      const onCancel = vi.fn();
      const { container } = render(
        <Dialog blocking title="T" onCancel={onCancel}>
          x
        </Dialog>,
      );
      await userEvent.click(container.querySelector('.kl-scrim')!);
      expect(onCancel).not.toHaveBeenCalled();
    });
  });
});

describe('Dialog origin', () => {
  const rect = { left: 10, top: 10, width: 200, height: 40, right: 210, bottom: 50 } as DOMRect;
  const stubAnimate = () => {
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    return animate;
  };
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).animate;
  });
  it('renders and animates from the origin rectangle with transform and opacity only', () => {
    const animate = stubAnimate();
    render(
      <Dialog title="Ticket" confirmLabel="Ok" origin={rect}>
        x
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Ticket' })).toBeInTheDocument();
    const frames = (animate.mock.calls as unknown as [Record<string, unknown>[]][]).map(
      (c) => c[0],
    );
    const flip = frames.find((f) => f[0] && 'transform' in f[0]);
    expect(flip?.[0]).toHaveProperty('opacity', 0);
    expect(Object.keys(flip![0]!).sort()).toEqual(['opacity', 'transform']);
  });
  it('without origin nothing is animated', () => {
    const animate = stubAnimate();
    render(
      <Dialog title="Ticket" confirmLabel="Ok">
        x
      </Dialog>,
    );
    expect(animate).not.toHaveBeenCalled();
  });
  it('keeps the focus trap and Escape closes back to the origin then calls onCancel', async () => {
    const animate = stubAnimate();
    const onCancel = vi.fn();
    render(
      <Dialog title="Ticket" confirmLabel="Ok" origin={rect} onCancel={onCancel}>
        <button>Dedans</button>
      </Dialog>,
    );
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
    const before = animate.mock.calls.length;
    await userEvent.keyboard('{Escape}');
    await Promise.resolve();
    expect(animate.mock.calls.length).toBeGreaterThan(before);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('a disconnected origin element closes at once', async () => {
    stubAnimate();
    const onCancel = vi.fn();
    const gone = document.createElement('tr');
    render(
      <Dialog title="Ticket" confirmLabel="Ok" origin={gone} onCancel={onCancel}>
        x
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('size lg adds the wide modifier, md is the default', () => {
    const { rerender } = render(
      <Dialog inline title="T" confirmLabel="Ok">
        x
      </Dialog>,
    );
    expect(screen.getByRole('dialog')).not.toHaveClass('kl-dialog--lg');
    rerender(
      <Dialog inline size="lg" title="T" confirmLabel="Ok">
        x
      </Dialog>,
    );
    expect(screen.getByRole('dialog')).toHaveClass('kl-dialog--lg');
  });
  it('returns focus to the opener after switching to blocking and back', async () => {
    function Host() {
      const [state, setState] = useState<'closed' | 'ask' | 'busy'>('closed');
      return (
        <>
          <button onClick={() => setState('ask')}>Ouvrir</button>
          {state !== 'closed' && (
            <Dialog
              title="T"
              blocking={state === 'busy'}
              confirmLabel="Lancer"
              onConfirm={() => setState('busy')}
              onCancel={() => setState('closed')}
            >
              <button onClick={() => setState('closed')}>Fin</button>
            </Dialog>
          )}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Ouvrir' });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('button', { name: 'Lancer' }));
    expect(screen.getByRole('dialog')).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Fin' }));
    expect(opener).toHaveFocus();
  });
  it('a second dialog takes the focus and gives it back to the first one', async () => {
    function Host() {
      const [second, setSecond] = useState(false);
      return (
        <>
          <Dialog title="Premier" confirmLabel="Suite" onConfirm={() => setSecond(true)}>
            x
          </Dialog>
          {second && (
            <Dialog title="Second" confirmLabel="Ok" onCancel={() => setSecond(false)}>
              y
            </Dialog>
          )}
        </>
      );
    }
    render(<Host />);
    const next = screen.getByRole('button', { name: 'Suite' });
    await userEvent.click(next);
    const second = screen.getByRole('dialog', { name: 'Second' });
    expect(second).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Second' })).toBeNull();
    expect(next).toHaveFocus();
  });
  it('focuses the first body control even when another child has autoFocus', () => {
    render(
      <Dialog title="T" confirmLabel="Ok">
        <input aria-label="A" />
        <input aria-label="B" autoFocus />
      </Dialog>,
    );
    expect(screen.getByLabelText('A')).toHaveFocus();
  });
  it('Escape kept by an inner control does not close the dialog', async () => {
    const onCancel = vi.fn();
    render(
      <Dialog title="T" confirmLabel="Ok" onCancel={onCancel}>
        <input aria-label="A" onKeyDown={(e) => e.stopPropagation()} />
      </Dialog>,
    );
    await userEvent.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
  });
});
