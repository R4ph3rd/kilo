import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./Badge-Cp196b4x.js";import{t as i}from"./Button-NgOCMO6N.js";import{t as a}from"./Checkbox-C3YcGJAi.js";import{c as o,i as s,o as c}from"./eur-CMeyYFEg.js";import{t as l}from"./QuantityStepper-Df8YEKE3.js";import{t as u}from"./jsx-runtime-2GNJ6dy-.js";var d=e(t(),1),f=u(),p={title:`Retour du ticket {ticket}`,total:`À rembourser`,refundLine:`Rembourser {name}`,quantityOf:`Quantité à rembourser : {name}`,alreadyRefunded:`Déjà remboursée`,selectLines:`Sélectionnez des lignes`,confirm:`Rembourser {amount}`,restock:`Remettre en stock`,refundWith:`Mode de remboursement`},m=(e,t)=>e.replace(/\{(\w+)\}/g,(e,n)=>t[n]??e);function h({ticket:e,lines:t,value:u,defaultValue:h={},onChange:g,onConfirm:_,methods:v,onRefund:y,restock:b,defaultRestock:x=!0,onRestockChange:S,amountOf:C,labels:w,className:T,id:E,"data-testid":D}){let[O,k]=(0,d.useState)(h),A=u??O,j=(e,t)=>{let n={...A,[e]:t};k(n),g?.(n)},[M,N]=(0,d.useState)(x),P=b??M,F={...p,...w},I=(e,t)=>C?C(e.id,t):s(o(e.unitAmount)*t),L=t.reduce((e,t)=>e+I(t,A[t.id]??0),0),R=t.reduce((e,t)=>e+ +((A[t.id]??0)>0),0);return(0,f.jsxs)(`section`,{className:n(`kl-refund`,T),id:E,"data-testid":D,"aria-label":m(F.title,{ticket:e}),children:[(0,f.jsx)(`h3`,{className:`heading`,children:m(F.title,{ticket:e})}),(0,f.jsx)(`ul`,{className:`kl-refund__lines`,children:t.map(e=>{let t=Math.max(0,e.sold-(e.refunded??0)),n=A[e.id]??0;return(0,f.jsxs)(`li`,{className:`kl-refund__row`,children:[(0,f.jsxs)(`div`,{className:`kl-refund__name`,children:[(0,f.jsx)(`b`,{children:e.name}),(0,f.jsx)(`small`,{children:e.detail}),e.marker&&(0,f.jsx)(r,{tone:`amber`,icon:`alert`,className:`kl-line__marker`,children:e.marker})]}),(0,f.jsx)(`div`,{className:`kl-refund__ctl`,children:t===0?(0,f.jsx)(r,{children:F.alreadyRefunded}):e.weighed||t===1?(0,f.jsx)(a,{hideLabel:!0,label:m(F.refundLine,{name:e.name}),checked:n>0,onChange:t=>j(e.id,+!!t.target.checked)}):(0,f.jsx)(l,{label:m(F.quantityOf,{name:e.name}),value:n,min:0,max:t,onChange:t=>j(e.id,t)})}),(0,f.jsx)(`output`,{children:c(I(e,n))})]},e.id)})}),(0,f.jsxs)(`div`,{className:`kl-refund__total`,children:[(0,f.jsx)(`span`,{className:`heading`,children:F.total}),(0,f.jsx)(`output`,{className:`display-lg`,children:c(L)})]}),v?(0,f.jsxs)(f.Fragment,{children:[(0,f.jsx)(a,{label:F.restock,checked:P,onChange:e=>{N(e.target.checked),S?.(e.target.checked)}}),(0,f.jsx)(`div`,{className:`kl-refund__actions`,role:`group`,"aria-label":F.refundWith,children:v.map((e,t)=>(0,f.jsx)(i,{variant:e.primary??t===0?`primary`:`secondary`,size:`lg`,disabled:R===0||e.disabled,onClick:()=>y?.(e.method,A,{restock:P}),children:m(e.label,{amount:c(L)})},e.method))})]}):(0,f.jsx)(i,{variant:`primary`,size:`xl`,block:!0,disabled:R===0,onClick:()=>_?.(A),children:R===0?F.selectLines:m(F.confirm,{amount:c(L)})})]})}h.__docgenInfo={description:`Refund of selected lines and quantities of a past ticket. Presentational.`,methods:[],displayName:`RefundSelector`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},ticket:{required:!0,tsType:{name:`string`},description:`Number of the original ticket, shown in the title.`},lines:{required:!0,tsType:{name:`Array`,elements:[{name:`RefundLine`}],raw:`RefundLine[]`},description:``},value:{required:!1,tsType:{name:`Record`,elements:[{name:`string`},{name:`number`}],raw:`Record<string, number>`},description:`Quantity to refund per line id (controlled).`},defaultValue:{required:!1,tsType:{name:`Record`,elements:[{name:`string`},{name:`number`}],raw:`Record<string, number>`},description:``,defaultValue:{value:`{}`,computed:!1}},onChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(value: RefundQuantities) => void`,signature:{arguments:[{type:{name:`Record`,elements:[{name:`string`},{name:`number`}],raw:`Record<string, number>`},name:`value`}],return:{name:`void`}}},description:``},onConfirm:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(value: RefundQuantities) => void`,signature:{arguments:[{type:{name:`Record`,elements:[{name:`string`},{name:`number`}],raw:`Record<string, number>`},name:`value`}],return:{name:`void`}}},description:"@deprecated Single « Rembourser » button, used only when `methods` is absent. Pass `methods`\nand `onRefund` instead."},methods:{required:!1,tsType:{name:`Array`,elements:[{name:`RefundMethod`}],raw:`RefundMethod[]`},description:`One action button per refund method, replacing the single button. Enables the restock checkbox.`},onRefund:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(method: string, value: RefundQuantities, options: { restock: boolean }) => void`,signature:{arguments:[{type:{name:`string`},name:`method`},{type:{name:`Record`,elements:[{name:`string`},{name:`number`}],raw:`Record<string, number>`},name:`value`},{type:{name:`signature`,type:`object`,raw:`{ restock: boolean }`,signature:{properties:[{key:`restock`,value:{name:`boolean`,required:!0}}]}},name:`options`}],return:{name:`void`}}},description:"A method button was pressed. `restock` is the state of « Remettre en stock »."},restock:{required:!1,tsType:{name:`boolean`},description:`Restock checkbox (controlled when set). Default checked.`},defaultRestock:{required:!1,tsType:{name:`boolean`},description:``,defaultValue:{value:`true`,computed:!1}},onRestockChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(restock: boolean) => void`,signature:{arguments:[{type:{name:`boolean`},name:`restock`}],return:{name:`void`}}},description:``},amountOf:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(lineId: string, qty: number) => number`,signature:{arguments:[{type:{name:`string`},name:`lineId`},{type:{name:`number`},name:`qty`}],return:{name:`number`}}},description:"Refund amount of `qty` units of a line, integer micro-euros (pro-rata, rounded by the caller).\nWhen given, each row and the total use it; the total is the sum over lines. Without it the\namount is the cent-rounded `unitAmount` times `qty`."},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`RefundSelectorLabels`}],raw:`Partial<RefundSelectorLabels>`},description:`Partial override of the copy (already translated).`}}};var g={title:`Checkout/RefundSelector`,component:h,tags:[`autodocs`]},_=[{id:`l1`,name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,unitAmount:467e4,sold:1,weighed:!0},{id:`l2`,name:`Savon d’Alep`,detail:`3 × 4,90 €`,unitAmount:49e5,sold:3},{id:`l3`,name:`Œufs x6`,detail:`1 × 3,20 €`,unitAmount:32e5,sold:1,refunded:1}],v={args:{ticket:`0148`,lines:_}},y={args:{ticket:`0148`,lines:_,defaultValue:{l1:1,l2:2}}},b=[{id:`p`,name:`Savon`,detail:`3 pièces, payées 10,00 €`,unitAmount:3333333,sold:3}],x=(e,t)=>Math.round(1e7*t/3/1e4)*1e4,S={args:{ticket:`0150`,lines:b,amountOf:x,defaultValue:{p:2}}},C={args:{ticket:`0150`,lines:b,amountOf:x,defaultValue:{p:3}}},w={args:{ticket:`0148`,lines:_,defaultValue:{l2:1},labels:{title:`Refund of ticket {ticket}`,total:`To refund`,confirm:`Refund {amount}`}}},T={args:{ticket:`0148`,lines:_.map((e,t)=>t===1?{...e,marker:`Contrôle de stock`}:e)}},E=[{method:`cash`,label:`Rembourser en espèces {amount}`},{method:`card`,label:`Rembourser par carte {amount}`}],D={args:{ticket:`0148`,lines:_,methods:E,defaultValue:{l1:1,l2:2}}},O={args:{ticket:`0148`,lines:_,methods:E}},k={args:{ticket:`0148`,lines:_,methods:E,defaultValue:{l2:1},defaultRestock:!1}};v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines,
    defaultValue: {
      l1: 1,
      l2: 2
    }
  }
}`,...y.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0150',
    lines: tenEuros,
    amountOf: proRata,
    defaultValue: {
      p: 2
    }
  }
}`,...S.parameters?.docs?.source},description:{story:`2 of 3 pieces paid 10,00 € refund 6,67 €.`,...S.parameters?.docs?.description}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0150',
    lines: tenEuros,
    amountOf: proRata,
    defaultValue: {
      p: 3
    }
  }
}`,...C.parameters?.docs?.source},description:{story:`3 of 3 refund the full 10,00 €.`,...C.parameters?.docs?.description}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines,
    defaultValue: {
      l2: 1
    },
    labels: {
      title: 'Refund of ticket {ticket}',
      total: 'To refund',
      confirm: 'Refund {amount}'
    }
  }
}`,...w.parameters?.docs?.source}}},T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines: lines.map((l, i) => i === 1 ? {
      ...l,
      marker: 'Contrôle de stock'
    } : l)
  }
}`,...T.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines,
    methods,
    defaultValue: {
      l1: 1,
      l2: 2
    }
  }
}`,...D.parameters?.docs?.source},description:{story:`One button per refund method, « Remettre en stock » checked by default.`,...D.parameters?.docs?.description}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines,
    methods
  }
}`,...O.parameters?.docs?.source}}},k.parameters={...k.parameters,docs:{...k.parameters?.docs,source:{originalSource:`{
  args: {
    ticket: '0148',
    lines,
    methods,
    defaultValue: {
      l2: 1
    },
    defaultRestock: false
  }
}`,...k.parameters?.docs?.source}}};var A=[`Nothing`,`Selected`,`ProRataTwoOfThree`,`ProRataThreeOfThree`,`CustomLabels`,`WithMarker`,`ByMethod`,`ByMethodNothing`,`ByMethodNoRestock`];export{D as ByMethod,k as ByMethodNoRestock,O as ByMethodNothing,w as CustomLabels,v as Nothing,C as ProRataThreeOfThree,S as ProRataTwoOfThree,y as Selected,T as WithMarker,A as __namedExportsOrder,g as default};