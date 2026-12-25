import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./Badge-Cp196b4x.js";import{t as i}from"./Button-NgOCMO6N.js";import{t as a}from"./Icon-BxICEHc0.js";import{t as o}from"./QuantityStepper-Df8YEKE3.js";import{t as s}from"./SegmentedControl-CKtyI1VT.js";import{t as c}from"./TextField-u6p-VPy3.js";import{t as l}from"./jsx-runtime-2GNJ6dy-.js";var u=e(t(),1),d=l(),f={matchAlias:`Code connu`,matchGtin:`Nouveau fournisseur`,matchOff:`Open Food Facts`,matchNew:`À créer`,matchEdit:`Modification`,packs:`Colis`,packsLabel:`Nombre de colis`,lot:`N° de lot`,dlc:`DLC / DDM`,dlcPlaceholder:`JJ/MM/AAAA`,dlcKind:`Type de date`,kindDlc:`DLC`,kindDdm:`DDM`,origin:`Origine`,price:`Prix du colis HT`,priceSuffix:`€`,fromCode:`Lu dans le code`,cancel:`Annuler`,confirm:`Confirmer la ligne`};function p({product:e,packaging:t,match:l=`alias`,packs:p=1,lot:m=``,dlc:h=``,origin:g=``,price:_=``,values:v,onChange:y,prefilled:b=[],errors:x={},labels:S,confirmLabel:C,disabled:w,onConfirm:T,onCancel:E,className:D,id:O,"data-testid":k}){let A={...f,...S},[j,M]=(0,u.useState)({packs:p,lot:m,dlc:h,dlcKind:`DLC`,origin:g,price:_}),N=v??j,P=e=>{let t={...N,...e};M(t),y?.(t)},F=e=>b.includes(e)?A.fromCode:void 0,[I,L]={alias:[`leaf`,A.matchAlias],gtin:[`info`,A.matchGtin],off:[`lilac`,A.matchOff],new:[`amber`,A.matchNew],edit:[`neutral`,A.matchEdit]}[l];return(0,d.jsxs)(`article`,{className:n(`kl-card kl-recline`,D),id:O,"data-testid":k,children:[(0,d.jsxs)(`header`,{children:[(0,d.jsxs)(`div`,{children:[(0,d.jsx)(`b`,{className:`heading`,children:e}),(0,d.jsx)(`small`,{className:`caption`,children:t})]}),(0,d.jsx)(r,{tone:I,children:L})]}),(0,d.jsxs)(`div`,{className:`kl-recline__grid`,children:[(0,d.jsxs)(`div`,{className:n(`kl-field`,x.packs&&`is-error`),children:[(0,d.jsx)(`span`,{className:`kl-field__label`,children:A.packs}),(0,d.jsx)(o,{value:N.packs,min:1,label:A.packsLabel,onChange:e=>!w&&P({packs:e})}),x.packs&&(0,d.jsxs)(`p`,{className:`kl-field__hint`,children:[(0,d.jsx)(a,{name:`alert`,size:16}),x.packs]})]}),(0,d.jsx)(c,{label:A.lot,value:N.lot,onChange:e=>P({lot:e.target.value}),hint:F(`lot`),error:x.lot,disabled:w}),(0,d.jsx)(c,{label:A.dlc,value:N.dlc,onChange:e=>P({dlc:e.target.value}),placeholder:A.dlcPlaceholder,hint:F(`dlc`),error:x.dlc,disabled:w}),(0,d.jsx)(s,{label:A.dlcKind,options:[{value:`DLC`,label:A.kindDlc},{value:`DDM`,label:A.kindDdm}],value:N.dlcKind,onChange:e=>!w&&P({dlcKind:e===`DDM`?`DDM`:`DLC`})}),(0,d.jsx)(c,{label:A.origin,value:N.origin,onChange:e=>P({origin:e.target.value}),error:x.origin,disabled:w}),(0,d.jsx)(c,{label:A.price,suffix:A.priceSuffix,inputMode:`decimal`,value:N.price,onChange:e=>P({price:e.target.value}),error:x.price,disabled:w})]}),(0,d.jsxs)(`footer`,{children:[E&&(0,d.jsx)(i,{variant:`ghost`,onClick:E,disabled:w,children:A.cancel}),(0,d.jsx)(i,{variant:`pay`,icon:`check`,onClick:()=>T?.(N),disabled:w,children:C??A.confirm})]})]})}p.__docgenInfo={description:``,methods:[],displayName:`ReceptionLine`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},product:{required:!0,tsType:{name:`string`},description:``},packaging:{required:!0,tsType:{name:`string`},description:``},match:{required:!1,tsType:{name:`union`,raw:`'alias' | 'gtin' | 'off' | 'new' | 'edit'`,elements:[{name:`literal`,value:`'alias'`},{name:`literal`,value:`'gtin'`},{name:`literal`,value:`'off'`},{name:`literal`,value:`'new'`},{name:`literal`,value:`'edit'`}]},description:``,defaultValue:{value:`'alias'`,computed:!1}},packs:{required:!1,tsType:{name:`number`},description:`Initial values when uncontrolled.`,defaultValue:{value:`1`,computed:!1}},lot:{required:!1,tsType:{name:`string`},description:``,defaultValue:{value:`''`,computed:!1}},dlc:{required:!1,tsType:{name:`string`},description:``,defaultValue:{value:`''`,computed:!1}},origin:{required:!1,tsType:{name:`string`},description:``,defaultValue:{value:`''`,computed:!1}},price:{required:!1,tsType:{name:`string`},description:``,defaultValue:{value:`''`,computed:!1}},values:{required:!1,tsType:{name:`ReceptionLineValues`},description:"Controlled values. When set, the component follows them and reports edits through `onChange`."},onChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(values: ReceptionLineValues) => void`,signature:{arguments:[{type:{name:`ReceptionLineValues`},name:`values`}],return:{name:`void`}}},description:``},prefilled:{required:!1,tsType:{name:`Array`,elements:[{name:`unknown`}],raw:`('lot' | 'dlc')[]`},description:``,defaultValue:{value:`[]`,computed:!1}},errors:{required:!1,tsType:{name:`ReceptionLineErrors`},description:``,defaultValue:{value:`{}`,computed:!1}},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`ReceptionLineLabels`}],raw:`Partial<ReceptionLineLabels>`},description:`Partial override of every visible string (already translated).`},confirmLabel:{required:!1,tsType:{name:`string`},description:"Overrides the confirm button text (wins over `labels.confirm`)."},disabled:{required:!1,tsType:{name:`boolean`},description:``},onConfirm:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(values: ReceptionLineValues) => void`,signature:{arguments:[{type:{name:`ReceptionLineValues`},name:`values`}],return:{name:`void`}}},description:``},onCancel:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``}}};var m={title:`Receiving/ReceptionLine`,component:p,tags:[`autodocs`]},h={args:{product:`Lentilles vertes`,packaging:`Sac de 10 kg · Biovrac Ouest`,packs:2,lot:`L2411-07`,dlc:`30/11/2027`,origin:`France`,price:`38,00`,prefilled:[`lot`,`dlc`]}},g={args:{product:`Yaourt fermier`,packaging:`Carton de 12 pots`,match:`new`,errors:{lot:`Obligatoire pour un produit emballé`,dlc:`Obligatoire pour un produit emballé`}}},_={args:{product:`Lentilles vertes`,packaging:`Sac de 10 kg · Biovrac Ouest`,values:{packs:2,lot:`L2411-07`,dlc:`30/11/2027`,dlcKind:`DDM`,origin:`France`,price:`38,00`},onChange:()=>{},onCancel:()=>{},confirmLabel:`Enregistrer`}},v={args:{product:`Yaourt fermier`,packaging:`Carton de 12 pots`,errors:{packs:`Au moins 1 colis`,lot:`Obligatoire pour un produit emballé`,dlc:`Format JJ/MM/AAAA`,origin:`Origine à préciser`,price:`Prix invalide`}}},y={args:{...h.args,disabled:!0}};h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    packaging: 'Sac de 10 kg · Biovrac Ouest',
    packs: 2,
    lot: 'L2411-07',
    dlc: '30/11/2027',
    origin: 'France',
    price: '38,00',
    prefilled: ['lot', 'dlc']
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Yaourt fermier',
    packaging: 'Carton de 12 pots',
    match: 'new',
    errors: {
      lot: 'Obligatoire pour un produit emballé',
      dlc: 'Obligatoire pour un produit emballé'
    }
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Lentilles vertes',
    packaging: 'Sac de 10 kg · Biovrac Ouest',
    values: {
      packs: 2,
      lot: 'L2411-07',
      dlc: '30/11/2027',
      dlcKind: 'DDM',
      origin: 'France',
      price: '38,00'
    },
    onChange: () => {},
    onCancel: () => {},
    confirmLabel: 'Enregistrer'
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    product: 'Yaourt fermier',
    packaging: 'Carton de 12 pots',
    errors: {
      packs: 'Au moins 1 colis',
      lot: 'Obligatoire pour un produit emballé',
      dlc: 'Format JJ/MM/AAAA',
      origin: 'Origine à préciser',
      price: 'Prix invalide'
    }
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    ...Prefilled.args,
    disabled: true
  }
}`,...y.parameters?.docs?.source}}};var b=[`Prefilled`,`MissingLotAndDlc`,`Controlled`,`AllFieldErrors`,`Disabled`];export{v as AllFieldErrors,_ as Controlled,y as Disabled,g as MissingLotAndDlc,h as Prefilled,b as __namedExportsOrder,m as default};