import{t as e}from"./Numpad-azpz5V9b.js";var t={title:`Forms/Numpad`,component:e,tags:[`autodocs`]},n={args:{label:`Montant libre`,defaultValue:`4,50`}},r={args:{label:`Poids`,unit:`kg`,decimals:3}},i={args:{label:`Code PIN`,mask:!0,allowDecimal:!1,maxLength:6,defaultValue:`123`}},a={args:{label:`Quantité`,unit:`u`,allowDecimal:!1}};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Montant libre',
    defaultValue: '4,50'
  }
}`,...n.parameters?.docs?.source}}},r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Poids',
    unit: 'kg',
    decimals: 3
  }
}`,...r.parameters?.docs?.source}}},i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Code PIN',
    mask: true,
    allowDecimal: false,
    maxLength: 6,
    defaultValue: '123'
  }
}`,...i.parameters?.docs?.source}}},a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Quantité',
    unit: 'u',
    allowDecimal: false
  }
}`,...a.parameters?.docs?.source}}};var o=[`FreeAmount`,`Weight`,`MaskedPin`,`IntegerOnly`];export{n as FreeAmount,a as IntegerOnly,i as MaskedPin,r as Weight,o as __namedExportsOrder,t as default};