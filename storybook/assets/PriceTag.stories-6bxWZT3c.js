import{t as e}from"./Stack-DeZ1yU4G.js";import{t}from"./PriceTag-CT5lPFz2.js";import{t as n}from"./jsx-runtime-2GNJ6dy-.js";var r=n(),i={title:`Storefront/PriceTag`,component:t,tags:[`autodocs`]},a={args:{price:63e5,unit:`kg`}},o={args:{price:125e4,unit:`pièce`}},s={args:{price:8e6,promoPrice:6e6,unit:`kg`}},c={args:{price:149e5,size:`lg`}},l={args:{price:63e5},render:()=>(0,r.jsxs)(e,{gap:4,children:[(0,r.jsx)(t,{price:63e5,unit:`kg`}),(0,r.jsx)(t,{price:125e4,unit:`pièce`}),(0,r.jsx)(t,{price:8e6,promoPrice:6e6,unit:`kg`,size:`lg`})]})};a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    price: 6_300_000,
    unit: 'kg'
  }
}`,...a.parameters?.docs?.source}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    price: 1_250_000,
    unit: 'pièce'
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    price: 8_000_000,
    promoPrice: 6_000_000,
    unit: 'kg'
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    price: 14_900_000,
    size: 'lg'
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    price: 6_300_000
  },
  render: () => <Stack gap={4}>
      <PriceTag price={6_300_000} unit="kg" />
      <PriceTag price={1_250_000} unit="pièce" />
      <PriceTag price={8_000_000} promoPrice={6_000_000} unit="kg" size="lg" />
    </Stack>
}`,...l.parameters?.docs?.source}}};var u=[`PerKilo`,`PerPiece`,`Promo`,`Large`,`All`];export{l as All,c as Large,a as PerKilo,o as PerPiece,s as Promo,u as __namedExportsOrder,i as default};