import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, detailLines, mobile } from '../../storefront/orderFixtures';
import { Dialog } from '../Dialog/Dialog';
import { OrderDetail, type OrderDetailProps } from './OrderDetail';

interface DemoProps {
  editable?: boolean;
  offline?: boolean;
  status?: OrderDetailProps['status'];
}

function Demo({ editable = true, offline, status }: DemoProps) {
  const [lines, setLines] = useState(detailLines);
  const total = lines.reduce((sum, l) => sum + (l.unavailable ? 0 : l.total), 0);
  return (
    <Dialog inline info title="Commande K-4821">
      <OrderDetail
        status={status ?? (editable ? 'accepted' : 'ready')}
        slot="aujourd'hui 10:30"
        lines={lines}
        total={total}
        contact={
          offline
            ? undefined
            : { name: 'Camille D.', phone: '06 00 00 00 00', phoneHref: 'tel:0600000000' }
        }
        contactNotice={offline ? 'Coordonnées indisponibles hors ligne.' : undefined}
        onToggleUnavailable={
          editable
            ? (id, unavailable) =>
                setLines(lines.map((l) => (l.id === id ? { ...l, unavailable } : l)))
            : undefined
        }
      />
    </Dialog>
  );
}

const meta = {
  title: 'Orders/OrderDetail',
  render: (args) => <Demo {...args} />,
} satisfies Meta<DemoProps>;
export default meta;
type Story = StoryObj<DemoProps>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const ReadOnly: Story = { args: { editable: false } };
export const LockedLine: Story = {
  render: () => (
    <Dialog inline info title="Commande K-4821">
      <OrderDetail
        status="accepted"
        slot="aujourd'hui 10:30"
        lines={detailLines.map((l, i) =>
          i === 1
            ? {
                ...l,
                unavailable: true,
                toggleDisabled: true,
                toggleHint: 'Déjà signalé au client',
              }
            : l,
        )}
        total={5_150_000}
        onToggleUnavailable={() => {}}
      />
    </Dialog>
  ),
};
export const Offline: Story = { args: { offline: true } };
