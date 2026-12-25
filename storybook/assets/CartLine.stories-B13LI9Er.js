import{t as e}from"./Panel-DF9Lzmc9.js";import{t}from"./CartLine-CovzJTci.js";import{t as n}from"./jsx-runtime-2GNJ6dy-.js";var r=n(),i={title:`Storefront/CartLine`,component:t,tags:[`autodocs`]},a={args:{name:`Pommes Gala`,category:`fruits`,unit:`pièce`,unitPrice:125e4,quantity:2,lineTotal:25e5}},o={args:{name:`Lentilles vertes du Puy`,category:`vrac-sale`,unit:`kg`,unitPrice:63e5,weightOptions:[{value:250,label:`250 g`},{value:500,label:`500 g`},{value:1e3,label:`1 kg`}],weight:500,estimated:!0,lineTotal:315e4}},s={args:{name:`x`,lineTotal:0},render:()=>(0,r.jsxs)(e,{title:`Panier`,children:[(0,r.jsx)(t,{name:`Pommes Gala`,category:`fruits`,quantity:1,unit:`pièce`,unitPrice:125e4,lineTotal:125e4}),(0,r.jsx)(t,{name:`Carottes`,category:`legumes`,quantity:3,unit:`kg`,unitPrice:21e5,lineTotal:63e5})]})};a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Pommes Gala',
    category: 'fruits',
    unit: 'pièce',
    unitPrice: 1_250_000,
    quantity: 2,
    lineTotal: 2_500_000
  }
}`,...a.parameters?.docs?.source}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes du Puy',
    category: 'vrac-sale',
    unit: 'kg',
    unitPrice: 6_300_000,
    weightOptions: [{
      value: 250,
      label: '250 g'
    }, {
      value: 500,
      label: '500 g'
    }, {
      value: 1000,
      label: '1 kg'
    }],
    weight: 500,
    estimated: true,
    lineTotal: 3_150_000
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'x',
    lineTotal: 0
  },
  render: () => <Panel title="Panier">
      <CartLine name="Pommes Gala" category="fruits" quantity={1} unit="pièce" unitPrice={1_250_000} lineTotal={1_250_000} />
      <CartLine name="Carottes" category="legumes" quantity={3} unit="kg" unitPrice={2_100_000} lineTotal={6_300_000} />
    </Panel>
}`,...s.parameters?.docs?.source}}};var c=[`Counted`,`Weighed`,`InAPanel`];export{a as Counted,s as InAPanel,o as Weighed,c as __namedExportsOrder,i as default};