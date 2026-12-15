import type { Meta, StoryObj } from '@storybook/react';
import { Inline } from '../Inline/Inline';
import { Panel } from '../Panel/Panel';
import { ProductTile } from '../ProductTile/ProductTile';
import { SideNav } from '../SideNav/SideNav';
import { TicketPanel } from '../TicketPanel/TicketPanel';
import { TopBar } from '../TopBar/TopBar';
import { PageLayout } from './PageLayout';

const meta = {
  title: 'Layout/PageLayout',
  component: PageLayout,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PageLayout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Till: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <PageLayout
      nav={<SideNav />}
      top={<TopBar title="Caisse" store="Épicerie du Marché" user="Camille" />}
      aside={
        <TicketPanel
          number="0148"
          lines={[
            {
              id: 'l1',
              name: 'Lentilles vertes',
              detail: '0,742 kg × 6,30 €/kg',
              total: 4_670_000,
            },
          ]}
        />
      }
    >
      <Panel title="Zone épinglée" tone="sunken">
        <Inline gap={3}>
          <ProductTile name="Flocons d’avoine" price={3_100_000} category="dry" pinned />
          <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" reason="top" />
        </Inline>
      </Panel>
    </PageLayout>
  ),
};
