import{n as e,t}from"./OfferCard-BslrS4Wt.js";import{t as n}from"./Grid-BaXOxMoL.js";import{t as r}from"./jsx-runtime-DKNKS0Fp.js";var i=r(),a={title:`Storefront/OfferCard`,component:t,tags:[`autodocs`],args:{title:`Panier de saison`,ctaLabel:`Ajouter le panier`}},o={args:{category:`legumes`,validity:`Jusqu'au 31/12/2026`,description:`La sélection du primeur de la semaine.`,items:[`2 kg de pommes Gala`,`1 kg de carottes`,`500 g de lentilles vertes`],price:12e6,originalPrice:15e6}},s={args:{title:`Fruits secs`,category:`vrac-sale`,badge:`−20 % en vrac`,validity:`Jusqu'au 15/01/2027`,description:`Amandes, noix et abricots secs, à la pesée.`,ctaLabel:`Voir les produits`}},c={args:{},render:()=>(0,i.jsxs)(n,{min:`size-offer-w`,gap:4,children:[(0,i.jsx)(t,{title:`Panier de saison`,category:`legumes`,validity:`Jusqu'au 31/12/2026`,items:[`2 kg de pommes`,`1 kg de carottes`],price:12e6,originalPrice:15e6,ctaLabel:`Ajouter le panier`}),(0,i.jsx)(t,{title:`Fruits secs`,category:`vrac-sale`,badge:`−20 % en vrac`,validity:`Jusqu'au 15/01/2027`,ctaLabel:`Voir les produits`})]})},l={render:()=>(0,i.jsxs)(n,{min:`size-offer-w`,gap:4,children:[(0,i.jsx)(t,{title:`Panier de saison`,imageSrc:e,imageGenerated:!0,price:12e6,ctaLabel:`Ajouter`}),(0,i.jsx)(t,{title:`Fruits secs`,badge:`−20 %`,ctaLabel:`Voir les produits`})]})},u={render:()=>(0,i.jsxs)(n,{min:`size-offer-w`,gap:4,children:[(0,i.jsx)(t,{title:`Panier de saison`,imageSrc:e,imageGenerated:!0,price:12e6,ctaLabel:`Ajouter`}),(0,i.jsx)(t,{title:`Panier goûter`,imageSrc:e,price:8e6,ctaLabel:`Ajouter`}),(0,i.jsx)(t,{title:`Fruits de saison`,imageSrc:e,badge:`−20 %`,ctaLabel:`Voir les produits`})]})};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    category: 'legumes',
    validity: "Jusqu'au 31/12/2026",
    description: 'La sélection du primeur de la semaine.',
    items: ['2 kg de pommes Gala', '1 kg de carottes', '500 g de lentilles vertes'],
    price: 12_000_000,
    originalPrice: 15_000_000
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    title: 'Fruits secs',
    category: 'vrac-sale',
    badge: '−20 % en vrac',
    validity: "Jusqu'au 15/01/2027",
    description: 'Amandes, noix et abricots secs, à la pesée.',
    ctaLabel: 'Voir les produits'
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {},
  render: () => <Grid min="size-offer-w" gap={4}>
      <OfferCard title="Panier de saison" category="legumes" validity="Jusqu'au 31/12/2026" items={['2 kg de pommes', '1 kg de carottes']} price={12_000_000} originalPrice={15_000_000} ctaLabel="Ajouter le panier" />
      <OfferCard title="Fruits secs" category="vrac-sale" badge="−20 % en vrac" validity="Jusqu'au 15/01/2027" ctaLabel="Voir les produits" />
    </Grid>
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  render: () => <Grid min="size-offer-w" gap={4}>
      <OfferCard title="Panier de saison" imageSrc={photo} imageGenerated price={12_000_000} ctaLabel="Ajouter" />
      <OfferCard title="Fruits secs" badge="−20 %" ctaLabel="Voir les produits" />
    </Grid>
}`,...l.parameters?.docs?.source},description:{story:`Only the first picture carries the AI caption: titles and buttons still line up (K-DSY-041).`,...l.parameters?.docs?.description}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  render: () => <Grid min="size-offer-w" gap={4}>
      <OfferCard title="Panier de saison" imageSrc={photo} imageGenerated price={12_000_000} ctaLabel="Ajouter" />
      <OfferCard title="Panier goûter" imageSrc={photo} price={8_000_000} ctaLabel="Ajouter" />
      <OfferCard title="Fruits de saison" imageSrc={photo} badge="−20 %" ctaLabel="Voir les produits" />
    </Grid>
}`,...u.parameters?.docs?.source},description:{story:"AI and personal photos in one row (K-DSY-043): from `bp-sm` the AI caption is a strip on the bottom\nof its picture, so every offer keeps the same picture-to-title gap.",...u.parameters?.docs?.description}}};var d=[`Panier`,`PercentOff`,`Row`,`RowWithOneAiPhoto`,`MixedPhotoRow`];export{u as MixedPhotoRow,o as Panier,s as PercentOff,c as Row,l as RowWithOneAiPhoto,d as __namedExportsOrder,a as default};