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

  describe('mask', () => {
    it('shows bullets, never the digits, and labels the count', async () => {
      const { container } = render(<Numpad mask allowDecimal={false} label="Code PIN" />);
      await press('1');
      await press('2');
      await press('3');
      const out = screen.getByLabelText('Code PIN, 3 caractères saisis');
      expect(out).toHaveTextContent('•••');
      expect(out).not.toHaveTextContent(/\d/);
      expect(container.querySelector('.kl-pad__out')?.textContent).not.toMatch(/[0-9]/);
      expect(out).not.toHaveTextContent('€');
    });
    it('takes the masked count label and the delete label from props', async () => {
      const maskedCountLabel = vi.fn((n: number) => `${n} chiffre(s) saisi(s)`);
      render(
        <Numpad
          mask
          allowDecimal={false}
          label="Code PIN"
          maskedCountLabel={maskedCountLabel}
          deleteLabel="Supprimer"
        />,
      );
      await press('7');
      await press('8');
      expect(screen.getByLabelText('Code PIN, 2 chiffre(s) saisi(s)')).toHaveTextContent('••');
      expect(maskedCountLabel).toHaveBeenLastCalledWith(2);
      expect(screen.getByRole('button', { name: 'Supprimer' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Effacer' })).toBeNull();
    });
    it('uses the French count wording for 0, 1 and several characters by default', async () => {
      const { unmount } = render(<Numpad mask allowDecimal={false} label="PIN" />);
      expect(screen.getByLabelText('PIN, 0 caractère saisi')).toBeInTheDocument();
      unmount();
      const { unmount: u2 } = render(
        <Numpad mask allowDecimal={false} label="PIN" defaultValue="5" />,
      );
      expect(screen.getByLabelText('PIN, 1 caractère saisi')).toBeInTheDocument();
      u2();
      render(<Numpad mask allowDecimal={false} label="PIN" defaultValue="56" />);
      expect(screen.getByLabelText('PIN, 2 caractères saisis')).toBeInTheDocument();
    });
    it('still reports the real value through onChange', async () => {
      const onChange = vi.fn();
      render(<Numpad mask onChange={onChange} />);
      await press('4');
      await press('2');
      expect(onChange).toHaveBeenLastCalledWith('42');
    });
  });

  describe('integer mode', () => {
    it('hides the comma key and keeps 12 grid cells', () => {
      const { container } = render(<Numpad allowDecimal={false} />);
      expect(screen.queryByRole('button', { name: ',' })).toBeNull();
      expect(container.querySelector('.kl-pad__keys')?.children).toHaveLength(12);
    });
    it('ignores comma and period from the keyboard', async () => {
      const onChange = vi.fn();
      render(<Numpad allowDecimal={false} onChange={onChange} />);
      screen.getByLabelText('Montant').focus();
      await userEvent.keyboard(',.');
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('maxLength', () => {
    it('stops at maxLength', async () => {
      const onChange = vi.fn();
      render(<Numpad maxLength={4} allowDecimal={false} onChange={onChange} />);
      for (const k of ['1', '2', '3', '4', '5']) await press(k);
      expect(onChange).toHaveBeenLastCalledWith('1234');
      expect(onChange).toHaveBeenCalledTimes(4);
    });
  });

  describe('physical keyboard', () => {
    it('types digits, comma, period and Backspace when the display has focus', async () => {
      const onChange = vi.fn();
      render(<Numpad onChange={onChange} />);
      screen.getByLabelText('Montant').focus();
      await userEvent.keyboard('4,5');
      expect(onChange).toHaveBeenLastCalledWith('4,5');
      await userEvent.keyboard('{Backspace}');
      expect(onChange).toHaveBeenLastCalledWith('4,');
    });
    it('accepts the period as a comma', async () => {
      const onChange = vi.fn();
      render(<Numpad onChange={onChange} />);
      screen.getByLabelText('Montant').focus();
      await userEvent.keyboard('1.5');
      expect(onChange).toHaveBeenLastCalledWith('1,5');
    });
    it('submits on Enter only when onSubmit is given', async () => {
      const onSubmit = vi.fn();
      const { rerender } = render(<Numpad defaultValue="1234" mask />);
      screen.getByLabelText(/Montant/).focus();
      await userEvent.keyboard('{Enter}');
      expect(onSubmit).not.toHaveBeenCalled();
      rerender(<Numpad defaultValue="1234" mask onSubmit={onSubmit} />);
      screen.getByLabelText(/Montant/).focus();
      await userEvent.keyboard('{Enter}');
      expect(onSubmit).toHaveBeenCalledWith('1234');
    });
    it('does not submit twice when a key button has focus', async () => {
      const onSubmit = vi.fn();
      render(<Numpad onSubmit={onSubmit} />);
      screen.getByRole('button', { name: '5' }).focus();
      await userEvent.keyboard('{Enter}');
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });
});

describe('Numpad code entry', () => {
  const groups = (c: HTMLElement) =>
    [...c.querySelectorAll('.kl-pad__code > span')].map((s) => s.textContent);
  const out = (name: string) => screen.getByLabelText(name);

  it('shows two groups of dashes, no unit and no comma', () => {
    const { container } = render(<Numpad label="Code" codeLength={6} />);
    expect(groups(container)).toEqual(['–––', '–––']);
    expect(out('Code, 0 chiffre sur 6')).not.toHaveTextContent('€');
    expect(screen.queryByRole('button', { name: ',' })).toBeNull();
  });
  it('keeps leading zeros, stops at the code length and reads digit by digit', async () => {
    const onChange = vi.fn();
    const { container } = render(<Numpad label="Code" codeLength={6} onChange={onChange} />);
    for (const k of ['0', '0', '4', '8', '2', '9', '1']) await press(k);
    expect(onChange).toHaveBeenLastCalledWith('004829');
    expect(onChange).toHaveBeenCalledTimes(6);
    expect(groups(container)).toEqual(['004', '829']);
    expect(out('Code, 0 0 4 8 2 9, 6 chiffres sur 6')).toBeInTheDocument();
  });
  it('accepts a pasted code', async () => {
    const onChange = vi.fn();
    render(<Numpad label="Code" codeLength={6} onChange={onChange} />);
    out('Code, 0 chiffre sur 6').focus();
    await userEvent.paste('482 913');
    expect(onChange).toHaveBeenLastCalledWith('482913');
    onChange.mockClear();
    await userEvent.paste('abc');
    expect(onChange).not.toHaveBeenCalled();
  });
  it('shows an error tied to the display', () => {
    render(<Numpad label="Code" codeLength={6} error="Code incorrect" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Code incorrect');
    expect(out('Code, 0 chiffre sur 6')).toHaveAccessibleDescription('Code incorrect');
  });
  it('disabled: keys, keyboard, paste and submit are ignored', async () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    render(<Numpad label="Code" codeLength={6} disabled onChange={onChange} onSubmit={onSubmit} />);
    expect(screen.getByRole('button', { name: '1' })).toBeDisabled();
    out('Code, 0 chiffre sur 6').focus();
    await userEvent.keyboard('1{Enter}');
    await userEvent.paste('482913');
    expect(onChange).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
