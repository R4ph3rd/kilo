import type { Meta, StoryObj } from '@storybook/react';
import { TextArea } from './TextArea';

const meta = {
  title: 'Forms/TextArea',
  component: TextArea,
  tags: ['autodocs'],
  args: { label: 'Description en boutique' },
} satisfies Meta<typeof TextArea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { hint: 'Visible par les clients.' } };
export const WithCounter: Story = {
  args: { maxLength: 500, defaultValue: 'Lentilles vertes du Puy, en vrac.' },
};
export const Error: Story = { args: { error: 'La description est trop courte.', required: true } };
export const Disabled: Story = { args: { disabled: true, defaultValue: 'Non modifiable.' } };
