import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TextArea } from './TextArea';

describe('TextArea', () => {
  it('is a labelled textbox with 4 rows by default', () => {
    render(<TextArea label="Description" />);
    const t = screen.getByRole('textbox', { name: 'Description' });
    expect(t).toHaveAttribute('rows', '4');
    expect(t.tagName).toBe('TEXTAREA');
  });
  it('rows, required, disabled', () => {
    render(<TextArea label="D" rows={6} required disabled />);
    const t = screen.getByRole('textbox');
    expect(t).toHaveAttribute('rows', '6');
    expect(t).toBeRequired();
    expect(t).toBeDisabled();
    expect(screen.getByText('obligatoire')).toBeInTheDocument();
  });
  it('hint, and error replaces it with aria-invalid', () => {
    const { rerender } = render(<TextArea label="D" hint="Visible en boutique" />);
    expect(screen.getByText('Visible en boutique')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'false');
    rerender(<TextArea label="D" hint="Visible en boutique" error="Trop long" />);
    expect(screen.queryByText('Visible en boutique')).toBeNull();
    expect(screen.getByText('Trop long')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
  });
  it('controlled value and onChange', () => {
    const onChange = vi.fn();
    render(<TextArea label="D" value="abc" onChange={onChange} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abcd' } });
    expect(onChange).toHaveBeenCalledOnce();
  });
  it('counter with maxLength follows a controlled value', () => {
    const { rerender } = render(
      <TextArea label="D" maxLength={500} value="Bonjour" onChange={() => {}} />,
    );
    expect(screen.getByText('7 / 500 caractères')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '500');
    rerender(<TextArea label="D" maxLength={500} value="Bonjour à tous" onChange={() => {}} />);
    expect(screen.getByText('14 / 500 caractères')).toBeInTheDocument();
  });
  it('counter follows typing when uncontrolled, and can be translated', () => {
    render(<TextArea label="D" maxLength={10} counterLabel={(n, m) => `${n}/${m} chars`} />);
    expect(screen.getByText('0/10 chars')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abc' } });
    expect(screen.getByText('3/10 chars')).toBeInTheDocument();
  });
  it('no counter without maxLength; description links hint and counter', () => {
    const { container, rerender } = render(<TextArea label="D" />);
    expect(container.querySelector('.kl-field__count')).toBeNull();
    rerender(<TextArea label="D" hint="h" maxLength={5} />);
    const ids = screen.getByRole('textbox').getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(document.getElementById(id)).not.toBeNull();
  });
  it('is disabled', () => {
    render(<TextArea label="D" disabled defaultValue="x" />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });
});
