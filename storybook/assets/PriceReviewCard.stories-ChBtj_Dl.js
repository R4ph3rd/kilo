import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./Grid-NoUgdWdt.js";import{t as n}from"./react-D7NsdKVP.js";import{t as r}from"./cx-Bi0ZEjD9.js";import{t as i}from"./Badge-Cp196b4x.js";import{t as a}from"./Button-NgOCMO6N.js";import{a as o,c as s,i as c,l,o as u,r as d}from"./eur-CMeyYFEg.js";import{t as f}from"./Icon-BxICEHc0.js";import{t as p}from"./TextField-u6p-VPy3.js";import{t as m}from"./jsx-runtime-2GNJ6dy-.js";var h=e(n(),1),g=m();function _({product:e,cause:t,oldPrice:n,newPrice:m,unit:_=`kg`,costChange:v,minPrice:y,refused:b,defaultAdjusting:x=!1,defaultAdjustValue:S,onAccept:C,onAdjust:w,onIgnore:T,labels:E,className:D,id:O,"data-testid":k}){let[A,j]=(0,h.useState)(x),[M,N]=(0,h.useState)(S??d(s(m))),[P,F]=(0,h.useState)(!1),I=c(l(M)),L=y!==void 0&&I<y,R=y!==void 0&&(!!b||P&&L),z=(E?.floor??(e=>`Prix minimal : ${e}/${_}`))(y===void 0?``:u(y));return(0,g.jsxs)(`article`,{className:r(`kl-card kl-review`,D),id:O,"data-testid":k,"aria-label":e,children:[(0,g.jsxs)(`header`,{children:[(0,g.jsx)(`b`,{className:`heading kl-review__name`,title:e,children:e}),(0,g.jsxs)(i,{tone:`amber`,className:`kl-review__cost`,children:[E?.cost??`Coût`,` `,v]})]}),(0,g.jsx)(`p`,{className:`caption kl-review__cause`,title:t,children:t}),(0,g.jsxs)(`div`,{className:`kl-review__prices`,children:[(0,g.jsxs)(`span`,{children:[(0,g.jsx)(`small`,{children:E?.current??`Actuel`}),n===void 0?(0,g.jsx)(`b`,{children:E?.none??`aucun`}):(0,g.jsx)(`s`,{children:u(n)})]}),(0,g.jsx)(f,{name:`chevron-right`}),(0,g.jsxs)(`span`,{children:[(0,g.jsx)(`small`,{children:E?.proposed??`Proposé`}),(0,g.jsxs)(`b`,{className:`title`,children:[u(m),`/`,_]})]})]}),R&&!A&&(0,g.jsxs)(`p`,{className:`kl-review__floor caption`,role:`alert`,children:[(0,g.jsx)(f,{name:`alert`,size:16}),z]}),A&&(0,g.jsxs)(`div`,{className:`kl-review__adjust`,children:[(0,g.jsx)(p,{label:E?.newPrice??`Nouveau prix`,suffix:`€/${_}`,inputMode:`decimal`,value:M,error:R?z:void 0,onChange:e=>{F(!1),N(o(e.target.value))}}),(0,g.jsx)(a,{icon:`check`,onClick:()=>{F(!0),I<=0||L||w?.(I)},children:E?.apply??`Appliquer`}),(0,g.jsx)(a,{variant:`ghost`,onClick:()=>{j(!1),F(!1)},children:E?.cancel??`Annuler`})]}),(0,g.jsxs)(`footer`,{children:[(0,g.jsx)(a,{icon:`check`,onClick:C,disabled:!!b&&y!==void 0,children:E?.accept??`Accepter`}),!A&&(0,g.jsx)(a,{variant:`secondary`,onClick:()=>j(!0),children:E?.adjust??`Ajuster`}),(0,g.jsx)(a,{variant:`ghost`,onClick:T,children:E?.ignore??`Ignorer`})]})]})}_.__docgenInfo={description:``,methods:[],displayName:`PriceReviewCard`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},product:{required:!0,tsType:{name:`string`},description:``},cause:{required:!0,tsType:{name:`string`},description:``},costChange:{required:!0,tsType:{name:`string`},description:``},oldPrice:{required:!1,tsType:{name:`number`},description:"Integer micro-euros. Absent for a product with no price yet: shows `labels.none`."},newPrice:{required:!0,tsType:{name:`number`},description:`Integer micro-euros.`},unit:{required:!1,tsType:{name:`string`},description:``,defaultValue:{value:`'kg'`,computed:!1}},minPrice:{required:!1,tsType:{name:`number`},description:"Floor (minimal price allowed by the margin rule), integer micro-euros. An adjusted price\nunder it is refused in the form and `onAdjust` is not called."},refused:{required:!1,tsType:{name:`boolean`},description:"Force the floor refusal state (for example a refusal returned by the rules). Needs `minPrice`."},defaultAdjusting:{required:!1,tsType:{name:`boolean`},description:`Opens the adjust form at first render.`,defaultValue:{value:`false`,computed:!1}},defaultAdjustValue:{required:!1,tsType:{name:`string`},description:"Initial text of the amount input, French comma (for example `3,90`). Defaults to the proposed price."},onAccept:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``},onAdjust:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(price: number) => void`,signature:{arguments:[{type:{name:`number`},name:`price`}],return:{name:`void`}}},description:`Called with the adjusted price in integer micro-euros, only when it passes the floor.`},onIgnore:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``},labels:{required:!1,tsType:{name:`PriceReviewCardTexts`},description:`Visible text overrides (French defaults).`}}};var v={title:`Pricing and labels/PriceReviewCard`,component:_,tags:[`autodocs`]},y={args:{product:`Tomates cœur de bœuf`,cause:`Réception du 15/12 : colis de 6 kg à 14,40 € HT`,costChange:`+8 %`,oldPrice:365e4,newPrice:395e4}},b={args:{...y.args,minPrice:35e5,defaultAdjusting:!0,defaultAdjustValue:`3,90`}},x={args:{...y.args,minPrice:57e5,refused:!0}},S={args:{...y.args,minPrice:57e5,refused:!0,defaultAdjusting:!0}},C={args:{...y.args,oldPrice:void 0}},w={args:y.args,render:()=>(0,g.jsxs)(t,{gap:4,min:`size-offer-w`,children:[(0,g.jsx)(_,{product:`Mélange de graines germées biologiques du Sud-Ouest, sachet vrac`,cause:`Réception du 15/12`,costChange:`+8 %`,oldPrice:365e4,newPrice:395e4}),(0,g.jsx)(_,{product:`Riz`,cause:`Réception du 15/12 : nouveau tarif du fournisseur après négociation annuelle`,costChange:`+4 %`,oldPrice:21e5,newPrice:22e5}),(0,g.jsx)(_,{product:`Amandes`,cause:`Réception du 14/12`,costChange:`+12 %`,newPrice:99e5})]})};y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Tomates cœur de bœuf',
    cause: 'Réception du 15/12 : colis de 6 kg à 14,40 € HT',
    costChange: '+8 %',
    oldPrice: 3_650_000,
    newPrice: 3_950_000
  }
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    minPrice: 3_500_000,
    defaultAdjusting: true,
    defaultAdjustValue: '3,90'
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    minPrice: 5_700_000,
    refused: true
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    minPrice: 5_700_000,
    refused: true,
    defaultAdjusting: true
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    oldPrice: undefined
  }
}`,...C.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: Default.args,
  render: () => <Grid gap={4} min="size-offer-w">
      <PriceReviewCard product="Mélange de graines germées biologiques du Sud-Ouest, sachet vrac" cause="Réception du 15/12" costChange="+8 %" oldPrice={3_650_000} newPrice={3_950_000} />
      <PriceReviewCard product="Riz" cause="Réception du 15/12 : nouveau tarif du fournisseur après négociation annuelle" costChange="+4 %" oldPrice={2_100_000} newPrice={2_200_000} />
      <PriceReviewCard product="Amandes" cause="Réception du 14/12" costChange="+12 %" newPrice={9_900_000} />
    </Grid>
}`,...w.parameters?.docs?.source},description:{story:`Long name: one line, ellipsis, badge stays on the first line, every card has the same height.`,...w.parameters?.docs?.description}}};var T=[`Default`,`Adjusting`,`FloorRefusal`,`FloorRefusalInForm`,`NoCurrentPrice`,`EqualHeightInGrid`];export{b as Adjusting,y as Default,w as EqualHeightInGrid,x as FloorRefusal,S as FloorRefusalInForm,C as NoCurrentPrice,T as __namedExportsOrder,v as default};