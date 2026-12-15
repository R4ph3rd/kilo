import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TarePicker } from './TarePicker';

const containers = [
  { id: 'a', label: 'Sachet kraft', tare: '0,008 kg' },
  { id: 'b', label: 'Bocal 1 L', tare: '0,412 kg' },
];
describe('TarePicker', () => {
  it('is a radiogroup with the first container checked', () => {
    render(<TarePicker containers={containers} />);
    expect(screen.getByRole('radiogroup', { name: 'Contenant' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Sachet kraft/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
  it('changes selection', async () => {
    const onChange = vi.fn();
    render(<TarePicker containers={containers} onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: /Bocal 1 L/ }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('radio', { name: /Bocal 1 L/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
  it('follows the value prop when it changes (controlled)', () => {
    const { rerender } = render(<TarePicker containers={containers} value="a" />);
    rerender(<TarePicker containers={containers} value="b" />);
    expect(screen.getByRole('radio', { name: /Bocal 1 L/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('radio', { name: /Sachet kraft/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });
  it('stays uncontrolled when value is undefined', async () => {
    const { rerender } = render(<TarePicker containers={containers} />);
    await userEvent.click(screen.getByRole('radio', { name: /Bocal 1 L/ }));
    rerender(<TarePicker containers={containers} />);
    expect(screen.getByRole('radio', { name: /Bocal 1 L/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});
