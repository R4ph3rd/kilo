import{t as e}from"./Grid-NoUgdWdt.js";import{n as t,t as n}from"./CategoryIllustration-B6Be0txc.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=r(),a={title:`Storefront/CategoryIllustration`,component:n,tags:[`autodocs`]},o={args:{category:`fruits`,label:`Fruits`}},s={args:{category:`fruits`},render:()=>(0,i.jsx)(e,{min:`size-card-w`,gap:3,children:t.map(e=>(0,i.jsx)(n,{category:e,label:e},e))})};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    category: 'fruits',
    label: 'Fruits'
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    category: 'fruits'
  },
  render: () => <Grid min="size-card-w" gap={3}>
      {storeCategories.map(c => <CategoryIllustration key={c} category={c} label={c} />)}
    </Grid>
}`,...s.parameters?.docs?.source}}};var c=[`One`,`AllCategories`];export{s as AllCategories,o as One,c as __namedExportsOrder,a as default};