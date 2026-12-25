import{t as e}from"./Grid-NoUgdWdt.js";import{n as t}from"./CategoryIllustration-B6Be0txc.js";import{t as n}from"./CategoryTile-BG7AEuOf.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=r(),a={title:`Storefront/CategoryTile`,component:n,tags:[`autodocs`],args:{label:`Fruits`,category:`fruits`,href:`#/fruits`,count:24}},o={},s={args:{count:void 0}},c={render:()=>(0,i.jsx)(e,{min:`size-card-w`,gap:4,children:t.map((e,t)=>(0,i.jsx)(n,{label:e,category:e,href:`#/`+e,count:t*3+1},e))})};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    count: undefined
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  render: () => <Grid min="size-card-w" gap={4}>
      {storeCategories.map((c, i) => <CategoryTile key={c} label={c} category={c} href={'#/' + c} count={i * 3 + 1} />)}
    </Grid>
}`,...c.parameters?.docs?.source}}};var l=[`Default`,`WithoutCount`,`Rayons`];export{o as Default,c as Rayons,s as WithoutCount,l as __namedExportsOrder,a as default};