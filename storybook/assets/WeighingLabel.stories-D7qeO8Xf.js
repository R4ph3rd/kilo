import{t as e}from"./cx-Bi0ZEjD9.js";import{n as t,t as n}from"./label-CQH5OjMO.js";import{n as r,t as i}from"./Barcode-LyMvlgTG.js";import{c as a,o,t as s}from"./eur-CMeyYFEg.js";import{t as c}from"./jsx-runtime-2GNJ6dy-.js";var l=c();function u({name:c,weight:u,pricePerKg:d,total:f,dlc:p,lot:m,itemCode:h,ean13:g,fields:_,labels:v,widthMm:y,heightMm:b,fontScale:x,logoSrc:S,logoAlt:C,className:w,id:T,"data-testid":E}){let D=a(f),O;if(g!==void 0){if(!/^\d{13}$/.test(g)||r(g.slice(0,12)).text!==g)throw RangeError(`ean13 must be 13 digits with a valid check digit, got "${g}"`);O=g}else{if(h===void 0||!/^\d{5}$/.test(h))throw RangeError(`itemCode must be exactly 5 digits, got "${h??``}"`);if(D<0||D>99999)throw RangeError(`total does not fit the 5-digit price field of the EAN-13`);O=`21`+h+String(D).padStart(5,`0`)}let k={weight:!0,pricePerKg:!0,dlc:!0,lot:!0,barcode:!0,..._},A=[k.dlc&&`${v?.dlc??`DLC / DDM`} ${p}`,k.lot&&`${v?.lot??`Lot`} ${m}`].filter(Boolean);return(0,l.jsxs)(`div`,{className:e(`kl-label kl-label--weigh`,w),id:T,"data-testid":E,style:t({widthMm:y,heightMm:b,fontScale:x},74),children:[(0,l.jsx)(n,{src:S,alt:C}),(0,l.jsx)(`b`,{className:`kl-label__name`,children:c}),(0,l.jsxs)(`dl`,{children:[k.weight&&(0,l.jsxs)(`div`,{children:[(0,l.jsx)(`dt`,{children:v?.weight??`Poids net`}),(0,l.jsxs)(`dd`,{children:[u,` kg`]})]}),k.pricePerKg&&(0,l.jsxs)(`div`,{children:[(0,l.jsx)(`dt`,{children:v?.pricePerKg??`Prix au kilo`}),(0,l.jsx)(`dd`,{children:o(d)})]}),(0,l.jsxs)(`div`,{className:`is-total`,children:[(0,l.jsx)(`dt`,{children:v?.total??`À payer`}),(0,l.jsx)(`dd`,{children:o(D*s)})]})]}),A.length>0&&(0,l.jsx)(`span`,{children:A.join(` · `)}),k.barcode&&(0,l.jsx)(i,{digits:O})]})}u.__docgenInfo={description:``,methods:[],displayName:`WeighingLabel`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},widthMm:{required:!1,tsType:{name:`number`},description:`Paper width in millimetres. Default depends on the label type.`},heightMm:{required:!1,tsType:{name:`number`},description:`Paper height in millimetres. Default: grows with content.`},fontScale:{required:!1,tsType:{name:`number`},description:`Multiplier applied to every font size of the label. Default 1.`},logoSrc:{required:!1,tsType:{name:`string`},description:`Store logo printed above the name. Absent: nothing printed.`},logoAlt:{required:!1,tsType:{name:`string`},description:`Accessible text of the logo. Default empty (decorative).`},name:{required:!0,tsType:{name:`string`},description:``},weight:{required:!0,tsType:{name:`string`},description:``},pricePerKg:{required:!0,tsType:{name:`number`},description:`Integer micro-euros.`},total:{required:!0,tsType:{name:`number`},description:`Integer micro-euros; printed and encoded from the same rounded cents.`},dlc:{required:!0,tsType:{name:`string`},description:``},lot:{required:!0,tsType:{name:`string`},description:``},fields:{required:!1,tsType:{name:`WeighingLabelFields`},description:`Visible fields. Everything shows by default. Name and total always print.`},labels:{required:!1,tsType:{name:`WeighingLabelTexts`},description:`Visible text overrides (French defaults).`}}};var d={title:`Pricing and labels/WeighingLabel`,component:u,tags:[`autodocs`]},f={args:{name:`Lentilles vertes`,weight:`0,742`,pricePerKg:63e5,total:467e4,dlc:`30/11/2027`,lot:`L2411-07`,itemCode:`00123`}},p={args:{...f.args,widthMm:58,fontScale:.9,fields:{lot:!1,pricePerKg:!1}}},m={args:{...f.args,name:`Safran`,weight:`0,100`,pricePerKg:12345e6,total:12345e5,ean13:`2001231234507`}},h={args:{...f.args,itemCode:void 0,ean13:`2100123004676`}};f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    weight: '0,742',
    pricePerKg: 6_300_000,
    total: 4_670_000,
    dlc: '30/11/2027',
    lot: 'L2411-07',
    itemCode: '00123'
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    widthMm: 58,
    fontScale: 0.9,
    fields: {
      lot: false,
      pricePerKg: false
    }
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    name: 'Safran',
    weight: '0,100',
    pricePerKg: 12_345_000_000,
    total: 1_234_500_000,
    ean13: '2001231234507'
  }
}`,...m.parameters?.docs?.source},description:{story:"Code built by core `encodeEmbeddedEan13` (layout 2IIIIIPPPPPPC, 6-digit price).",...m.parameters?.docs?.description}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    itemCode: undefined,
    ean13: '2100123004676'
  }
}`,...h.parameters?.docs?.source}}};var g=[`Default`,`NarrowNoBarcodeFields`,`CoreEan13HighPrice`,`Ean13Only`];export{m as CoreEan13HighPrice,f as Default,h as Ean13Only,p as NarrowNoBarcodeFields,g as __namedExportsOrder,d as default};