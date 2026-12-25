import{t as e}from"./TextField-u6p-VPy3.js";var t={title:`Forms/TextField`,component:e,tags:[`autodocs`]},n={args:{label:`N° de lot`,required:!0,defaultValue:`L2411-07`,hint:`Lu dans le code`}},r={args:{label:`DLC / DDM`,required:!0,placeholder:`JJ/MM/AAAA`,error:`Obligatoire pour un produit emballé`}},i={args:{label:`Prix du colis HT`,suffix:`€`,inputMode:`decimal`,defaultValue:`38,00`}},a={args:{label:`Quantité reçue`,hideLabel:!0,description:`En grammes`,defaultValue:`500`}};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'N° de lot',
    required: true,
    defaultValue: 'L2411-07',
    hint: 'Lu dans le code'
  }
}`,...n.parameters?.docs?.source}}},r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'DLC / DDM',
    required: true,
    placeholder: 'JJ/MM/AAAA',
    error: 'Obligatoire pour un produit emballé'
  }
}`,...r.parameters?.docs?.source}}},i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Prix du colis HT',
    suffix: '€',
    inputMode: 'decimal',
    defaultValue: '38,00'
  }
}`,...i.parameters?.docs?.source}}},a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Quantité reçue',
    hideLabel: true,
    description: 'En grammes',
    defaultValue: '500'
  }
}`,...a.parameters?.docs?.source},description:{story:`Inline edit in a table cell: the label stays the accessible name, the description is read after it.`,...a.parameters?.docs?.description}}};var o=[`Hint`,`Error`,`Suffix`,`HiddenLabel`];export{r as Error,a as HiddenLabel,n as Hint,i as Suffix,o as __namedExportsOrder,t as default};