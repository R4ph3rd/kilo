import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SlotPicker, type PickupDayOption } from './SlotPicker';

const days: PickupDayOption[] = [
  {
    id: 'd0',
    label: 'lun. 28/12',
    disabled: true,
    slots: [],
  },
  {
    id: 'd1',
    label: 'mar. 29/12',
    slots: [
      { id: 'a', label: '10:00', disabled: true },
      { id: 'b', label: '10:30' },
      { id: 'c', label: '11:00' },
    ],
  },
  { id: 'd2', label: 'mer. 30/12', slots: [{ id: 'd', label: '09:00', disabled: true }] },
];

function Controlled({ onPick }: { onPick: (id: string) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <SlotPicker
      days={days}
      value={value}
      onChange={(id) => {
        setValue(id);
        onPick(id);
      }}
    />
  );
}

const slots = () => screen.getByRole('radiogroup', { name: 'Heure de retrait' });

describe('SlotPicker', () => {
  it('opens on the first open day; disabled and selected states', async () => {
    const onPick = vi.fn();
    render(<Controlled onPick={onPick} />);
    expect(screen.getByRole('radio', { name: 'mar. 29/12' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'lun. 28/12' })).toBeDisabled();
    expect(within(slots()).getByRole('radio', { name: '10:00' })).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: '10:30' }));
    expect(onPick).toHaveBeenCalledWith('b');
    expect(screen.getByRole('radio', { name: '10:30' })).toBeChecked();
  });
  it('keyboard: one tab stop per group, arrows skip disabled slots, Home and End', async () => {
    const onPick = vi.fn();
    render(<Controlled onPick={onPick} />);
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'mar. 29/12' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: '10:30' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: '11:00' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: '10:30' })).toHaveFocus();
    await userEvent.keyboard('{End}{Home}');
    expect(onPick).toHaveBeenLastCalledWith('b');
  });
  it('a full day says so; changing day reports it', async () => {
    const onDayChange = vi.fn();
    render(<SlotPicker days={days} value={null} onChange={() => {}} onDayChange={onDayChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'mer. 30/12' }));
    expect(onDayChange).toHaveBeenCalledWith('d2');
    expect(screen.getByText(/Aucun créneau libre ce jour/)).toBeInTheDocument();
  });
  it('empty and error states', () => {
    render(<SlotPicker days={[]} value={null} onChange={() => {}} error="Choisissez." />);
    expect(screen.getByText(/Aucun créneau disponible/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Choisissez.');
    expect(screen.getByRole('group', { name: 'Créneau de retrait' })).toHaveAccessibleDescription(
      'Choisissez.',
    );
  });
});
