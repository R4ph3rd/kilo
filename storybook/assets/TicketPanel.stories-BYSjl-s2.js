import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./TicketPanel-D1rPLNxq.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=e(t(),1),a=r(),o={title:`Checkout/TicketPanel`,component:n,tags:[`autodocs`]},s={args:{number:`0148`,lines:[{id:`l1`,name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,total:467e4},{id:`l2`,name:`Tomates cœur de bœuf`,detail:`1,215 kg × 3,95 €/kg`,total:48e5},{id:`l3`,name:`Savon d’Alep`,detail:`2 × 4,90 €`,total:98e5}]}},c={args:{...s.args,number:`0149`,discount:15e5}},l={args:{number:`0150`}},u={args:{...s.args,number:`0151`,ticketNumber:`2026-000123`}},d={args:{number:`0152`,lines:[{id:`l1`,name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,total:417e4,discount:5e5,tare:`0,412`,net:`0,742`,origin:`France`},{id:`l2`,name:`Œufs x6`,detail:`1 × 3,20 €`,total:32e5,voided:!0},{id:`l3`,name:`Savon d’Alep`,detail:`2 × 4,90 €`,total:98e5}]}},f=[`Lentilles vertes`,`Tomates cœur de bœuf`,`Savon d’Alep`,`Abricots`,`Riz basmati`,`Œufs x6`],p=Array.from({length:30},(e,t)=>({id:`l${t}`,name:`${f[t%f.length]}`,compact:!0,quantity:t%2?`×2`:`0,742 kg`,total:1e6+t*15e4}));function m(e){let[t,r]=(0,i.useState)(e.lines??[]);return(0,a.jsx)(n,{...e,lines:t,onRemove:(e,t)=>r(e=>e.filter(e=>e.id!==t)),onDiscountLine:()=>{}})}var h={name:`POS/Ticket swipe`,args:{...s.args,number:`0153`},render:e=>(0,a.jsx)(m,{...e})},g=(e,t)=>({height:`${t}px`,width:`${e}px`,display:`flex`,justifyContent:`flex-end`}),_={args:{number:`0154`,lines:p},parameters:{layout:`fullscreen`},render:e=>(0,a.jsx)(`div`,{style:g(1280,800),children:(0,a.jsx)(m,{...e})})},v={args:{number:`0155`,lines:p},parameters:{layout:`fullscreen`},render:e=>(0,a.jsx)(`div`,{style:g(1024,768),children:(0,a.jsx)(m,{...e})})};s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    number: '0148',
    lines: [{
      id: 'l1',
      name: 'Lentilles vertes',
      detail: '0,742 kg × 6,30 €/kg',
      total: 4_670_000
    }, {
      id: 'l2',
      name: 'Tomates cœur de bœuf',
      detail: '1,215 kg × 3,95 €/kg',
      total: 4_800_000
    }, {
      id: 'l3',
      name: 'Savon d’Alep',
      detail: '2 × 4,90 €',
      total: 9_800_000
    }]
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithLines.args,
    number: '0149',
    discount: 1_500_000
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    number: '0150'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithLines.args,
    number: '0151',
    ticketNumber: '2026-000123'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    number: '0152',
    lines: [{
      id: 'l1',
      name: 'Lentilles vertes',
      detail: '0,742 kg × 6,30 €/kg',
      total: 4_170_000,
      discount: 500_000,
      tare: '0,412',
      net: '0,742',
      origin: 'France'
    }, {
      id: 'l2',
      name: 'Œufs x6',
      detail: '1 × 3,20 €',
      total: 3_200_000,
      voided: true
    }, {
      id: 'l3',
      name: 'Savon d’Alep',
      detail: '2 × 4,90 €',
      total: 9_800_000
    }]
  }
}`,...d.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  name: 'POS/Ticket swipe',
  args: {
    ...WithLines.args,
    number: '0153'
  },
  render: args => <Swipe {...args} />
}`,...h.parameters?.docs?.source},description:{story:`Swipe a line to the left (touch or mouse): Remise and Supprimer pop out as round bubbles.`,...h.parameters?.docs?.description}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    number: '0154',
    lines: longLines
  },
  parameters: {
    layout: 'fullscreen'
  },
  render: args => <div style={frame(1280, 800)}>
      <Swipe {...args} />
    </div>
}`,..._.parameters?.docs?.source},description:{story:`30 lines at 1280 x 800: the lines scroll, the total and the actions stay visible.`,..._.parameters?.docs?.description}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    number: '0155',
    lines: longLines
  },
  parameters: {
    layout: 'fullscreen'
  },
  render: args => <div style={frame(1024, 768)}>
      <Swipe {...args} />
    </div>
}`,...v.parameters?.docs?.source},description:{story:`Same at the tablet size 1024 x 768.`,...v.parameters?.docs?.description}}};var y=[`WithLines`,`WithDiscount`,`Empty`,`WithTicketNumber`,`WithCancelledAndBulkLines`,`TicketSwipe`,`LongTicket1280x800`,`LongTicket1024x768`];export{l as Empty,v as LongTicket1024x768,_ as LongTicket1280x800,h as TicketSwipe,d as WithCancelledAndBulkLines,c as WithDiscount,s as WithLines,u as WithTicketNumber,y as __namedExportsOrder,o as default};