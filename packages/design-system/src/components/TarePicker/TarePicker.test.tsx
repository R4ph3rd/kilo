import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TARE_BAG_PLASTIC, TarePicker } from './TarePicker';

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

  describe('bags and typed tare', () => {
    const none = { id: 'none', label: 'Sans contenant', tare: '0 g' };
    it('offers kraft and plastic bags right after « Sans contenant » with their tare', async () => {
      const onChange = vi.fn();
      render(
        <TarePicker
          containers={[none, ...containers]}
          bags={{ kraftGrams: 20, plasticGrams: 8 }}
          onChange={onChange}
        />,
      );
      const names = screen.getAllByRole('radio').map((r) => r.textContent);
      expect(names).toEqual([
        'Sans contenant0 g',
        'Sac kraft20 g',
        'Sac plastique8 g',
        'Sachet kraft0,008 kg',
        'Bocal 1 L0,412 kg',
      ]);
      await userEvent.click(screen.getByRole('radio', { name: /Sac plastique/ }));
      expect(onChange).toHaveBeenCalledWith(TARE_BAG_PLASTIC);
    });
    it('omits a bag without a weight and accepts labels', () => {
      render(
        <TarePicker
          containers={[none]}
          bags={{ kraftGrams: 15 }}
          labels={{ kraft: 'Kraft', tareOf: (g) => `${g} grammes` }}
        />,
      );
      expect(screen.getByRole('radio', { name: /Kraft/ })).toHaveTextContent('15 grammes');
      expect(screen.queryByRole('radio', { name: /plastique/ })).toBeNull();
    });
    it('renders the typed tare field inside the picker box (same width as the readout)', async () => {
      const onChange = vi.fn();
      const { container } = render(
        <TarePicker
          containers={[none]}
          typedTare={{ label: 'Tare saisie', value: '', onChange, error: 'Format invalide' }}
        />,
      );
      const box = container.querySelector('.kl-tare')!;
      const input = screen.getByLabelText('Tare saisie');
      expect(box).toContainElement(input);
      expect(screen.getByText('Format invalide')).toBeInTheDocument();
      await userEvent.type(input, '1');
      expect(onChange).toHaveBeenCalledWith('1');
    });
  });
});
