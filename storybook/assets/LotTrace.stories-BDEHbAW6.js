import{t as e}from"./cx-Bi0ZEjD9.js";import{t}from"./Button-NgOCMO6N.js";import{t as n}from"./Icon-BxICEHc0.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=r(),a={reception:`truck`,fill:`box`,sale:`tag`,loss:`trash`};function o({lot:r,product:o,supplier:s,received:c,events:l,onExport:u,className:d,id:f,"data-testid":p}){return(0,i.jsxs)(`section`,{className:e(`kl-card`,d),id:f,"data-testid":p,children:[(0,i.jsxs)(`header`,{className:`kl-trace__head`,children:[(0,i.jsxs)(`div`,{children:[(0,i.jsxs)(`h3`,{className:`heading`,children:[`Lot `,r]}),(0,i.jsxs)(`span`,{className:`caption`,children:[o,` · `,s,` · reçu le `,c]})]}),(0,i.jsx)(t,{variant:`secondary`,icon:`download`,onClick:u,children:`Exporter`})]}),(0,i.jsx)(`ol`,{className:`kl-trace`,children:l.map((e,t)=>(0,i.jsxs)(`li`,{className:`is-`+e.type,children:[(0,i.jsx)(`span`,{children:(0,i.jsx)(n,{name:a[e.type],size:16})}),(0,i.jsxs)(`div`,{children:[(0,i.jsx)(`b`,{children:e.label}),(0,i.jsx)(`small`,{children:e.when})]}),(0,i.jsx)(`output`,{children:e.qty})]},t))})]})}o.__docgenInfo={description:``,methods:[],displayName:`LotTrace`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},lot:{required:!0,tsType:{name:`string`},description:``},product:{required:!0,tsType:{name:`string`},description:``},supplier:{required:!0,tsType:{name:`string`},description:``},received:{required:!0,tsType:{name:`string`},description:``},events:{required:!0,tsType:{name:`Array`,elements:[{name:`LotTraceEvent`}],raw:`LotTraceEvent[]`},description:``},onExport:{required:!1,tsType:{name:`signature`,type:`function`,raw:`() => void`,signature:{arguments:[],return:{name:`void`}}},description:``}}};var s={title:`Stock and traceability/LotTrace`,component:o,tags:[`autodocs`]},c={args:{lot:`L2411-07`,product:`Lentilles vertes`,supplier:`Biovrac Ouest`,received:`02/12`,events:[{type:`reception`,label:`Réception bon BL-5521`,when:`02/12 · 08:40`,qty:`+20 kg`},{type:`fill`,label:`Remplissage BAC-007`,when:`02/12 · 09:05`,qty:`10 kg`},{type:`sale`,label:`Ticket 0097`,when:`03/12 · 11:12`,qty:`−0,742 kg`},{type:`loss`,label:`Perte (sac percé)`,when:`05/12 · 18:30`,qty:`−0,300 kg`}]}};c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    lot: 'L2411-07',
    product: 'Lentilles vertes',
    supplier: 'Biovrac Ouest',
    received: '02/12',
    events: [{
      type: 'reception',
      label: 'Réception bon BL-5521',
      when: '02/12 · 08:40',
      qty: '+20 kg'
    }, {
      type: 'fill',
      label: 'Remplissage BAC-007',
      when: '02/12 · 09:05',
      qty: '10 kg'
    }, {
      type: 'sale',
      label: 'Ticket 0097',
      when: '03/12 · 11:12',
      qty: '−0,742 kg'
    }, {
      type: 'loss',
      label: 'Perte (sac percé)',
      when: '05/12 · 18:30',
      qty: '−0,300 kg'
    }]
  }
}`,...c.parameters?.docs?.source}}};var l=[`Default`];export{c as Default,l as __namedExportsOrder,s as default};