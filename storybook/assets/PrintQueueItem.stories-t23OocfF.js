import{t as e}from"./cx-Bi0ZEjD9.js";import{t}from"./Badge-Cp196b4x.js";import{t as n}from"./Button-NgOCMO6N.js";import{t as r}from"./Icon-BxICEHc0.js";import{t as i}from"./QuantityStepper-Df8YEKE3.js";import{t as a}from"./jsx-runtime-2GNJ6dy-.js";var o=a(),s={pending:[`amber`,`À imprimer`],printed:[`leaf`,`Imprimée`],error:[`danger`,`Échec`]};function c({product:a,type:c,reason:l,copies:u=1,onCopiesChange:d,copiesReadOnly:f=!1,status:p=`pending`,blocked:m,onPrint:h,labels:g,className:_,id:v,"data-testid":y}){let[b,x]=s[p],S=!!m;return(0,o.jsxs)(`div`,{className:e(`kl-print`,S&&`is-blocked`,_),id:v,"data-testid":y,children:[(0,o.jsx)(r,{name:S?`lock`:`printer`,size:24}),(0,o.jsxs)(`div`,{children:[(0,o.jsx)(`b`,{children:a}),(0,o.jsxs)(`small`,{children:[c,` · `,l]}),S&&(0,o.jsxs)(`span`,{className:`kl-print__why caption`,children:[(0,o.jsx)(r,{name:`alert`,size:16}),m]})]}),(0,o.jsx)(t,{tone:S?`amber`:b,icon:S?`lock`:void 0,children:S?g?.blocked??`Bloquée`:g?.[p]??x}),f?(0,o.jsxs)(`span`,{className:`kl-print__copies`,"data-testid":`print-copies`,children:[g?.copies??`Exemplaires`,` : `,(0,o.jsx)(`b`,{children:u})]}):(0,o.jsx)(i,{...d?{value:u}:{defaultValue:u},onChange:d,min:1,label:g?.copies??`Exemplaires`}),!S&&(0,o.jsx)(n,{variant:p===`pending`?`primary`:`secondary`,onClick:h,children:p===`pending`?g?.print??`Imprimer`:p===`error`?g?.retry??`Réessayer`:g?.reprint??`Réimprimer`})]})}c.__docgenInfo={description:``,methods:[],displayName:`PrintQueueItem`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},product:{required:!0,tsType:{name:`string`},description:``},type:{required:!0,tsType:{name:`string`},description:``},reason:{required:!0,tsType:{name:`string`},description:``},copies:{required:!1,tsType:{name:`number`},description:"Number of copies. With `onCopiesChange` it is controlled; alone it is the initial value.",defaultValue:{value:`1`,computed:!1}},onCopiesChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(copies: number) => void`,signature:{arguments:[{type:{name:`number`},name:`copies`}],return:{name:`void`}}},description:`Called with the new count when the stepper changes.`},copiesReadOnly:{required:!1,tsType:{name:`boolean`},description:`Shows the count as text, without stepper (for example once the job is printed).`,defaultValue:{value:`false`,computed:!1}},status:{required:!1,tsType:{name:`union`,raw:`'pending' | 'printed' | 'error'`,elements:[{name:`literal`,value:`'pending'`},{name:`literal`,value:`'printed'`},{name:`literal`,value:`'error'`}]},description:``,defaultValue:{value:`'pending'`,computed:!1}},blocked:{required:!1,tsType:{name:`string`},description:"Blocked: the label cannot print yet (for example « Prix à valider »). Shows this reason with\na warning badge and no print action. Takes precedence over `status`."},onPrint:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``},labels:{required:!1,tsType:{name:`PrintQueueItemTexts`},description:`Visible text overrides (French defaults).`}}};var l={title:`Pricing and labels/PrintQueueItem`,component:c,tags:[`autodocs`]},u={args:{product:`Lentilles vertes`,type:`Bac`,reason:`nouveau prix`,copies:1}},d={args:{product:`Muesli maison`,type:`Reconditionné`,reason:`réception`,copies:12,status:`printed`}},f={args:{product:`Lentilles vertes`,type:`Bac`,reason:`nouveau prix`,status:`error`}},p={args:{product:`Tomates cœur de bœuf`,type:`Bac`,reason:`nouveau prix`,blocked:`Prix à valider`}},m={args:{...u.args,copies:4,copiesReadOnly:!0,status:`printed`}};u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    type: 'Bac',
    reason: 'nouveau prix',
    copies: 1
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Muesli maison',
    type: 'Reconditionné',
    reason: 'réception',
    copies: 12,
    status: 'printed'
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    type: 'Bac',
    reason: 'nouveau prix',
    status: 'error'
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Tomates cœur de bœuf',
    type: 'Bac',
    reason: 'nouveau prix',
    blocked: 'Prix à valider'
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    ...Pending.args,
    copies: 4,
    copiesReadOnly: true,
    status: 'printed'
  }
}`,...m.parameters?.docs?.source}}};var h=[`Pending`,`Printed`,`Failed`,`Blocked`,`CopiesReadOnly`];export{p as Blocked,m as CopiesReadOnly,f as Failed,u as Pending,d as Printed,h as __namedExportsOrder,l as default};