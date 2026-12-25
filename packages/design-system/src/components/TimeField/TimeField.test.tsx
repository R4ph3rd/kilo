import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { completeTime, isTime, maskTime } from './time';
import { TimeField, type TimeFieldProps } from './TimeField';

function Controlled({
  initial = '',
  onValue,
  ...p
}: Partial<TimeFieldProps> & { initial?: string; onValue?: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <TimeField
      label="Ouverture"
      {...p}
      value={v}
      onChange={(next) => {
        setV(next);
        onValue?.(next);
      }}
    />
  );
}
const input = () => screen.getByLabelText('Ouverture') as HTMLInputElement;

describe('time helpers', () => {
  it.each([
    ['0930', '09:30'],
    ['930', '09:30'],
    ['1830', '18:30'],
    ['18:00', '18:00'],
    ['9h30', '9:30'],
    ['9:', '09:'],
    ['18', '18'],
    ['abc', ''],
    ['123456', '12:34'],
  ])('maskTime(%s) = %s', (raw, out) => expect(maskTime(raw)).toBe(out));
  it.each([
    ['9:30', '09:30'],
    ['18', '18:00'],
    ['7:', '07:00'],
    ['18:3', '18:3'],
    ['29', '29'],
    ['', ''],
  ])('completeTime(%s) = %s', (raw, out) => expect(completeTime(raw)).toBe(out));
  it('isTime is 24 hour', () => {
    expect(['00:00', '13:45', '23:59'].every(isTime)).toBe(true);
    expect(['24:00', '12:60', '1:00', '01:00 PM'].some(isTime)).toBe(false);
  });
});

describe('TimeField', () => {
  it('is a text input with numeric keypad, never the locale dependent native picker', () => {
    render(<Controlled initial="18:30" />);
    expect(input().type).toBe('text');
    expect(input()).toHaveAttribute('inputmode', 'numeric');
    expect(input()).toHaveAttribute('placeholder', 'HH:MM');
    expect(input().value).toBe('18:30');
  });
  it('adds the colon while typing and can be erased', async () => {
    const onValue = vi.fn();
    render(<Controlled onValue={onValue} />);
    await userEvent.type(input(), '930');
    expect(input().value).toBe('09:30');
    expect(onValue).toHaveBeenLastCalledWith('09:30');
    await userEvent.type(input(), '{Backspace>5/}');
    expect(input().value).toBe('');
  });
  it('accepts a whole value set at once', () => {
    render(<Controlled />);
    fireEvent.change(input(), { target: { value: '00:00' } });
    expect(input().value).toBe('00:00');
  });
  it('completes a lone hour on blur', async () => {
    const onBlur = vi.fn();
    render(<Controlled onBlur={onBlur} />);
    await userEvent.type(input(), '18');
    await userEvent.tab();
    expect(input().value).toBe('18:00');
    expect(input()).toHaveAttribute('aria-invalid', 'false');
    expect(onBlur).toHaveBeenCalled();
  });
  it('flags an impossible time only after leaving the field', async () => {
    render(<Controlled />);
    await userEvent.type(input(), '1275');
    expect(input()).toHaveAttribute('aria-invalid', 'false');
    await userEvent.tab();
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Heure au format HH:MM, par exemple 18:30')).toBeInTheDocument();
  });
  it('shows the app error, hint and disabled state', () => {
    const { rerender } = render(<Controlled hint="Heure de Paris" />);
    expect(screen.getByText('Heure de Paris')).toBeInTheDocument();
    rerender(<Controlled error="Avant l'ouverture" disabled />);
    expect(screen.getByText("Avant l'ouverture")).toBeInTheDocument();
    expect(input()).toBeDisabled();
  });
});
