import type { Meta, StoryObj } from '@storybook/react';
import { TextField } from './TextField';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Forms/TextField',
  component: TextField,
  tags: ['autodocs'],
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Hint: Story = {
  args: { label: 'N° de lot', required: true, defaultValue: 'L2411-07', hint: 'Lu dans le code' },
};
export const Error: Story = {
  args: {
    label: 'DLC / DDM',
    required: true,
    placeholder: 'JJ/MM/AAAA',
    error: 'Obligatoire pour un produit emballé',
  },
};
export const Suffix: Story = {
  args: { label: 'Prix du colis HT', suffix: '€', inputMode: 'decimal', defaultValue: '38,00' },
};
export const Disabled: Story = {
  args: { label: 'N° de lot', defaultValue: 'L2411-07', hint: 'Lu dans le code', disabled: true },
};

/** Settings fields with a unit, at the widths of the till screens. */
const days = {
  label: 'Couverture de stock bas',
  suffix: 'jours',
  defaultValue: '3',
  hint: 'Stock bas sous ce nombre de jours de vente.',
};
export const TillSuffix354: Story = { parameters: desk(354), args: days };
export const TillSuffix357: Story = { parameters: desk(357), args: days };
export const TillSuffix539: Story = { parameters: desk(539), args: days };
export const TillSuffix263: Story = { parameters: desk(263), args: days };
export const TillSuffix440: Story = { parameters: desk(440), args: days };
export const TillSuffix416: Story = { parameters: desk(416), args: days };
export const TillSuffix408: Story = { parameters: desk(408), args: days };
export const TillSuffix348: Story = { parameters: desk(348), args: days };

export const PhoneSetupText: Story = {
  parameters: phone(308),
  args: {
    label: 'Texte de configuration',
    hint: 'Collez le texte commençant par « kilo-setup: », copié depuis les réglages de la caisse.',
  },
};
export const PhoneSetupTextFilled: Story = {
  parameters: phone(308),
  args: {
    label: 'Texte de configuration',
    defaultValue: 'kilo-setup:1?url=https%3A%2F%2Fexemple.fr',
    hint: 'Collez le texte commençant par « kilo-setup: », copié depuis les réglages de la caisse.',
  },
};
export const TillShrinkageError: Story = {
  parameters: desk(539),
  args: {
    label: 'Freinte',
    suffix: '%',
    defaultValue: '150',
    error: 'Entrez un pourcentage entre 0 et 99.',
  },
};
