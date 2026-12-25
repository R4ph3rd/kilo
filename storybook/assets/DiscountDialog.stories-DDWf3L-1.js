import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./Banner-Dm3IlKVE.js";import{l as r,o as i}from"./eur-CMeyYFEg.js";import{t as a}from"./Chip-CcTDrsyo.js";import{t as o}from"./Dialog-DIeCknti.js";import{t as s}from"./Numpad-azpz5V9b.js";import{t as c}from"./SegmentedControl-CKtyI1VT.js";import{t as l}from"./jsx-runtime-2GNJ6dy-.js";var u=e(t(),1),d=l();function f({mode:e,value:t,onModeChange:l,onValueChange:f,preview:p,error:m,inline:h,presets:g,onConfirm:_,onCancel:v,className:y,id:b,"data-testid":x}){let S=r(t)===0,[C,w]=(0,u.useState)(null),T=g?.find(n=>n.id===C&&n.mode===e&&n.value===t);return(0,d.jsx)(o,{title:`Remise sur le ticket`,confirmLabel:p!==void 0&&!S?`Appliquer −${i(p)}`:`Appliquer la remise`,confirmDisabled:S||!!m,inline:h,onConfirm:()=>_?.(T?{id:T.id,label:T.label}:void 0),onCancel:v,className:y,id:b,"data-testid":x,children:(0,d.jsxs)(`div`,{className:`kl-stack`,children:[(0,d.jsx)(c,{block:!0,label:`Type de remise`,value:e,onChange:e=>l(e),options:[{value:`percent`,label:`Pourcentage`,icon:`percent`},{value:`amount`,label:`Montant`,icon:`cash`}]}),g&&g.length>0&&(0,d.jsx)(`div`,{className:`kl-discount__presets`,role:`group`,"aria-label":`Remises prédéfinies`,children:g.map(e=>(0,d.jsx)(a,{selected:T?.id===e.id,onChange:()=>{w(e.id),l(e.mode),f(e.value)},children:e.label},e.id))}),(0,d.jsx)(s,{label:e===`percent`?`Remise en pourcentage`:`Remise en euros`,unit:e===`percent`?`%`:`€`,maxIntegerDigits:e===`percent`?3:void 0,value:t,onChange:f}),m&&(0,d.jsx)(n,{tone:`danger`,title:m}),!m&&p!==void 0&&!S&&(0,d.jsxs)(`p`,{className:`kl-discount__preview`,"aria-live":`polite`,children:[`Remise appliquée : −`,i(p)]})]})})}f.__docgenInfo={description:"Discount on the open ticket: percent or amount. Presentational: the app computes `preview`.",methods:[],displayName:`DiscountDialog`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},mode:{required:!0,tsType:{name:`union`,raw:`'percent' | 'amount'`,elements:[{name:`literal`,value:`'percent'`},{name:`literal`,value:`'amount'`}]},description:``},value:{required:!0,tsType:{name:`string`},description:"Numpad string with the French comma, for example `10` or `2,50`."},onModeChange:{required:!0,tsType:{name:`signature`,type:`function`,raw:`(mode: DiscountMode) => void`,signature:{arguments:[{type:{name:`union`,raw:`'percent' | 'amount'`,elements:[{name:`literal`,value:`'percent'`},{name:`literal`,value:`'amount'`}]},name:`mode`}],return:{name:`void`}}},description:``},onValueChange:{required:!0,tsType:{name:`signature`,type:`function`,raw:`(value: string) => void`,signature:{arguments:[{type:{name:`string`},name:`value`}],return:{name:`void`}}},description:``},preview:{required:!1,tsType:{name:`number`},description:`Discount that results from the entry, integer micro-euros, computed by the app.`},error:{required:!1,tsType:{name:`string`},description:`Why the entry is refused (for example « Remise maximale : 30 % »). Blocks confirmation.`},inline:{required:!1,tsType:{name:`boolean`},description:`Render without the scrim (documentation or embedding).`},presets:{required:!1,tsType:{name:`Array`,elements:[{name:`DiscountPreset`}],raw:`DiscountPreset[]`},description:`Named presets (for example Anti-gaspi 50 %), shown as chips between the mode switch and the keypad.`},onConfirm:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(preset?: { id: string; label: string }) => void`,signature:{arguments:[{type:{name:`signature`,type:`object`,raw:`{ id: string; label: string }`,signature:{properties:[{key:`id`,value:{name:`string`,required:!0}},{key:`label`,value:{name:`string`,required:!0}}]}},name:`preset`}],return:{name:`void`}}},description:`Receives the preset still in force (same mode and value as chosen), else undefined.`},onCancel:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``}}};var p={title:`Checkout/DiscountDialog`,component:f,tags:[`autodocs`],args:{inline:!0,onModeChange:()=>{},onValueChange:()=>{}}},m={args:{mode:`percent`,value:`10`,preview:193e4}},h={args:{mode:`amount`,value:`2,50`,preview:25e5}},g={args:{mode:`percent`,value:`50`,preview:4e6,presets:[{id:`gaspi`,label:`Anti-gaspi`,mode:`percent`,value:`50`},{id:`week`,label:`Offre de la semaine`,mode:`percent`,value:`10`},{id:`geste`,label:`Geste commercial`,mode:`amount`,value:`2,50`}]}},_={args:{mode:`percent`,value:``}},v={args:{mode:`percent`,value:`45`,error:`Remise maximale : 30 %`}};m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    mode: 'percent',
    value: '10',
    preview: 1_930_000
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    mode: 'amount',
    value: '2,50',
    preview: 2_500_000
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    mode: 'percent',
    value: '50',
    preview: 4_000_000,
    presets: [{
      id: 'gaspi',
      label: 'Anti-gaspi',
      mode: 'percent',
      value: '50'
    }, {
      id: 'week',
      label: 'Offre de la semaine',
      mode: 'percent',
      value: '10'
    }, {
      id: 'geste',
      label: 'Geste commercial',
      mode: 'amount',
      value: '2,50'
    }]
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    mode: 'percent',
    value: ''
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    mode: 'percent',
    value: '45',
    error: 'Remise maximale : 30 %'
  }
}`,...v.parameters?.docs?.source}}};var y=[`Percent`,`Amount`,`WithPresets`,`Empty`,`Refused`];export{h as Amount,_ as Empty,m as Percent,v as Refused,g as WithPresets,y as __namedExportsOrder,p as default};