import{t as e}from"./Grid-NoUgdWdt.js";import{t}from"./OfferCard-DzZeeHSL.js";import{t as n}from"./jsx-runtime-2GNJ6dy-.js";var r=n(),i={title:`Storefront/OfferCard`,component:t,tags:[`autodocs`],args:{title:`Panier de saison`,ctaLabel:`Ajouter le panier`}},a={args:{category:`legumes`,validity:`Jusqu'au 31/12/2026`,description:`La sélection du primeur de la semaine.`,items:[`2 kg de pommes Gala`,`1 kg de carottes`,`500 g de lentilles vertes`],price:12e6,originalPrice:15e6}},o={args:{title:`Fruits secs`,category:`vrac-sale`,badge:`−20 % en vrac`,validity:`Jusqu'au 15/01/2027`,description:`Amandes, noix et abricots secs, à la pesée.`,ctaLabel:`Voir les produits`}},s={args:{},render:()=>(0,r.jsxs)(e,{min:`size-offer-w`,gap:4,children:[(0,r.jsx)(t,{title:`Panier de saison`,category:`legumes`,validity:`Jusqu'au 31/12/2026`,items:[`2 kg de pommes`,`1 kg de carottes`],price:12e6,originalPrice:15e6,ctaLabel:`Ajouter le panier`}),(0,r.jsx)(t,{title:`Fruits secs`,category:`vrac-sale`,badge:`−20 % en vrac`,validity:`Jusqu'au 15/01/2027`,ctaLabel:`Voir les produits`})]})};a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    category: 'legumes',
    validity: "Jusqu'au 31/12/2026",
    description: 'La sélection du primeur de la semaine.',
    items: ['2 kg de pommes Gala', '1 kg de carottes', '500 g de lentilles vertes'],
    price: 12_000_000,
    originalPrice: 15_000_000
  }
}`,...a.parameters?.docs?.source}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    title: 'Fruits secs',
    category: 'vrac-sale',
    badge: '−20 % en vrac',
    validity: "Jusqu'au 15/01/2027",
    description: 'Amandes, noix et abricots secs, à la pesée.',
    ctaLabel: 'Voir les produits'
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {},
  render: () => <Grid min="size-offer-w" gap={4}>
      <OfferCard title="Panier de saison" category="legumes" validity="Jusqu'au 31/12/2026" items={['2 kg de pommes', '1 kg de carottes']} price={12_000_000} originalPrice={15_000_000} ctaLabel="Ajouter le panier" />
      <OfferCard title="Fruits secs" category="vrac-sale" badge="−20 % en vrac" validity="Jusqu'au 15/01/2027" ctaLabel="Voir les produits" />
    </Grid>
}`,...s.parameters?.docs?.source}}};var c=[`Panier`,`PercentOff`,`Row`];export{a as Panier,o as PercentOff,s as Row,c as __namedExportsOrder,i as default};