import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./Banner-Dm3IlKVE.js";import{t as i}from"./Button-NgOCMO6N.js";import{t as a}from"./DataTable-BwOhoPAl.js";import{a as o,c as s,i as c,l,n as u,o as d,r as f}from"./eur-CMeyYFEg.js";import{t as p}from"./Grid-NoUgdWdt.js";import{t as m}from"./Numpad-azpz5V9b.js";import{t as h}from"./jsx-runtime-2GNJ6dy-.js";var g=e(t(),1),_=h(),v={title:`Clôture journalière (Z) · {date}`,payments:`Paiements par mode`,method:`Mode`,amount:`Montant`,tickets:`{count} tickets`,vat:`TVA par taux`,rate:`Taux`,base:`Base HT`,tax:`TVA`,total:`Total`,cash:`Espèces en caisse`,cashColumn:`Espèces`,expected:`Espèces attendues`,counted:`Espèces comptées`,gapNone:`Aucun écart de caisse`,gapSome:`Écart de caisse : {gap}`,gapSevere:`Écart de caisse important : {gap}`,gapShort:`Il manque de l’espèce en caisse. Recomptez avant de clôturer.`,gapOver:`Il y a plus d’espèces que prévu. Recomptez avant de clôturer.`,close:`Clôturer la journée`},y=(e,t)=>e.replace(/\{(\w+)\}/g,(e,n)=>n in t?String(t[n]):e),b=5e6;function x({title:e,children:t}){return(0,_.jsxs)(`section`,{"aria-label":e,className:`kl-stack`,children:[(0,_.jsx)(`h4`,{className:`label`,children:e}),t]})}function S({date:e,sales:t,lines:h,vat:S,expected:C,counted:w,onCountedChange:T,gapDangerAt:E=b,onClose:D,layout:O=`stack`,labels:k,className:A,id:j,"data-testid":M}){let N={...v,...k},[P,F]=(0,g.useState)(()=>w>0?f(s(w)):``),I=s(u(C)),L=s(u(w))-I,R=c(L),z=(L<0?-L:L)>=s(E),B=L===0?`success`:z?`danger`:`warning`,V=L===0?N.gapNone:y(z?N.gapSevere:N.gapSome,{gap:d(R)}),H=(S??[]).reduce((e,t)=>e+s(t.tax),0),U=(S??[]).reduce((e,t)=>e+s(t.base),0),W=O===`split`,G=T&&(0,_.jsx)(m,{label:N.counted,value:P,onChange:e=>{let t=o(e);F(t),T(c(l(t)))}}),K=(0,_.jsxs)(_.Fragment,{children:[(0,_.jsx)(x,{title:N.payments,children:(0,_.jsx)(a,{columns:[{key:`k`,label:N.method},{key:`v`,label:N.amount,num:!0}],rows:[...h.map(([e,t])=>({k:e,v:d(t)})),{k:y(N.tickets,{count:t}),v:d(c(h.reduce((e,t)=>e+s(t[1]),0)))}]})}),S&&S.length>0&&(0,_.jsx)(x,{title:N.vat,children:(0,_.jsx)(a,{columns:[{key:`rate`,label:N.rate},{key:`base`,label:N.base,num:!0},{key:`tax`,label:N.tax,num:!0}],rows:[...S.map(e=>({rate:e.rate,base:d(e.base),tax:d(e.tax)})),{rate:N.total,base:d(c(U)),tax:d(c(H))}]})}),(0,_.jsxs)(x,{title:N.cash,children:[(0,_.jsx)(a,{columns:[{key:`k`,label:N.cashColumn},{key:`v`,label:N.amount,num:!0}],rows:[{k:N.expected,v:d(C)},{k:N.counted,v:d(w)}]}),!W&&G]})]});return(0,_.jsxs)(`section`,{className:n(`kl-card`,`kl-dayclose`,A),id:j,"data-testid":M,"data-layout":O,children:[(0,_.jsx)(`h3`,{className:`heading`,children:y(N.title,{date:e})}),W?(0,_.jsxs)(p,{min:`size-ticket-w`,gap:8,children:[(0,_.jsx)(`div`,{className:`kl-stack`,children:K}),G]}):K,(0,_.jsx)(r,{tone:B,title:V,children:L!==0&&(L<0?N.gapShort:N.gapOver)}),D&&(0,_.jsx)(i,{size:`lg`,block:!0,icon:`lock`,onClick:D,children:N.close})]})}S.__docgenInfo={description:``,methods:[],displayName:`DayClose`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},date:{required:!0,tsType:{name:`string`},description:``},sales:{required:!0,tsType:{name:`number`},description:`Ticket count (a plain integer, not money).`},lines:{required:!0,tsType:{name:`Array`,elements:[{name:`tuple`,raw:`[string, number]`,elements:[{name:`string`},{name:`number`}]}],raw:`[string, number][]`},description:`One row per payment method, amounts in integer micro-euros.`},vat:{required:!1,tsType:{name:`Array`,elements:[{name:`DayCloseVatRow`}],raw:`DayCloseVatRow[]`},description:`One row per VAT rate. Omit to hide the VAT block.`},expected:{required:!0,tsType:{name:`number`},description:`Expected cash, integer micro-euros.`},counted:{required:!0,tsType:{name:`number`},description:`Counted cash, integer micro-euros.`},onCountedChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(micros: number) => void`,signature:{arguments:[{type:{name:`number`},name:`micros`}],return:{name:`void`}}},description:"Shows a keypad to enter the counted cash. Called with integer micro-euros (whole cents)\non each key. `counted` is the value displayed and compared: the app stores it and passes it back."},gapDangerAt:{required:!1,tsType:{name:`number`},description:"From this absolute gap (integer micro-euros) the banner is `danger` instead of `warning`. Default 5,00 €.",defaultValue:{value:`5_000_000`,computed:!1}},onClose:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:`Renders the « Clôturer la journée » button. Omit when the Z is not due yet or the day is already closed: no button is shown.`},layout:{required:!1,tsType:{name:`union`,raw:`'stack' | 'split'`,elements:[{name:`literal`,value:`'stack'`},{name:`literal`,value:`'split'`}]},description:"`stack` (default): blocks and keypad in one column. `split`: figures (payments, VAT, cash) on the left and the keypad on the right,\nstacked below `size-ticket-w` per column when the container is narrow (no media query). The gap banner and the close button always span the width.",defaultValue:{value:`'stack'`,computed:!1}},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`DayCloseLabels`}],raw:`Partial<DayCloseLabels>`},description:`Overrides the copy (i18n). Missing keys keep the French defaults.`}}};var C={title:`Checkout/DayClose`,component:S,tags:[`autodocs`]},w={args:{date:`15/12/2026`,sales:86,lines:[[`Espèces`,4123e5],[`Carte`,103875e4]],expected:5623e5,counted:5603e5}},T={args:{...w.args,counted:5623e5}},E={args:{...w.args,counted:54e7}},D={args:{...w.args,counted:5623e5,vat:[{rate:`5,5 %`,base:125e7,tax:6875e4},{rate:`20 %`,base:13e7,tax:26e6}]}},O={args:{...w.args,counted:5623e5}},k={args:{...w.args,counted:0,onCountedChange:()=>{}}},A={args:{...w.args,layout:`split`,counted:0,onCountedChange:()=>{},onClose:()=>{},vat:[{rate:`5,5 %`,base:125e7,tax:6875e4},{rate:`20 %`,base:13e7,tax:26e6}]}},j={args:{...w.args,layout:`split`}};w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: {
    date: '15/12/2026',
    sales: 86,
    lines: [['Espèces', 412_300_000], ['Carte', 1_038_750_000]],
    expected: 562_300_000,
    counted: 560_300_000
  }
}`,...w.parameters?.docs?.source}}},T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    counted: 562_300_000
  }
}`,...T.parameters?.docs?.source}}},E.parameters={...E.parameters,docs:{...E.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    counted: 540_000_000
  }
}`,...E.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    counted: 562_300_000,
    vat: [{
      rate: '5,5 %',
      base: 1_250_000_000,
      tax: 68_750_000
    }, {
      rate: '20 %',
      base: 130_000_000,
      tax: 26_000_000
    }]
  }
}`,...D.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    counted: 562_300_000
  }
}`,...O.parameters?.docs?.source},description:{story:`No onClose: the Z is not due yet or the day is already closed, so no close button is rendered.`,...O.parameters?.docs?.description}}},k.parameters={...k.parameters,docs:{...k.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    counted: 0,
    onCountedChange: () => {}
  }
}`,...k.parameters?.docs?.source}}},A.parameters={...A.parameters,docs:{...A.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    layout: 'split',
    counted: 0,
    onCountedChange: () => {},
    onClose: () => {},
    vat: [{
      rate: '5,5 %',
      base: 1_250_000_000,
      tax: 68_750_000
    }, {
      rate: '20 %',
      base: 130_000_000,
      tax: 26_000_000
    }]
  }
}`,...A.parameters?.docs?.source},description:{story:`K-DSY-036: figures left, keypad right, stacked when the container is narrower than two columns.`,...A.parameters?.docs?.description}}},j.parameters={...j.parameters,docs:{...j.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithGap.args,
    layout: 'split'
  }
}`,...j.parameters?.docs?.source},description:{story:`Day already closed: counted cash shown, no keypad, no button.`,...j.parameters?.docs?.description}}};var M=[`WithGap`,`NoGap`,`LargeGap`,`WithVatRows`,`NotDue`,`CountedCashEntry`,`SplitWithKeypad`,`SplitClosed`];export{k as CountedCashEntry,E as LargeGap,T as NoGap,O as NotDue,j as SplitClosed,A as SplitWithKeypad,w as WithGap,D as WithVatRows,M as __namedExportsOrder,C as default};