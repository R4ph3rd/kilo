import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TicketLine } from './TicketLine';

describe('TicketLine', () => {
  it('renders the line with no button and no trash icon', () => {
    render(<TicketLine name="Lentilles vertes" detail="0,742 kg × 6,30 €/kg" total={4_670_000} />);
    expect(screen.getByText('4,67 €')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('voided: struck line, badge, no remove button', () => {
    const { container } = render(
      <TicketLine name="Œufs x6" detail="1 × 3,20 €" total={3_200_000} voided />,
    );
    expect(container.firstChild).toHaveClass('is-void');
    expect(screen.getByText('Annulée')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('cancelled line is excluded from the panel total (see TicketPanel) and keeps its amount visible', () => {
    render(<TicketLine name="Œufs x6" detail="1 × 3,20 €" total={3_200_000} voided />);
    expect(screen.getByText('3,20 €')).toBeInTheDocument();
  });
  it('shows the line discount', () => {
    render(<TicketLine name="Riz" detail="1 × 4,00 €" total={3_500_000} discount={500_000} />);
    expect(screen.getByText('Remise −0,50 €')).toBeInTheDocument();
  });
  it('hides a discount that rounds to 0,00 €', () => {
    render(<TicketLine name="Riz" detail="1 × 4,00 €" total={4_000_000} discount={4_999} />);
    expect(screen.queryByText(/Remise/)).not.toBeInTheDocument();
  });
  it('bulk line: tare, net weight and origin are shown exactly as given', () => {
    render(
      <TicketLine
        name="Lentilles vertes"
        detail="0,742 kg × 6,30 €/kg"
        total={4_670_000}
        tare="0,412"
        net="0,742"
        origin="France"
      />,
    );
    expect(screen.getByText('Tare 0,412 kg · Net 0,742 kg · Origine : France')).toBeInTheDocument();
  });
  it('a tare of 0,000 is still shown (a weight is a fact, not an absence)', () => {
    render(<TicketLine name="P" detail="d" total={1_000_000} tare="0,000" net="1,000" />);
    expect(screen.getByText('Tare 0,000 kg · Net 1,000 kg')).toBeInTheDocument();
  });
  it('marker: amber badge with icon, hidden on a cancelled line', () => {
    const base = { name: 'Lentilles', detail: '1 × 2,00 €', total: 2_000_000 };
    const { rerender } = render(<TicketLine {...base} marker="Contrôle de stock" />);
    const m = screen.getByText('Contrôle de stock');
    expect(m).toHaveClass('kl-badge', 'kl-tone-amber');
    expect(m.querySelector('svg')).not.toBeNull();
    rerender(<TicketLine {...base} marker="Contrôle de stock" voided />);
    expect(screen.queryByText('Contrôle de stock')).not.toBeInTheDocument();
  });
  it('no marker by default', () => {
    render(<TicketLine name="A" detail="d" total={1_000_000} />);
    expect(document.querySelector('.kl-line__marker')).toBeNull();
  });
});

describe('TicketLine quantity', () => {
  it('shows a prominent quantity pill when given, none otherwise', () => {
    const { rerender } = render(
      <TicketLine name="Pommes" detail="2,10 €/pièce" total={6_300_000} quantity="×3" />,
    );
    expect(screen.getByTestId('line-qty')).toHaveTextContent('×3');
    rerender(<TicketLine name="Pommes" detail="x" total={6_300_000} />);
    expect(screen.queryByTestId('line-qty')).toBeNull();
  });
});

describe('TicketLine compact', () => {
  it('shows only the name, quantity and total: no detail, no tare/net/origin', () => {
    render(
      <TicketLine
        compact
        name="Abricots"
        detail="3,000 kg × 12,00 €/kg"
        tare="0,000"
        net="3,000"
        origin="Italie"
        quantity="3,000 kg"
        total={36_000_000}
      />,
    );
    expect(screen.getByText('Abricots')).toBeInTheDocument();
    expect(screen.getByTestId('line-qty')).toHaveTextContent('3,000 kg');
    expect(screen.getByText('36,00 €')).toBeInTheDocument();
    expect(screen.queryByText(/12,00/)).toBeNull();
    expect(screen.queryByText(/Tare/)).toBeNull();
  });
  it('detail is optional', () => {
    render(<TicketLine name="Riz" total={1_000_000} />);
    expect(document.querySelector('small')).toBeNull();
  });
});

/** Pointer events carry clientX/clientY in jsdom only as MouseEvents of the pointer type. */
function pointer(el: Element, type: string, x: number, y = 0) {
  act(() => {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
  });
}
function drag(el: Element, from: number, to: number, y = 0) {
  pointer(el, 'pointerdown', from);
  pointer(el, 'pointermove', (from + to) / 2, y);
  pointer(el, 'pointermove', to, y);
  pointer(el, 'pointerup', to, y);
}

describe('TicketLine swipe actions', () => {
  const setup = (extra = {}) => {
    const onDiscount = vi.fn();
    const onRemove = vi.fn();
    const onOpenChange = vi.fn();
    const utils = render(
      <TicketLine
        name="Riz"
        total={1_000_000}
        actions={{ onDiscount, onRemove }}
        onOpenChange={onOpenChange}
        {...extra}
      />,
    );
    return {
      onDiscount,
      onRemove,
      onOpenChange,
      fg: screen.getByRole('group', { name: 'Riz' }),
      ...utils,
    };
  };
  it('has no swipe wrapper without actions, and none on a cancelled line', () => {
    const { container, rerender } = render(<TicketLine name="Riz" total={1_000_000} />);
    expect(container.querySelector('.kl-swipe')).toBeNull();
    rerender(<TicketLine name="Riz" total={1_000_000} voided actions={{ onRemove: () => {} }} />);
    expect(container.querySelector('.kl-swipe')).toBeNull();
  });
  it('actions are labelled in French by default and overridable', () => {
    const { unmount } = setup();
    expect(screen.getByRole('button', { name: 'Remise : Riz', hidden: true })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Supprimer : Riz', hidden: true }),
    ).toBeInTheDocument();
    unmount();
    setup({ labels: { discount: 'Discount', remove: 'Delete' } });
    expect(screen.getByRole('button', { name: 'Delete : Riz', hidden: true })).toBeInTheDocument();
  });
  it('a drag past the threshold opens the actions and a short drag does not', () => {
    const { fg, container, onOpenChange } = setup();
    drag(fg, 300, 280); // 20 px, under half of the reveal width
    expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-open');
    expect(onOpenChange).not.toHaveBeenCalled();
    drag(fg, 300, 150);
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(container.querySelector('.kl-swipe')).toHaveClass('is-open');
  });
  it('shows the bubbles progressively while dragging, with the line following the pointer', () => {
    const { fg, container } = setup();
    const wrap = container.querySelector('.kl-swipe') as HTMLElement;
    pointer(fg, 'pointerdown', 300);
    pointer(fg, 'pointermove', 270);
    pointer(fg, 'pointermove', 234); // 66 px of 132
    expect(wrap).toHaveClass('is-dragging');
    expect(wrap.style.getPropertyValue('--kl-swipe-x')).toBe('-66px');
    expect(wrap.style.getPropertyValue('--kl-swipe-p')).toBe('0.5');
    pointer(fg, 'pointerup', 234);
    expect(wrap).not.toHaveClass('is-dragging');
    expect(wrap.style.getPropertyValue('--kl-swipe-x')).toBe('');
  });
  it('a mostly vertical gesture is left to the scroll', () => {
    const { fg, onOpenChange, container } = setup();
    drag(fg, 300, 150, 200);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-dragging');
  });
  it('a right swipe closes an open line, and tapping the line closes it', async () => {
    const { fg, container } = setup();
    drag(fg, 300, 150);
    drag(fg, 150, 300);
    expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-open');
    drag(fg, 300, 150);
    await userEvent.click(fg);
    expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-open');
  });
  it('the click that ends a drag does not close the line that just opened', async () => {
    const { fg, container } = setup();
    drag(fg, 300, 150);
    fireEvent.click(fg);
    expect(container.querySelector('.kl-swipe')).toHaveClass('is-open');
  });
  it('Remise and Supprimer fire their handler and close the line', async () => {
    const { fg, onDiscount, onRemove, container } = setup();
    drag(fg, 300, 150);
    await userEvent.click(screen.getByRole('button', { name: 'Remise : Riz' }));
    expect(onDiscount).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-open');
    drag(fg, 300, 150);
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer : Riz' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
  it('keyboard: ArrowLeft opens, Escape closes, ArrowRight closes', async () => {
    const { fg, container } = setup();
    const wrap = container.querySelector('.kl-swipe');
    // Opening moves the focus to the first button one frame later: wait for it before going on.
    const focusMoved = () =>
      waitFor(() => expect(screen.getByRole('button', { name: 'Remise : Riz' })).toHaveFocus());
    await userEvent.tab();
    expect(fg).toHaveFocus();
    expect(fg).toHaveAccessibleDescription(/Flèche gauche/);
    await userEvent.keyboard('{ArrowLeft}');
    expect(wrap).toHaveClass('is-open');
    await focusMoved();
    await userEvent.keyboard('{Escape}');
    expect(wrap).not.toHaveClass('is-open');
    expect(fg).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(wrap).toHaveClass('is-open');
    await focusMoved();
    act(() => fg.focus());
    await userEvent.keyboard('{ArrowRight}');
    expect(wrap).not.toHaveClass('is-open');
  });
  it.each(['Remise : Riz', 'Supprimer : Riz'])(
    'keyboard: ArrowRight from the « %s » button closes and returns to the line',
    async (name) => {
      const { fg, container, onDiscount, onRemove } = setup();
      await userEvent.tab();
      await userEvent.keyboard('{ArrowLeft}');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Remise : Riz' })).toHaveFocus(),
      );
      act(() => screen.getByRole('button', { name }).focus());
      await userEvent.keyboard('{ArrowRight}');
      expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-open');
      expect(fg).toHaveFocus();
      expect(onDiscount).not.toHaveBeenCalled();
      expect(onRemove).not.toHaveBeenCalled();
    },
  );
  it.each(['{Escape}', '{ArrowRight}'])(
    'keyboard: %s before the focus has moved closes, and the late frame does not steal it',
    async (key) => {
      const frames: FrameRequestCallback[] = [];
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
      try {
        const { fg, container } = setup();
        await userEvent.tab();
        await userEvent.keyboard('{ArrowLeft}');
        await userEvent.keyboard(key);
        expect(frames).toHaveLength(1);
        act(() => frames.forEach((cb) => cb(0)));
        expect(container.querySelector('.kl-swipe')).not.toHaveClass('is-open');
        expect(fg).toHaveFocus();
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );
  it('closed actions are out of the tab order, open ones are reachable', async () => {
    const { fg } = setup();
    expect(screen.getByRole('button', { name: 'Remise : Riz', hidden: true })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    await userEvent.tab();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Remise : Riz' })).toHaveAttribute('tabindex', '0');
    expect(fg).toBeInTheDocument();
  });
  it('controlled: open prop drives the state, a press outside asks to close', () => {
    const onOpenChange = vi.fn();
    const { container } = render(
      <>
        <TicketLine
          name="Riz"
          total={1}
          actions={{ onRemove: () => {} }}
          open
          onOpenChange={onOpenChange}
        />
        <p>ailleurs</p>
      </>,
    );
    expect(container.querySelector('.kl-swipe')).toHaveClass('is-open');
    pointer(screen.getByText('ailleurs'), 'pointerdown', 5);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
  it('only one line is open when the parent holds the state (see TicketPanel)', () => {
    const a = vi.fn();
    render(
      <>
        <TicketLine name="A" total={1} actions={{ onRemove: () => {} }} open onOpenChange={a} />
        <TicketLine name="B" total={1} actions={{ onRemove: () => {} }} />
      </>,
    );
    pointer(screen.getByRole('group', { name: 'B' }), 'pointerdown', 5);
    expect(a).toHaveBeenCalledWith(false);
  });
});

describe('TicketLine swipe styles', () => {
  it('keeps the bubbles inside the panel: the swipe and its actions clip, the lines never scroll sideways', () => {
    expect(css).toMatch(/\.kl-swipe\{[^}]*overflow:clip;contain:paint/);
    expect(css).toMatch(/\.kl-swipe__actions\{[^}]*overflow:clip\}/);
    expect(css).toMatch(/\.kl-ticket__lines\{[^}]*overflow-x:hidden/);
  });
  const css = readFileSync(resolve(import.meta.dirname, '../../styles/kilo.css'), 'utf8');
  it('uses transforms with pan-y so vertical scroll stays native', () => {
    expect(css).toMatch(/\.kl-swipe__fg\{[^}]*touch-action:pan-y[^}]*transform:translateX/);
  });
  it('bubbles stretch and bounce, and reduced motion removes the animation and transitions', () => {
    expect(css).toMatch(/@keyframes kl-bubble\{[^@]*scale\(1\.3,\.8\)/);
    expect(css).toMatch(
      /prefers-reduced-motion:reduce\)\{\.kl-swipe__fg,\.kl-swipe__btn\{transition:none!important\}\.kl-swipe\.is-open \.kl-swipe__btn\{animation:none/,
    );
  });
});
