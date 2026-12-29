import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ChoiceCardGroup } from './ChoiceCardGroup';

const options = [
  { value: 'empty', title: 'Magasin vide', description: 'Vous créez vos produits.' },
  { value: 'bulk', title: "Jeu d'essai vrac", description: 'Des produits pour essayer.' },
  { value: 'greens', title: "Jeu d'essai primeur", icon: 'leaf' as const },
];
const radio = (name: string) => screen.getByRole('radio', { name });

describe('ChoiceCardGroup', () => {
  it('is a named radio group; titles name the radios, descriptions describe them', () => {
    render(<ChoiceCardGroup label="Pour commencer" options={options} />);
    expect(screen.getByRole('radiogroup', { name: 'Pour commencer' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(radio('Magasin vide')).toHaveAccessibleDescription('Vous créez vos produits.');
    expect(radio("Jeu d'essai primeur")).not.toHaveAttribute('aria-describedby');
    for (const r of screen.getAllByRole('radio')) expect(r).not.toBeChecked();
  });
  it('selects on a click anywhere on the card (uncontrolled)', async () => {
    const onChange = vi.fn();
    render(<ChoiceCardGroup label="Pour commencer" options={options} onChange={onChange} />);
    await userEvent.click(screen.getByText('Des produits pour essayer.'));
    expect(onChange).toHaveBeenCalledWith('bulk');
    expect(radio("Jeu d'essai vrac")).toBeChecked();
    expect(radio("Jeu d'essai vrac").closest('label')).toHaveClass('is-selected');
  });
  it('is operable with the keyboard: Tab enters, arrows move the selection', async () => {
    const onChange = vi.fn();
    render(
      <ChoiceCardGroup
        label="Pour commencer"
        options={options}
        defaultValue="empty"
        onChange={onChange}
      />,
    );
    await userEvent.tab();
    expect(radio('Magasin vide')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(radio("Jeu d'essai vrac")).toHaveFocus();
    expect(radio("Jeu d'essai vrac")).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('bulk');
  });
  it('follows a controlled value', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ChoiceCardGroup label="Choix" options={options} value={null} onChange={onChange} />,
    );
    await userEvent.click(radio('Magasin vide'));
    expect(onChange).toHaveBeenCalledWith('empty');
    expect(radio('Magasin vide')).not.toBeChecked();
    rerender(<ChoiceCardGroup label="Choix" options={options} value="greens" />);
    expect(radio("Jeu d'essai primeur")).toBeChecked();
  });
  it('disables one option or the whole group', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ChoiceCardGroup
        label="Choix"
        options={[options[0]!, { ...options[1]!, disabled: true }]}
        onChange={onChange}
      />,
    );
    await userEvent.click(radio("Jeu d'essai vrac"));
    expect(onChange).not.toHaveBeenCalled();
    expect(radio('Magasin vide')).toBeEnabled();
    rerender(<ChoiceCardGroup label="Choix" options={options} disabled />);
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled();
  });
  it('can hide the legend without losing the name', () => {
    render(<ChoiceCardGroup label="Choix" hideLabel options={options} />);
    expect(screen.getByText('Choix')).toHaveClass('kl-sr');
    expect(screen.getByRole('radiogroup', { name: 'Choix' })).toBeInTheDocument();
  });
});
