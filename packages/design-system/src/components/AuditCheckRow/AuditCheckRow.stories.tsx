import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { AuditCheckRow } from './AuditCheckRow';
import { AuditList } from './AuditList';

const meta = {
  title: 'Compliance/AuditCheckRow',
  component: AuditCheckRow,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof AuditCheckRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ok: Story = {
  args: { name: 'Chaîne de hachage des tickets', status: 'ok', detail: '1 284 tickets vérifiés' },
};
export const Warning: Story = {
  args: { name: 'Clôture Z', status: 'warning', detail: 'Dernière clôture il y a 2 jours' },
};
export const Fail: Story = {
  args: {
    name: 'Chaîne de hachage des tickets',
    status: 'fail',
    detail: 'Rupture au ticket 0412',
    action: <Button variant="secondary">Voir</Button>,
  },
};

export const InAuditList: Story = {
  args: { name: 'Chaîne de hachage des tickets', status: 'ok' },
  decorators: [],
  render: () => (
    <AuditList aria-label="Contrôles de conformité">
      <AuditCheckRow
        name="Chaîne de hachage des tickets"
        status="ok"
        detail="1 284 tickets vérifiés"
      />
      <AuditCheckRow name="Clôture Z" status="warning" detail="Dernière clôture il y a 2 jours" />
      <AuditCheckRow name="Numérotation" status="fail" detail="Rupture au ticket 0412" />
    </AuditList>
  ),
};
