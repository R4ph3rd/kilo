import type { Meta, StoryObj } from '@storybook/react';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { Tabs } from '../Tabs/Tabs';
import { useState } from 'react';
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

const short = (
  <Inline gap={3}>
    <ProductTile name="Flocons d’avoine" price={3_100_000} category="dry" pinned />
  </Inline>
);
const tall = (
  <Inline gap={3} align="start">
    {Array.from({ length: 36 }, (_, i) => (
      <ProductTile key={i} name={`Produit ${i + 1}`} price={3_100_000} category="bulk" />
    ))}
  </Inline>
);

/**
 * Contenu variable: switching between a short and a very tall content must not move the page, the
 * top bar badges or the ticket (the scrollbar space is always reserved). Cause of the shifts seen
 * in the till (Montant libre / Catalogue) and the register tabs: the scrollbar appearing and
 * disappearing, which changed the width of the page. Fixed by `scrollbar-gutter: stable`.
 */
export const VariableContent: Story = {
  parameters: { layout: 'fullscreen' },
  render: function Render() {
    const [mode, setMode] = useState('short');
    return (
      <PageLayout
        nav={<SideNav />}
        top={<TopBar title="Caisse" store="Magasin d’essai" user="Camille" />}
        aside={<TicketPanel number="0148" lines={[]} />}
      >
        <SegmentedControl
          label="Contenu"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'short', label: 'Montant libre' },
            { value: 'tall', label: 'Catalogue' },
          ]}
        />
        {mode === 'short' ? short : tall}
      </PageLayout>
    );
  },
};

/** Till centre with tabs (R-F4) and a ticket that fills the full height, total and payment at the bottom. */
export const TillWithTabs: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <PageLayout
      nav={<SideNav />}
      top={<TopBar title="Caisse" store="Magasin d’essai" user="Camille" />}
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
      <Tabs
        label="Produits"
        keepMounted
        tabs={[
          { value: 'dyn', label: 'Zone dynamique', icon: 'sparkles', content: short },
          { value: 'pin', label: 'Épinglés', icon: 'pin', count: 12, content: short },
          { value: 'cat', label: 'Catalogue', icon: 'search', count: 240, content: tall },
        ]}
      />
    </PageLayout>
  ),
};
