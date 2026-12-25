import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OrderDetail, type OrderDetailLine } from './OrderDetail';

const lines: OrderDetailLine[] = [
  { id: 'a', name: 'Lentilles', quantity: '500 g à peser', estimated: true, total: 3_000_000 },
  { id: 'b', name: 'Savon', quantity: '1 pièce', total: 1_200_000, unavailable: true },
];
const text = (el: Element | null) => el?.textContent?.replace(/[\u00a0\u202f]/g, ' ');

describe('OrderDetail', () => {
  it('contact with call link, per line switch and unavailable state', async () => {
    const onToggle = vi.fn();
    const { container } = render(
      <OrderDetail
        status="accepted"
        slot="10:30"
        lines={lines}
        total={3_000_000}
        contact={{ name: 'Camille D.', phone: '06 00 00 00 00', phoneHref: 'tel:0600000000' }}
        onToggleUnavailable={onToggle}
      />,
    );
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:0600000000');
    expect(screen.getByText('Non servi')).toBeInTheDocument();
    expect(text(container.querySelector('output'))).toBe('≈ 3,00 €');
    const switches = screen.getAllByRole('switch', { name: 'Indisponible' });
    expect(switches[0]).toHaveAttribute('aria-checked', 'false');
    expect(switches[1]).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('group', { name: 'Lentilles' })).toContainElement(switches[0]!);
    await userEvent.click(switches[0]!);
    expect(onToggle).toHaveBeenCalledWith('a', true);
  });
  it('read only without toggle handler; notice when contact is unreachable', () => {
    render(
      <OrderDetail
        status="ready"
        slot="10:30"
        lines={lines}
        total={3_000_000}
        contactNotice="Coordonnées indisponibles hors ligne"
      />,
    );
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Coordonnées indisponibles hors ligne')).toBeInTheDocument();
  });
  it('disabled switch with its hint as a caption', async () => {
    const onToggle = vi.fn();
    render(
      <OrderDetail
        status="accepted"
        slot="10:30"
        lines={[
          { ...lines[1]!, toggleDisabled: true, toggleHint: 'Déjà signalé au client' },
          lines[0]!,
        ]}
        total={3_000_000}
        onToggleUnavailable={onToggle}
      />,
    );
    const [locked, free] = screen.getAllByRole('switch', { name: 'Indisponible' });
    expect(locked).toBeDisabled();
    expect(free).toBeEnabled();
    expect(screen.getByRole('group', { name: 'Savon' })).toHaveAccessibleDescription(
      'Déjà signalé au client',
    );
    expect(screen.getByRole('group', { name: 'Lentilles' })).not.toHaveAttribute(
      'aria-describedby',
    );
    await userEvent.click(locked!);
    expect(onToggle).not.toHaveBeenCalled();
  });
});
