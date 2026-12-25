import{t as e}from"./TextArea-k1Ma-hpY.js";var t={title:`Forms/TextArea`,component:e,tags:[`autodocs`],args:{label:`Description en boutique`}},n={args:{hint:`Visible par les clients.`}},r={args:{maxLength:500,defaultValue:`Lentilles vertes du Puy, en vrac.`}},i={args:{error:`La description est trop courte.`,required:!0}},a={args:{disabled:!0,defaultValue:`Non modifiable.`}};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: {
    hint: 'Visible par les clients.'
  }
}`,...n.parameters?.docs?.source}}},r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`{
  args: {
    maxLength: 500,
    defaultValue: 'Lentilles vertes du Puy, en vrac.'
  }
}`,...r.parameters?.docs?.source}}},i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  args: {
    error: 'La description est trop courte.',
    required: true
  }
}`,...i.parameters?.docs?.source}}},a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true,
    defaultValue: 'Non modifiable.'
  }
}`,...a.parameters?.docs?.source}}};var o=[`Default`,`WithCounter`,`Error`,`Disabled`];export{n as Default,a as Disabled,i as Error,r as WithCounter,o as __namedExportsOrder,t as default};