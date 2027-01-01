import type { Meta, StoryObj } from '@storybook/react';
import { ProvisionalNotice } from './ProvisionalNotice';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Feedback/ProvisionalNotice',
  component: ProvisionalNotice,
  tags: ['autodocs'],
  args: {
    title: 'Décision provisoire',
    children: 'Les tickets sont émis sans certification fiscale en attendant la décision.',
  },
} satisfies Meta<typeof ProvisionalNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithTag: Story = { args: { tag: 'en cours de validation' } };
export const Compact: Story = {
  args: { compact: true, children: 'Code de remise provisoire.', tag: 'en cours de validation' },
};
export const CompactNoTag: Story = { args: { compact: true } };

const retention = {
  compact: true,
  children:
    'Vos informations sont conservées 12 mois. Le texte légal et cette durée ne sont pas encore validés par le magasin.',
};
export const RetentionPhone: Story = { parameters: phone(), args: retention };
export const RetentionDesktop: Story = { parameters: desk(), args: retention };
export const RetentionInFormPhone: Story = { parameters: phone(324), args: retention };
export const RetentionInFormDesktop: Story = { parameters: desk(1166), args: retention };
export const ServerWindow: Story = {
  parameters: desk(878),
  args: { ...retention, tag: 'en cours de validation' },
};
