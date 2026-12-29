import{s as e}from"./iframe-3GeUkZ47.js";import{t}from"./react-CU92pqRo.js";import{t as n}from"./ActionFeedback-DZ8WN5os.js";import{t as r}from"./Button-Bo__RK0j.js";import{t as i}from"./Inline-BHUhL8Wm.js";import{t as a}from"./jsx-runtime-DKNKS0Fp.js";var o=e(t(),1),s=a(),c={title:`Feedback/ActionFeedback`,component:n,tags:[`autodocs`]},l={args:{message:`Prix de « Abricots » enregistré`}},u={args:{tone:`error`,message:`Prix minimal : 5,70 €/kg`}};function d(){let[e,t]=(0,o.useState)(0),[a,c]=(0,o.useState)(null);return(0,s.jsxs)(i,{gap:3,children:[(0,s.jsx)(r,{variant:`primary`,onClick:()=>{c(`Prix enregistré`),t(e+1)},children:`Enregistrer`}),(0,s.jsx)(n,{message:a,triggerKey:e,onDismiss:()=>c(null)})]})}var f={args:{},render:()=>(0,s.jsx)(d,{})};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    message: 'Prix de « Abricots » enregistré'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    tone: 'error',
    message: 'Prix minimal : 5,70 €/kg'
  }
}`,...u.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {},
  render: () => <NextToButton />
}`,...f.parameters?.docs?.source},description:{story:`Click: the confirmation appears beside the button, then goes away after 2,5 s.`,...f.parameters?.docs?.description}}};var p=[`Success`,`Error`,`NextToTheButton`];export{u as Error,f as NextToTheButton,l as Success,p as __namedExportsOrder,c as default};