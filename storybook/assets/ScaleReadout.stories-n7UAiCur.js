import{t as e}from"./cx-Bi0ZEjD9.js";import{t}from"./Badge-Cp196b4x.js";import{t as n}from"./Button-NgOCMO6N.js";import{o as r}from"./eur-CMeyYFEg.js";import{t as i}from"./Icon-BxICEHc0.js";import{t as a}from"./IconButton-s4AMYc-k.js";import{t as o}from"./jsx-runtime-2GNJ6dy-.js";var s=o(),c=1e3;function l(e){if(!Number.isSafeInteger(e)||e<0)throw TypeError(`grams must be a non-negative integer, got ${String(e)}`);let t=e%c;return`${(e-t)/c},${String(t).padStart(3,`0`)}`}var u={stable:{tone:`leaf`,icon:`check`,badge:`Poids stable`},settling:{tone:`amber`,icon:`clock`,badge:`En cours de pesée`,hint:`Attendez que le poids se stabilise.`},disconnected:{tone:`danger`,icon:`offline`,badge:`Balance déconnectée`,hint:`Aucune pesée reçue : vérifiez le câble et l’alimentation de la balance.`}};function d({product:o,weight:c,grams:d,tare:f,tareGrams:p,pricePerKg:m,total:h=0,state:g,stable:_=!0,onAdd:v,actionLabel:y=`Ajouter au ticket`,onWeightDoubleClick:b,onManualEntry:x,manualEntryLabel:S=`Saisir le poids`,className:C,id:w,"data-testid":T}){let E=g??(_?`stable`:`settling`),D=u[E],O=c??(d===void 0?``:l(d)),k=f??(p===void 0?`0,000`:l(p));return(0,s.jsxs)(`section`,{className:e(`kl-scale`,C),id:w,"data-testid":T,"data-state":E,"aria-label":`Balance`,children:[(0,s.jsxs)(`div`,{className:`kl-scale__head`,children:[(0,s.jsxs)(`span`,{children:[(0,s.jsx)(i,{name:`scale`}),o]}),(0,s.jsx)(t,{tone:D.tone,icon:D.icon,children:D.badge})]}),(0,s.jsxs)(`div`,{className:`kl-scale__reading`,children:[(0,s.jsxs)(`output`,{className:`display-xl`,...b&&{role:`button`,tabIndex:0,onDoubleClick:b,onKeyDown:e=>{e.key===`Enter`&&b()}},children:[E===`disconnected`?`—`:O,(0,s.jsx)(`small`,{children:` kg`})]}),x&&(0,s.jsx)(a,{icon:`edit`,label:S,variant:`secondary`,onClick:x})]}),(0,s.jsxs)(`dl`,{children:[(0,s.jsxs)(`div`,{children:[(0,s.jsx)(`dt`,{children:`Tare`}),(0,s.jsxs)(`dd`,{children:[k,` kg`]})]}),(0,s.jsxs)(`div`,{children:[(0,s.jsx)(`dt`,{children:`Prix au kilo`}),(0,s.jsx)(`dd`,{children:r(m)})]}),(0,s.jsxs)(`div`,{children:[(0,s.jsx)(`dt`,{children:`À payer`}),(0,s.jsx)(`dd`,{children:E===`stable`?r(h):`—`})]})]}),D.hint&&(0,s.jsx)(`p`,{className:`kl-scale__hint`,"aria-live":`polite`,children:D.hint}),v&&(0,s.jsx)(n,{variant:`pay`,size:`lg`,block:!0,disabled:E!==`stable`,onClick:v,children:y})]})}d.__docgenInfo={description:``,methods:[],displayName:`ScaleReadout`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},product:{required:!0,tsType:{name:`string`},description:``},weight:{required:!1,tsType:{name:`string`},description:`Weight in kg exactly as read from the scale, already formatted (never rounded here).`},grams:{required:!1,tsType:{name:`number`},description:"Weight in integer grams, displayed as kg with three decimals by exact integer division. Use instead of `weight`."},tare:{required:!1,tsType:{name:`string`},description:`Container weight in kg, exactly as read.`},tareGrams:{required:!1,tsType:{name:`number`},description:"Container weight in integer grams (see `grams`)."},pricePerKg:{required:!0,tsType:{name:`number`},description:`Integer micro-euros.`},total:{required:!1,tsType:{name:`number`},description:`Integer micro-euros. Hidden unless the weight is stable.`,defaultValue:{value:`0`,computed:!1}},state:{required:!1,tsType:{name:`union`,raw:`'stable' | 'settling' | 'disconnected'`,elements:[{name:`literal`,value:`'stable'`},{name:`literal`,value:`'settling'`},{name:`literal`,value:`'disconnected'`}]},description:"`stable`, `settling` (weight still moving) or `disconnected` (no reading). Wins over `stable`."},stable:{required:!1,tsType:{name:`boolean`},description:"Legacy switch: `false` means `settling`.",defaultValue:{value:`true`,computed:!1}},onAdd:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:`Action button (validation). Absent: no button is rendered.`},actionLabel:{required:!1,tsType:{name:`string`},description:`Action button text (French default).`,defaultValue:{value:`'Ajouter au ticket'`,computed:!1}},onWeightDoubleClick:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:`Double-click on the weight value (typed-weight entry on trial stores). When set the value
becomes focusable (role button, tabIndex 0) and Enter triggers it too; unset: not focusable.`},onManualEntry:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:`Icon-only « Saisir le poids » button right next to the weight value (typed-weight entry on trial stores). Absent: no button.`},manualEntryLabel:{required:!1,tsType:{name:`string`},description:`Accessible name of the manual entry button.`,defaultValue:{value:`'Saisir le poids'`,computed:!1}}}};var f={title:`Checkout/ScaleReadout`,component:d,tags:[`autodocs`]},p={args:{product:`Lentilles vertes`,weight:`0,742`,pricePerKg:63e5,total:467e4,onWeightDoubleClick:()=>void 0}},m={args:{product:`Lentilles vertes`,weight:`0,742`,pricePerKg:63e5,total:467e4}},h={args:{product:`Lentilles vertes`,weight:`0,738`,pricePerKg:63e5,total:465e4,stable:!1}},g={args:{product:`Lentilles vertes`,weight:`0,742`,tare:`0,412`,pricePerKg:63e5,total:467e4}},_={args:{product:`Lentilles vertes`,pricePerKg:63e5,state:`disconnected`}},v={args:{product:`Lentilles vertes`,grams:742,tareGrams:412,pricePerKg:63e5,total:467e4}},y={args:{product:`Lentilles vertes`,weight:`0,742`,pricePerKg:63e5,total:467e4}},b={args:{product:`Lentilles vertes`,grams:742,pricePerKg:63e5,total:4675e3,onAdd:()=>void 0,onManualEntry:()=>void 0}};p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    weight: '0,742',
    pricePerKg: 6_300_000,
    total: 4_670_000,
    onWeightDoubleClick: () => undefined
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    weight: '0,742',
    pricePerKg: 6_300_000,
    total: 4_670_000
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    weight: '0,738',
    pricePerKg: 6_300_000,
    total: 4_650_000,
    stable: false
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    weight: '0,742',
    tare: '0,412',
    pricePerKg: 6_300_000,
    total: 4_670_000
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    pricePerKg: 6_300_000,
    state: 'disconnected'
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    grams: 742,
    tareGrams: 412,
    pricePerKg: 6_300_000,
    total: 4_670_000
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    weight: '0,742',
    pricePerKg: 6_300_000,
    total: 4_670_000
  }
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    grams: 742,
    pricePerKg: 6_300_000,
    total: 4_675_000,
    onAdd: () => undefined,
    onManualEntry: () => undefined
  }
}`,...b.parameters?.docs?.source}}};var x=[`TypedWeightDoubleClick`,`Stable`,`Settling`,`WithTare`,`Disconnected`,`FromGrams`,`NoAction`,`ManualEntryButton`];export{_ as Disconnected,v as FromGrams,b as ManualEntryButton,y as NoAction,h as Settling,m as Stable,p as TypedWeightDoubleClick,g as WithTare,x as __namedExportsOrder,f as default};