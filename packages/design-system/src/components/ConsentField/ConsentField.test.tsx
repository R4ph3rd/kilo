import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConsentField } from './ConsentField';

describe('ConsentField', () => {
  it('unchecked box with link and hint slots', async () => {
    const onChange = vi.fn();
    render(
      <ConsentField
        label="J'accepte"
        checked={false}
        onChange={onChange}
        link={<a href="#privacy">Confidentialité</a>}
        hint={<p>Décision provisoire</p>}
      />,
    );
    const box = screen.getByRole('checkbox', { name: "J'accepte" });
    expect(box).not.toBeChecked();
    expect(screen.getByRole('link', { name: 'Confidentialité' })).toBeInTheDocument();
    expect(screen.getByText('Décision provisoire')).toBeInTheDocument();
    await userEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });
  it('checked, error and disabled states', () => {
    render(
      <ConsentField label="J'accepte" checked onChange={() => {}} error="Obligatoire." disabled />,
    );
    const box = screen.getByRole('checkbox');
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription('Obligatoire.');
  });
});
