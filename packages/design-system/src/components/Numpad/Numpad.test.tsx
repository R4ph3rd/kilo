import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Numpad } from './Numpad';

const press = (k: string) => userEvent.click(screen.getByRole('button', { name: k }));

describe('Numpad', () => {
  it('shows 0 and the unit initially', () => {
    render(<Numpad />);
    expect(screen.getByLabelText('Montant')).toHaveTextContent('0 €');
  });
  it('types digits and the French comma', async () => {
    const onChange = vi.fn();
    render(<Numpad onChange={onChange} />);
    await press('4');
    await press(',');
    await press('5');
    expect(onChange).toHaveBeenLastCalledWith('4,5');
    expect(screen.getByLabelText('Montant')).toHaveTextContent('4,5 €');
  });
  it('prefixes 0 when the comma is first', async () => {
    const onChange = vi.fn();
    render(<Numpad onChange={onChange} />);
    await press(',');
    expect(onChange).toHaveBeenLastCalledWith('0,');
  });
  it('accepts a single comma', async () => {
    render(<Numpad defaultValue="1,5" />);
    await press(',');
    expect(screen.getByLabelText('Montant')).toHaveTextContent('1,5 €');
  });
  it('limits decimals (default 2)', async () => {
    render(<Numpad defaultValue="1,25" />);
    await press('9');
    expect(screen.getByLabelText('Montant')).toHaveTextContent('1,25 €');
  });
  it('limits decimals to the decimals prop', async () => {
    render(<Numpad defaultValue="0,742" decimals={3} unit="kg" />);
    await press('1');
    expect(screen.getByLabelText('Montant')).toHaveTextContent('0,742 kg');
  });
  it('deletes the last character', async () => {
    const onChange = vi.fn();
    render(<Numpad defaultValue="12" onChange={onChange} />);
    await press('Effacer');
    expect(onChange).toHaveBeenLastCalledWith('1');
  });
  it('stops accepting integer digits after 9', async () => {
    const onChange = vi.fn();
    render(<Numpad defaultValue="123456789" onChange={onChange} />);
    await press('5');
    expect(onChange).not.toHaveBeenCalled();
    await press(',');
    await press('5');
    expect(onChange).toHaveBeenLastCalledWith('123456789,5');
  });
});
