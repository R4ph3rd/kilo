import{t as e}from"./cx-Bi0ZEjD9.js";import{t}from"./Button-NgOCMO6N.js";import{t as n}from"./EmptyState-ChBmbAhl.js";import{o as r}from"./eur-CMeyYFEg.js";import{t as i}from"./IconButton-s4AMYc-k.js";import{t as a}from"./jsx-runtime-2GNJ6dy-.js";var o=a();function s({tickets:a,resumeDisabled:s,onResume:c,onCancelTicket:l,className:u,id:d,"data-testid":f}){return a.length?(0,o.jsx)(`ul`,{className:e(`kl-held`,u),id:d,"data-testid":f,"aria-label":`Tickets en attente`,children:a.map(e=>(0,o.jsxs)(`li`,{className:`kl-held__row`,children:[(0,o.jsxs)(`div`,{children:[(0,o.jsxs)(`b`,{children:[`Ticket `,e.number]}),(0,o.jsxs)(`small`,{children:[e.lines,` lignes · en attente depuis `,e.heldAt]})]}),(0,o.jsx)(`output`,{children:r(e.total)}),(0,o.jsx)(t,{variant:`secondary`,icon:`return`,disabled:s,onClick:()=>c?.(e.id),"aria-label":`Reprendre le ticket ${e.number}`,children:`Reprendre`}),(0,o.jsx)(i,{icon:`trash`,label:`Annuler le ticket ${e.number}`,onClick:()=>l?.(e.id)})]},e.id))}):(0,o.jsx)(n,{icon:`pause`,title:`Aucun ticket en attente`,className:u,id:d,"data-testid":f,children:`Les tickets mis en attente apparaissent ici.`})}s.__docgenInfo={description:`Tickets put on hold. Shown in the order given: the list never reorders by itself.`,methods:[],displayName:`HeldTicketList`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},tickets:{required:!0,tsType:{name:`Array`,elements:[{name:`HeldTicket`}],raw:`HeldTicket[]`},description:``},resumeDisabled:{required:!1,tsType:{name:`boolean`},description:`Resume buttons are disabled (for example while another ticket with lines is open).`},onResume:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(id: string) => void`,signature:{arguments:[{type:{name:`string`},name:`id`}],return:{name:`void`}}},description:``},onCancelTicket:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(id: string) => void`,signature:{arguments:[{type:{name:`string`},name:`id`}],return:{name:`void`}}},description:`Cancel a held ticket. The app asks for confirmation with a Dialog and records a cancellation event.`}}};var c={title:`Checkout/HeldTicketList`,component:s,tags:[`autodocs`]},l={args:{tickets:[{id:`t1`,number:`0147`,lines:3,total:1927e4,heldAt:`10:42`},{id:`t2`,number:`0149`,lines:1,total:49e5,heldAt:`10:51`}]}},u={args:{...l.args,resumeDisabled:!0}},d={args:{tickets:[]}};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    tickets: [{
      id: 't1',
      number: '0147',
      lines: 3,
      total: 19_270_000,
      heldAt: '10:42'
    }, {
      id: 't2',
      number: '0149',
      lines: 1,
      total: 4_900_000,
      heldAt: '10:51'
    }]
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    ...Two.args,
    resumeDisabled: true
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    tickets: []
  }
}`,...d.parameters?.docs?.source}}};var f=[`Two`,`ResumeDisabled`,`Empty`];export{d as Empty,u as ResumeDisabled,l as Two,f as __namedExportsOrder,c as default};