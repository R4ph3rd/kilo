import{t as e}from"./cx-Bi0ZEjD9.js";import{n as t,t as n}from"./label-CQH5OjMO.js";import{o as r}from"./eur-CMeyYFEg.js";import{t as i}from"./QrCode-Cffk8Tlm.js";import{t as a}from"./jsx-runtime-2GNJ6dy-.js";var o=a();function s({name:a,origin:s,price:c,unit:l=`kg`,allergens:u,binCode:d,fields:f,labels:p,widthMm:m,heightMm:h,fontScale:g,logoSrc:_,logoAlt:v,className:y,id:b,"data-testid":x}){let S={origin:!0,allergens:!0,qr:!0,...f};return(0,o.jsxs)(`div`,{className:e(`kl-label kl-label--shelf`,y),id:b,"data-testid":x,style:t({widthMm:m,heightMm:h,fontScale:g},95),children:[(0,o.jsxs)(`div`,{children:[(0,o.jsx)(n,{src:_,alt:v}),(0,o.jsx)(`b`,{className:`kl-label__name`,children:a}),S.origin&&(0,o.jsxs)(`span`,{children:[p?.origin??`Origine :`,` `,s]}),S.allergens&&(0,o.jsxs)(`span`,{children:[p?.allergens??`Allergènes :`,` `,u]})]}),d&&S.qr&&(0,o.jsx)(i,{value:d}),(0,o.jsxs)(`output`,{children:[r(c),(0,o.jsxs)(`small`,{children:[` `,p?.vatSuffix??`TTC / ${l}`]})]})]})}s.__docgenInfo={description:``,methods:[],displayName:`ShelfLabel`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},widthMm:{required:!1,tsType:{name:`number`},description:`Paper width in millimetres. Default depends on the label type.`},heightMm:{required:!1,tsType:{name:`number`},description:`Paper height in millimetres. Default: grows with content.`},fontScale:{required:!1,tsType:{name:`number`},description:`Multiplier applied to every font size of the label. Default 1.`},logoSrc:{required:!1,tsType:{name:`string`},description:`Store logo printed above the name. Absent: nothing printed.`},logoAlt:{required:!1,tsType:{name:`string`},description:`Accessible text of the logo. Default empty (decorative).`},name:{required:!0,tsType:{name:`string`},description:``},origin:{required:!0,tsType:{name:`string`},description:``},price:{required:!0,tsType:{name:`number`},description:`Integer micro-euros per unit.`},unit:{required:!1,tsType:{name:`union`,raw:`'kg' | 'pièce'`,elements:[{name:`literal`,value:`'kg'`},{name:`literal`,value:`'pièce'`}]},description:``,defaultValue:{value:`'kg'`,computed:!1}},allergens:{required:!0,tsType:{name:`string`},description:``},binCode:{required:!1,tsType:{name:`string`},description:`When set, a QR code of the bin code is printed.`},fields:{required:!1,tsType:{name:`ShelfLabelFields`},description:`Visible fields. Everything shows by default. Price and name always print (legal).`},labels:{required:!1,tsType:{name:`ShelfLabelTexts`},description:`Visible text overrides (French defaults).`}}};var c={title:`Pricing and labels/ShelfLabel`,component:s,tags:[`autodocs`]},l={args:{name:`Lentilles vertes`,origin:`France`,price:63e5,allergens:`traces de gluten`,binCode:`BAC-007`}},u={args:{...l.args,binCode:void 0}},d={args:{...l.args,widthMm:60,fontScale:.8}},f={args:{...l.args,logoSrc:`data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="96" height="28"><rect width="96" height="28" fill="black"/></svg>`,logoAlt:`Logo du magasin`,fields:{allergens:!1,qr:!1}}};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    origin: 'France',
    price: 6_300_000,
    allergens: 'traces de gluten',
    binCode: 'BAC-007'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithQr.args,
    binCode: undefined
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithQr.args,
    widthMm: 60,
    fontScale: 0.8
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithQr.args,
    logoSrc: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="96" height="28"><rect width="96" height="28" fill="black"/></svg>',
    logoAlt: 'Logo du magasin',
    fields: {
      allergens: false,
      qr: false
    }
  }
}`,...f.parameters?.docs?.source}}};var p=[`WithQr`,`WithoutQr`,`SmallPaperLargeFont`,`WithLogoAndFewFields`];export{d as SmallPaperLargeFont,f as WithLogoAndFewFields,l as WithQr,u as WithoutQr,p as __namedExportsOrder,c as default};