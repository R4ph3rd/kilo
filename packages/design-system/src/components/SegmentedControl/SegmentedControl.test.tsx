import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeLayout } from '../../internal/slidingPillTest';
import { SegmentedControl } from './SegmentedControl';

const options = [
  { value: 'u', label: 'Unité' },
  { value: 'w', label: 'Poids' },
];
describe('SegmentedControl', () => {
  it('selects the first option by default and exposes the group label', () => {
    render(<SegmentedControl label="Mode de vente" options={options} />);
    expect(screen.getByRole('group', { name: 'Mode de vente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unité' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('changes selection and calls onChange', async () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Mode" options={options} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Poids' }));
    expect(onChange).toHaveBeenCalledWith('w');
    expect(screen.getByRole('button', { name: 'Poids' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Unité' })).toHaveAttribute('aria-pressed', 'false');
  });
  it('is controllable', () => {
    render(<SegmentedControl label="Mode" options={options} value="w" />);
    expect(screen.getByRole('button', { name: 'Poids' })).toHaveAttribute('aria-pressed', 'true');
  });

  describe('disabled', () => {
    it('is announced, keeps the selection and ignores taps', async () => {
      const onChange = vi.fn();
      render(<SegmentedControl label="Mode" options={options} disabled onChange={onChange} />);
      expect(screen.getByRole('group')).toHaveAttribute('aria-disabled', 'true');
      const [unit, weight] = screen.getAllByRole('button');
      expect(unit).toBeDisabled();
      expect(weight).toBeDisabled();
      expect(unit).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(weight!);
      expect(onChange).not.toHaveBeenCalled();
      expect(unit).toHaveAttribute('aria-pressed', 'true');
    });
    it('cannot be reached with Tab or changed with arrows', async () => {
      const onChange = vi.fn();
      render(<SegmentedControl label="Mode" options={options} disabled onChange={onChange} />);
      await userEvent.tab();
      expect(document.body).toHaveFocus();
      await userEvent.keyboard('{ArrowRight}{ArrowLeft}');
      expect(document.body).toHaveFocus();
      expect(onChange).not.toHaveBeenCalled();
    });
    it('is not marked disabled by default', () => {
      render(<SegmentedControl label="Mode" options={options} />);
      expect(screen.getByRole('group')).not.toHaveAttribute('aria-disabled');
    });
  });

  describe('sliding pill', () => {
    it('is hidden without layout and keeps the plain active tab', () => {
      const { container } = render(<SegmentedControl label="Mode" options={options} />);
      expect(container.querySelector('.kl-slide__pill')).toHaveAttribute('aria-hidden', 'true');
      expect(container.querySelector('.kl-seg')).not.toHaveAttribute('data-slide');
    });
    it('moves to the new active option and follows a resize', async () => {
      const restore = fakeLayout();
      const { container } = render(<SegmentedControl label="Mode" options={options} />);
      const box = container.querySelector<HTMLElement>('.kl-seg')!;
      expect(box).toHaveAttribute('data-slide');
      expect(box.style.getPropertyValue('--kl-pill-x')).toBe('0px');
      expect(box.style.getPropertyValue('--kl-pill-w')).toBe('100px');
      await userEvent.click(screen.getByRole('button', { name: 'Poids' }));
      expect(box.style.getPropertyValue('--kl-pill-x')).toBe('100px');
      expect(box).toHaveAttribute('data-slide', 'on');
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(140);
      window.dispatchEvent(new Event('resize'));
      expect(box.style.getPropertyValue('--kl-pill-w')).toBe('140px');
      restore();
    });
  });
});
