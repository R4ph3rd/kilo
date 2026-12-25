import{t as e}from"./Grid-NoUgdWdt.js";import{t}from"./ProductTile-B0Ns4iaH.js";import{t as n}from"./jsx-runtime-2GNJ6dy-.js";var r=n(),i={title:`Checkout/ProductTile`,component:t,tags:[`autodocs`]},a={args:{name:`Lentilles vertes`,price:63e5,category:`bulk`,reason:`top`}},o={args:{name:`Tomates cœur de bœuf`,price:395e4,category:`produce`,reason:`expiring`,stock:`low`}},s={args:{name:`Clémentines`,price:42e5,category:`fruit`,reason:`new`,selected:!0}},c={args:{name:`Flocons d’avoine`,price:31e5,category:`dry`,pinned:!0}},l={args:{name:`Courge butternut`,price:28e5,category:`produce`,stock:`out`}},u={args:{name:`Savon d’Alep`,price:49e5,unit:`pièce`,category:`dry`}},d={args:{name:`Amandes entières`,price:124e5,category:`dry`,reason:`top`,reasonLabel:`Top de la semaine`}},f=[`Lentilles vertes`,`Clémentines`,`Tomates`,`Flocons d’avoine`,`Courge`,`Riz`,`Pommes`,`Amandes`];function p({width:n}){return(0,r.jsx)(`div`,{style:{width:n,maxWidth:`100%`},children:(0,r.jsx)(e,{min:`size-tile-w`,gap:3,children:f.map(e=>(0,r.jsx)(t,{name:e,price:42e5,fluid:!0},e))})})}var m={args:{name:`Grille`,price:0},render:()=>(0,r.jsx)(p,{width:1280})},h={args:{name:`Grille`,price:0},render:()=>(0,r.jsx)(p,{width:1024})};a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    price: 6_300_000,
    category: 'bulk',
    reason: 'top'
  }
}`,...a.parameters?.docs?.source}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Tomates cœur de bœuf',
    price: 3_950_000,
    category: 'produce',
    reason: 'expiring',
    stock: 'low'
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Clémentines',
    price: 4_200_000,
    category: 'fruit',
    reason: 'new',
    selected: true
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Flocons d’avoine',
    price: 3_100_000,
    category: 'dry',
    pinned: true
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Courge butternut',
    price: 2_800_000,
    category: 'produce',
    stock: 'out'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Savon d’Alep',
    price: 4_900_000,
    unit: 'pièce',
    category: 'dry'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Amandes entières',
    price: 12_400_000,
    category: 'dry',
    reason: 'top',
    reasonLabel: 'Top de la semaine'
  }
}`,...d.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Grille',
    price: 0
  },
  render: () => <FluidGrid width={1280} />
}`,...m.parameters?.docs?.source},description:{story:'Fluid tiles in `Grid min="size-tile-w"` at 1280 px: columns stretch to fill, no overlap.',...m.parameters?.docs?.description}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Grille',
    price: 0
  },
  render: () => <FluidGrid width={1024} />
}`,...h.parameters?.docs?.source},description:{story:`Same grid at 1024 px.`,...h.parameters?.docs?.description}}};var g=[`BulkTop`,`LowStock`,`Selected`,`Pinned`,`OutOfStock`,`PerPiece`,`DynamicWithReasonLabel`,`FluidGrid1280`,`FluidGrid1024`];export{a as BulkTop,d as DynamicWithReasonLabel,h as FluidGrid1024,m as FluidGrid1280,o as LowStock,l as OutOfStock,u as PerPiece,c as Pinned,s as Selected,g as __namedExportsOrder,i as default};