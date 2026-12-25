import{t as e}from"./cx-Bi0ZEjD9.js";import{t}from"./Badge-Cp196b4x.js";import{t as n}from"./Button-NgOCMO6N.js";import{t as r}from"./Icon-BxICEHc0.js";import{t as i}from"./jsx-runtime-2GNJ6dy-.js";var a=i(),o={lot:`Lot`,dlc:`DDM`,filledAt:`rempli le`,lowStock:`Stock bas`,remaining:`Quantité restante`,refill:`Remplir`,unitKg:`kg`,unitPiece:`pièce`,empty:`Bac vide`};function s({code:i,product:s,lot:c,dlc:l,filledAt:u,remaining:d=0,capacity:f=1,empty:p,unit:m=`kg`,labels:h,onRefill:g,className:_,id:v,"data-testid":y}){let b={...o,...h},x=p?0:Math.max(0,Math.min(100,d/f*100));return(0,a.jsxs)(`article`,{className:e(`kl-card kl-bin`,_),id:v,"data-testid":y,children:[(0,a.jsxs)(`header`,{children:[(0,a.jsxs)(`span`,{className:`kl-bin__code`,children:[(0,a.jsx)(r,{name:`qr`}),i]}),!p&&x<20&&(0,a.jsx)(t,{tone:`amber`,icon:`alert`,children:b.lowStock})]}),(0,a.jsx)(`b`,{className:`heading kl-bin__name`,title:p?b.empty:s,children:p?b.empty:s}),(0,a.jsxs)(`div`,{className:`kl-bin__meta caption`,children:[(0,a.jsx)(`small`,{children:p?``:`${b.lot} ${c??``} · ${b.dlc} ${l??``}`}),(0,a.jsx)(`small`,{children:p?``:`${b.filledAt} ${u??``}`})]}),(0,a.jsx)(`div`,{className:`kl-meter`,role:`meter`,"aria-valuenow":d,"aria-valuemin":0,"aria-valuemax":f,"aria-label":b.remaining,children:(0,a.jsx)(`span`,{style:{width:x+`%`}})}),(0,a.jsxs)(`div`,{className:`kl-bin__foot`,children:[(0,a.jsxs)(`span`,{className:`body-lg`,children:[p?`—`:`${String(d).replace(`.`,`,`)} / ${f}`,` `,m===`kg`?b.unitKg:b.unitPiece]}),(0,a.jsx)(n,{variant:`secondary`,icon:`scan`,onClick:g,children:b.refill})]})]})}s.__docgenInfo={description:``,methods:[],displayName:`BinCard`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},code:{required:!0,tsType:{name:`string`},description:``},product:{required:!1,tsType:{name:`string`},description:``},lot:{required:!1,tsType:{name:`string`},description:"Required unless `empty`."},dlc:{required:!1,tsType:{name:`string`},description:``},filledAt:{required:!1,tsType:{name:`string`},description:``},remaining:{required:!1,tsType:{name:`number`},description:`Remaining quantity in kg. Default 0.`,defaultValue:{value:`0`,computed:!1}},capacity:{required:!1,tsType:{name:`number`},description:`Bin capacity in kg. Default 1 (an empty bin has no fill to show).`,defaultValue:{value:`1`,computed:!1}},empty:{required:!1,tsType:{name:`boolean`},description:"Bin with no current lot: same card structure as a filled bin (so a grid row stays aligned), no lot line, empty meter, « Bac vide ». `product` is then optional."},unit:{required:!1,tsType:{name:`union`,raw:`'kg' | 'pièce'`,elements:[{name:`literal`,value:`'kg'`},{name:`literal`,value:`'pièce'`}]},description:"Unit of `remaining` and `capacity`. Default kg.",defaultValue:{value:`'kg'`,computed:!1}},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`BinCardLabels`}],raw:`Partial<BinCardLabels>`},description:`Partial override of the card copy (already translated).`},onRefill:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``}}};var c={title:`Receiving/BinCard`,component:s,tags:[`autodocs`]},l={args:{code:`BAC-014`,product:`Riz basmati`,lot:`L2410-22`,dlc:`03/2028`,filledAt:`12/12`,remaining:2.4,capacity:15}},u={args:{...l.args,code:`BAC-007`,remaining:13.5}},d={args:{...u.args,code:`BAC-021`,product:`Œufs vrac`,remaining:12,capacity:40,unit:`pièce`}},f={args:l.args,render:()=>(0,a.jsxs)(`div`,{style:{display:`grid`,gap:`var(--space-4)`,gridTemplateColumns:`repeat(3, minmax(0, 1fr))`},children:[(0,a.jsx)(s,{code:`BAC-014`,product:`Noix de cajou bio, origine Vietnam, grand calibre`,lot:`L2410-22`,dlc:`03/2028`,filledAt:`12/12`,remaining:2.4,capacity:15}),(0,a.jsx)(s,{code:`BAC-007`,product:`Riz`,lot:`L2411-03`,dlc:`09/2027`,filledAt:`01/12`,remaining:13.5,capacity:15}),(0,a.jsx)(s,{code:`BAC-020`,empty:!0})]})},p={args:{code:`BAC-020`,empty:!0}};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    code: 'BAC-014',
    product: 'Riz basmati',
    lot: 'L2410-22',
    dlc: '03/2028',
    filledAt: '12/12',
    remaining: 2.4,
    capacity: 15
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    ...Low.args,
    code: 'BAC-007',
    remaining: 13.5
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    ...Full.args,
    code: 'BAC-021',
    product: 'Œufs vrac',
    remaining: 12,
    capacity: 40,
    unit: 'pièce'
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: Low.args!,
  render: () => <div style={{
    display: 'grid',
    gap: 'var(--space-4)',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'
  }}>
      <BinCard code="BAC-014" product="Noix de cajou bio, origine Vietnam, grand calibre" lot="L2410-22" dlc="03/2028" filledAt="12/12" remaining={2.4} capacity={15} />
      <BinCard code="BAC-007" product="Riz" lot="L2411-03" dlc="09/2027" filledAt="01/12" remaining={13.5} capacity={15} />
      <BinCard code="BAC-020" empty />
    </div>
}`,...f.parameters?.docs?.source},description:{story:`Three cards of different content in one grid row: name, lot lines, meter and action line up.`,...f.parameters?.docs?.description}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    code: 'BAC-020',
    empty: true
  }
}`,...p.parameters?.docs?.source}}};var m=[`Low`,`Full`,`Pieces`,`AlignedRow`,`Empty`];export{f as AlignedRow,p as Empty,u as Full,l as Low,d as Pieces,m as __namedExportsOrder,c as default};