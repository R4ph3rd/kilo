import{t as e}from"./TicketLine-CHkagSSW.js";var t={title:`Checkout/TicketLine`,component:e,tags:[`autodocs`]},n={args:{name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,total:467e4}},r={args:{name:`Pommes Gala`,detail:`2,10 € / pièce`,total:63e5,quantity:`×3`}},i={args:{name:`Lentilles vertes`,detail:`6,30 €/kg`,total:467e4,quantity:`0,742 kg`}},a={args:{name:`Œufs x6`,detail:`1 × 3,20 €`,total:32e5,voided:!0}},o={args:{name:`Riz basmati`,detail:`1 × 4,00 €`,total:35e5,discount:5e5}},s={args:{name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,total:467e4,tare:`0,412`,net:`0,742`,origin:`France`}},c={args:{compact:!0,name:`Abricots`,detail:`3,000 kg × 12,00 €/kg`,tare:`0,000`,net:`3,000`,origin:`Italie`,quantity:`3,000 kg`,total:36e6}},l={args:{...n.args,actions:{onDiscount:()=>{},onRemove:()=>{}}},parameters:{docs:{description:{story:`Drag the line to the left, or focus it and press ArrowLeft.`}}}},u={args:{...l.args,open:!0}},d={args:{...n.args,marker:`Contrôle de stock`}};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    total: 4_670_000
  }
}`,...n.parameters?.docs?.source}}},r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Pommes Gala',
    detail: '2,10 € / pièce',
    total: 6_300_000,
    quantity: '×3'
  }
}`,...r.parameters?.docs?.source}}},i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    detail: '6,30 €/kg',
    total: 4_670_000,
    quantity: '0,742 kg'
  }
}`,...i.parameters?.docs?.source}}},a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Œufs x6',
    detail: '1 × 3,20 €',
    total: 3_200_000,
    voided: true
  }
}`,...a.parameters?.docs?.source}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Riz basmati',
    detail: '1 × 4,00 €',
    total: 3_500_000,
    discount: 500_000
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    total: 4_670_000,
    tare: '0,412',
    net: '0,742',
    origin: 'France'
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    compact: true,
    name: 'Abricots',
    detail: '3,000 kg × 12,00 €/kg',
    tare: '0,000',
    net: '3,000',
    origin: 'Italie',
    quantity: '3,000 kg',
    total: 36_000_000
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    ...Active.args,
    actions: {
      onDiscount: () => {},
      onRemove: () => {}
    }
  },
  parameters: {
    docs: {
      description: {
        story: 'Drag the line to the left, or focus it and press ArrowLeft.'
      }
    }
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    ...SwipeActions.args,
    open: true
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    ...Active.args,
    marker: 'Contrôle de stock'
  }
}`,...d.parameters?.docs?.source}}};var f=[`Active`,`WithQuantity`,`WeightWithQuantity`,`Voided`,`WithDiscount`,`BulkWithTareAndOrigin`,`NameOnly`,`SwipeActions`,`SwipeOpen`,`WithStockCheckMarker`];export{n as Active,s as BulkWithTareAndOrigin,c as NameOnly,l as SwipeActions,u as SwipeOpen,a as Voided,i as WeightWithQuantity,o as WithDiscount,r as WithQuantity,d as WithStockCheckMarker,f as __namedExportsOrder,t as default};