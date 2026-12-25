import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=e(t(),1),a=r();function o({label:e,checked:t,defaultChecked:r=!1,onChange:o,disabled:s,className:c,id:l,"data-testid":u}){let[d,f]=(0,i.useState)(r),p=t??d;return(0,a.jsxs)(`button`,{type:`button`,role:`switch`,"aria-checked":p,disabled:s,className:n(`kl-toggle`,c),id:l,"data-testid":u,onClick:()=>{f(!p),o?.(!p)},children:[(0,a.jsx)(`span`,{className:`kl-toggle__track`,children:(0,a.jsx)(`span`,{})}),e]})}o.__docgenInfo={description:``,methods:[],displayName:`Toggle`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},label:{required:!0,tsType:{name:`string`},description:``},checked:{required:!1,tsType:{name:`boolean`},description:``},defaultChecked:{required:!1,tsType:{name:`boolean`},description:``,defaultValue:{value:`false`,computed:!1}},onChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(v: boolean) => void`,signature:{arguments:[{type:{name:`boolean`},name:`v`}],return:{name:`void`}}},description:``},disabled:{required:!1,tsType:{name:`boolean`},description:``}}};var s={title:`Forms/Toggle`,component:o,tags:[`autodocs`]},c={args:{label:`Imprimer le ticket`,defaultChecked:!0}},l={args:{label:`Tiroir automatique`}},u={args:{label:`Tiroir automatique`,disabled:!0}};c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Imprimer le ticket',
    defaultChecked: true
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Tiroir automatique'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Tiroir automatique',
    disabled: true
  }
}`,...u.parameters?.docs?.source}}};var d=[`On`,`Off`,`Disabled`];export{u as Disabled,l as Off,c as On,d as __namedExportsOrder,s as default};