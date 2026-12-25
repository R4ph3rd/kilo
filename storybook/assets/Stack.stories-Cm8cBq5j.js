import{t as e}from"./Badge-Cp196b4x.js";import{t}from"./Stack-DeZ1yU4G.js";import{t as n}from"./jsx-runtime-2GNJ6dy-.js";var r=n(),i={title:`Layout/Stack`,component:t,tags:[`autodocs`]},a=({children:t})=>(0,r.jsx)(e,{tone:`lilac`,children:t}),o={render:e=>(0,r.jsxs)(t,{...e,children:[(0,r.jsx)(a,{children:`Un`}),(0,r.jsx)(a,{children:`Deux`}),(0,r.jsx)(a,{children:`Trois`})]}),args:{gap:3}},s={render:()=>(0,r.jsx)(t,{gap:4,maxWidth:`size-form-w`,children:(0,r.jsx)(a,{children:`Un formulaire ne s'étire pas sur toute la page`})})};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  render: args => <Stack {...args}>
      <Box>Un</Box>
      <Box>Deux</Box>
      <Box>Trois</Box>
    </Stack>,
  args: {
    gap: 3
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  render: () => <Stack gap={4} maxWidth="size-form-w">
      <Box>Un formulaire ne s'étire pas sur toute la page</Box>
    </Stack>
}`,...s.parameters?.docs?.source},description:{story:"Capped form width (`size-form-w`).",...s.parameters?.docs?.description}}};var c=[`Default`,`CappedWidth`];export{s as CappedWidth,o as Default,c as __namedExportsOrder,i as default};