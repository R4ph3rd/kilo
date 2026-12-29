import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { JoinCode } from './JoinCode';

const groups = (c: HTMLElement) =>
  [...c.querySelectorAll('.kl-code__digits > span')].map((s) => s.textContent);

describe('JoinCode', () => {
  it('shows two groups of three with no space in the selectable text', () => {
    const { container } = render(<JoinCode label="Code" code="482 913" />);
    expect(groups(container)).toEqual(['482', '913']);
    expect(container.querySelector('.kl-code__digits')).toHaveTextContent('482913');
  });
  it('is a named region read digit by digit, with hint and countdown', () => {
    render(
      <JoinCode label="Code" code="482913" hint="Une seule fois" countdown="Expire dans 9:32" />,
    );
    expect(screen.getByRole('region', { name: 'Code' })).toBeInTheDocument();
    expect(screen.getByText('4 8 2, 9 1 3')).toHaveClass('kl-sr');
    expect(screen.getByText('Une seule fois')).toBeInTheDocument();
    expect(screen.getByText('Expire dans 9:32')).toBeInTheDocument();
  });
  it('copies the digits and says so', async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    render(<JoinCode label="Code" code="482 913" onCopy={onCopy} />);
    await user.click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(await navigator.clipboard.readText()).toBe('482913');
    expect(onCopy).toHaveBeenCalled();
    expect(await screen.findByText('Code copié')).toBeInTheDocument();
  });
  it('selects the digits and says so when the copy fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    document.execCommand = vi.fn(() => false);
    render(<JoinCode label="Code" code="482913" />);
    await user.click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Copie impossible');
    expect(window.getSelection()?.toString()).toBe('482913');
  });
  it('expired: announces it, hides countdown and copy, keeps the action', () => {
    const { container } = render(
      <JoinCode
        label="Code"
        code="482913"
        expired
        countdown="Expire dans 0:00"
        action={<button type="button">Nouveau code</button>}
      />,
    );
    expect(container.firstChild).toHaveClass('is-expired');
    expect(screen.getByText('Code expiré')).toBeInTheDocument();
    expect(screen.queryByText('Expire dans 0:00')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copier le code' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nouveau code' })).toBeInTheDocument();
  });
  it('takes translated labels', () => {
    render(<JoinCode label="Code" code="1" labels={{ copy: 'Copy' }} />);
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });
});
