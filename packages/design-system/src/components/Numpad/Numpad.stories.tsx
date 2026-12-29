import type { Meta, StoryObj } from '@storybook/react';
import { Numpad } from './Numpad';

const meta = {
  title: 'Forms/Numpad',
  component: Numpad,
  tags: ['autodocs'],
} satisfies Meta<typeof Numpad>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FreeAmount: Story = { args: { label: 'Montant libre', defaultValue: '4,50' } };
export const Weight: Story = { args: { label: 'Poids', unit: 'kg', decimals: 3 } };
export const MaskedPin: Story = {
  args: { label: 'Code PIN', mask: true, allowDecimal: false, maxLength: 6, defaultValue: '123' },
};
export const IntegerOnly: Story = { args: { label: 'Quantité', unit: 'u', allowDecimal: false } };
export const JoinCodeEmpty: Story = {
  args: { label: 'Code affiché sur la caisse', codeLength: 6 },
};
export const JoinCodePartial: Story = {
  args: { label: 'Code affiché sur la caisse', codeLength: 6, defaultValue: '4829' },
};
export const JoinCodeError: Story = {
  args: {
    label: 'Code affiché sur la caisse',
    codeLength: 6,
    defaultValue: '482913',
    error: 'Code incorrect ou expiré. Demandez un nouveau code sur la caisse principale.',
  },
};
export const Disabled: Story = {
  args: {
    label: 'Code affiché sur la caisse',
    codeLength: 6,
    defaultValue: '482913',
    disabled: true,
  },
};
