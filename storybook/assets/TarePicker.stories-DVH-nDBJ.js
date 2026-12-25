import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./TextField-u6p-VPy3.js";import{t as i}from"./jsx-runtime-2GNJ6dy-.js";var a=e(t(),1),o=i(),s=`bag-kraft`,c=`bag-plastic`,l={kraft:`Sac kraft`,plastic:`Sac plastique`,tareOf:e=>`${e} g`};function u({containers:e,value:t,onChange:i,bags:u,labels:d,typedTare:f,className:p,id:m,"data-testid":h}){let[g,_]=(0,a.useState)(t??e[0]?.id),[v,y]=(0,a.useState)(t);t!==v&&(y(t),t!==void 0&&_(t));let b={...l,...d},x=[];u?.kraftGrams!==void 0&&x.push({id:s,label:b.kraft,tare:b.tareOf(u.kraftGrams)}),u?.plasticGrams!==void 0&&x.push({id:c,label:b.plastic,tare:b.tareOf(u.plasticGrams)});let S=+(e[0]?.id===`none`),C=[...e.slice(0,S),...x,...e.slice(S)];return(0,o.jsxs)(`div`,{className:n(`kl-tare`,p),id:m,"data-testid":h,children:[(0,o.jsx)(`div`,{className:`kl-tare__options`,role:`radiogroup`,"aria-label":`Contenant`,children:C.map(e=>(0,o.jsxs)(`button`,{type:`button`,role:`radio`,"aria-checked":g===e.id,onClick:()=>{_(e.id),i?.(e.id)},children:[(0,o.jsx)(`b`,{children:e.label}),(0,o.jsx)(`small`,{children:e.tare})]},e.id))}),f&&(0,o.jsx)(r,{label:f.label,suffix:f.suffix??`kg`,inputMode:`decimal`,value:f.value,error:f.error,onChange:e=>f.onChange(e.target.value)})]})}u.__docgenInfo={description:``,methods:[],displayName:`TarePicker`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},containers:{required:!0,tsType:{name:`Array`,elements:[{name:`TareContainer`}],raw:`TareContainer[]`},description:``},value:{required:!1,tsType:{name:`string`},description:``},onChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(id: string) => void`,signature:{arguments:[{type:{name:`string`},name:`id`}],return:{name:`void`}}},description:``},bags:{required:!1,tsType:{name:`TareBags`},description:"Kraft and plastic bag options, placed right after the container with id `none` (or first). Selecting one calls `onChange` with `bag-kraft` or `bag-plastic`."},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`TarePickerLabels`}],raw:`Partial<TarePickerLabels>`},description:``},typedTare:{required:!1,tsType:{name:`TypedTare`},description:`Free tare entry under the options, exactly as wide as the picker (and the ScaleReadout).`}}};var d={title:`Checkout/TarePicker`,component:u,tags:[`autodocs`]},f={args:{containers:[{id:`a`,label:`Sachet kraft`,tare:`0,008 kg`},{id:`b`,label:`Bocal 1 L`,tare:`0,412 kg`},{id:`c`,label:`Bocal 0,5 L`,tare:`0,265 kg`},{id:`d`,label:`Saisir`,tare:`Tare libre`}]}},p={args:{...f.args,value:`c`}},m={args:{containers:[{id:`none`,label:`Sans contenant`,tare:`0 g`},{id:`jar`,label:`Bocal 1 L`,tare:`412 g`}],bags:{kraftGrams:20,plasticGrams:8},value:`bag-kraft`,typedTare:{label:`Tare saisie`,value:``,onChange:()=>void 0}}};f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    containers: [{
      id: 'a',
      label: 'Sachet kraft',
      tare: '0,008 kg'
    }, {
      id: 'b',
      label: 'Bocal 1 L',
      tare: '0,412 kg'
    }, {
      id: 'c',
      label: 'Bocal 0,5 L',
      tare: '0,265 kg'
    }, {
      id: 'd',
      label: 'Saisir',
      tare: 'Tare libre'
    }]
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    value: 'c'
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    containers: [{
      id: 'none',
      label: 'Sans contenant',
      tare: '0 g'
    }, {
      id: 'jar',
      label: 'Bocal 1 L',
      tare: '412 g'
    }],
    bags: {
      kraftGrams: 20,
      plasticGrams: 8
    },
    value: 'bag-kraft',
    typedTare: {
      label: 'Tare saisie',
      value: '',
      onChange: () => undefined
    }
  }
}`,...m.parameters?.docs?.source}}};var h=[`Default`,`Controlled`,`WithBags`];export{p as Controlled,f as Default,m as WithBags,h as __namedExportsOrder,d as default};