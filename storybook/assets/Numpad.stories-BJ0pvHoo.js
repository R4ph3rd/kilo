import{t as e}from"./Numpad-CHuRpPnR.js";var t={title:`Forms/Numpad`,component:e,tags:[`autodocs`]},n={args:{label:`Montant libre`,defaultValue:`4,50`}},r={args:{label:`Poids`,unit:`kg`,decimals:3}},i={args:{label:`Code PIN`,mask:!0,allowDecimal:!1,maxLength:6,defaultValue:`123`}},a={args:{label:`Quantité`,unit:`u`,allowDecimal:!1}},o={args:{label:`Code affiché sur la caisse`,codeLength:6}},s={args:{label:`Code affiché sur la caisse`,codeLength:6,defaultValue:`4829`}},c={args:{label:`Code affiché sur la caisse`,codeLength:6,defaultValue:`482913`,error:`Code incorrect ou expiré. Demandez un nouveau code sur la caisse principale.`}},l={args:{label:`Code affiché sur la caisse`,codeLength:6,defaultValue:`482913`,disabled:!0}};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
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
}`,...a.parameters?.docs?.source}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Code affiché sur la caisse',
    codeLength: 6
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Code affiché sur la caisse',
    codeLength: 6,
    defaultValue: '4829'
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Code affiché sur la caisse',
    codeLength: 6,
    defaultValue: '482913',
    error: 'Code incorrect ou expiré. Demandez un nouveau code sur la caisse principale.'
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Code affiché sur la caisse',
    codeLength: 6,
    defaultValue: '482913',
    disabled: true
  }
}`,...l.parameters?.docs?.source}}};var u=[`FreeAmount`,`Weight`,`MaskedPin`,`IntegerOnly`,`JoinCodeEmpty`,`JoinCodePartial`,`JoinCodeError`,`Disabled`];export{l as Disabled,n as FreeAmount,a as IntegerOnly,o as JoinCodeEmpty,c as JoinCodeError,s as JoinCodePartial,i as MaskedPin,r as Weight,u as __namedExportsOrder,t as default};