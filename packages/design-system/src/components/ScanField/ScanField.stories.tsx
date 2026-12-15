import type { Meta, StoryObj } from '@storybook/react';
import { ScanField } from './ScanField';

const meta = {
  title: 'Receiving/ScanField',
  component: ScanField,
  tags: ['autodocs'],
} satisfies Meta<typeof ScanField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = { args: {} };
export const Matched: Story = {
  args: {
    state: 'matched',
    message: 'Lentilles vertes · sac de 10 kg',
    code: '(01)03760123450012(10)L2411',
  },
};
export const Unknown: Story = { args: { state: 'unknown', code: 'FRN-88213' } };
