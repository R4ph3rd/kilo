import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./SegmentedControl-CKtyI1VT.js";import{t as n}from"./Tabs-B8CwOKVI.js";import{t as r}from"./react-D7NsdKVP.js";import{t as i}from"./Inline-CcWY1OSr.js";import{t as a}from"./Panel-DF9Lzmc9.js";import{t as o}from"./ProductTile-B0Ns4iaH.js";import{t as s}from"./SideNav-DRxaEeyq.js";import{t as c}from"./TicketPanel-D1rPLNxq.js";import{t as l}from"./TopBar-BrJgbXnS.js";import{t as u}from"./cx-Bi0ZEjD9.js";import{t as d}from"./jsx-runtime-2GNJ6dy-.js";var f=e(r(),1),p=d();function m({nav:e,top:t,aside:n,children:r,className:i,id:a,"data-testid":o}){return(0,p.jsxs)(`div`,{className:u(`kl-page`,!e&&`kl-page--nonav`,!t&&`kl-page--notop`,!!n&&`kl-page--aside`,i),id:a,"data-testid":o,children:[e&&(0,p.jsx)(`div`,{className:`kl-page__nav`,children:e}),t&&(0,p.jsx)(`div`,{className:`kl-page__top`,children:t}),(0,p.jsx)(`main`,{className:u(`kl-page__main`,!!n&&`kl-page__main--split`),children:n?(0,p.jsxs)(p.Fragment,{children:[(0,p.jsx)(`div`,{className:`kl-page__content`,children:r}),(0,p.jsx)(`div`,{className:`kl-page__aside`,children:n})]}):r})]})}m.__docgenInfo={description:`Till page frame: nav on the left, top bar, content in the centre, optional aside on the right.`,methods:[],displayName:`PageLayout`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},nav:{required:!1,tsType:{name:`ReactNode`},description:"Left rail, usually a `SideNav`."},top:{required:!1,tsType:{name:`ReactNode`},description:"Header bar, usually a `TopBar`."},aside:{required:!1,tsType:{name:`ReactNode`},description:"Right column, usually a `TicketPanel`. When set, `children` fills the centre."},children:{required:!1,tsType:{name:`ReactNode`},description:``}}};var h={title:`Layout/PageLayout`,component:m,tags:[`autodocs`],parameters:{layout:`fullscreen`}},g={parameters:{layout:`fullscreen`},render:()=>(0,p.jsx)(m,{nav:(0,p.jsx)(s,{}),top:(0,p.jsx)(l,{title:`Caisse`,store:`Épicerie du Marché`,user:`Camille`}),aside:(0,p.jsx)(c,{number:`0148`,lines:[{id:`l1`,name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,total:467e4}]}),children:(0,p.jsx)(a,{title:`Zone épinglée`,tone:`sunken`,children:(0,p.jsxs)(i,{gap:3,children:[(0,p.jsx)(o,{name:`Flocons d’avoine`,price:31e5,category:`dry`,pinned:!0}),(0,p.jsx)(o,{name:`Lentilles vertes`,price:63e5,category:`bulk`,reason:`top`})]})})})},_=Array.from({length:11},(e,t)=>({id:`n${t}`,label:`Section ${t+1}`,icon:`grid`})),v={parameters:{layout:`fullscreen`,viewport:{defaultViewport:`kiloDesktop`}},render:()=>(0,p.jsx)(m,{nav:(0,p.jsx)(s,{items:_,active:`n0`}),top:(0,p.jsx)(l,{title:`Caisse`,store:`Épicerie du Marché`,user:`Camille`}),aside:(0,p.jsx)(c,{number:`0148`,lines:[]}),children:(0,p.jsx)(a,{title:`Zone épinglée`,tone:`sunken`,children:(0,p.jsx)(o,{name:`Flocons d’avoine`,price:31e5,category:`dry`,pinned:!0})})})},y=(0,p.jsx)(i,{gap:3,children:(0,p.jsx)(o,{name:`Flocons d’avoine`,price:31e5,category:`dry`,pinned:!0})}),b=(0,p.jsx)(i,{gap:3,align:`start`,children:Array.from({length:36},(e,t)=>(0,p.jsx)(o,{name:`Produit ${t+1}`,price:31e5,category:`bulk`},t))}),x={parameters:{layout:`fullscreen`},render:function(){let[e,n]=(0,f.useState)(`short`);return(0,p.jsxs)(m,{nav:(0,p.jsx)(s,{}),top:(0,p.jsx)(l,{title:`Caisse`,store:`Magasin d’essai`,user:`Camille`}),aside:(0,p.jsx)(c,{number:`0148`,lines:[]}),children:[(0,p.jsx)(t,{label:`Contenu`,value:e,onChange:n,options:[{value:`short`,label:`Montant libre`},{value:`tall`,label:`Catalogue`}]}),e===`short`?y:b]})}},S={parameters:{layout:`fullscreen`},render:()=>(0,p.jsx)(m,{nav:(0,p.jsx)(s,{}),top:(0,p.jsx)(l,{title:`Caisse`,store:`Magasin d’essai`,user:`Camille`}),aside:(0,p.jsx)(c,{number:`0148`,lines:[{id:`l1`,name:`Lentilles vertes`,detail:`0,742 kg × 6,30 €/kg`,total:467e4}]}),children:(0,p.jsx)(n,{label:`Produits`,keepMounted:!0,tabs:[{value:`dyn`,label:`Zone dynamique`,icon:`sparkles`,content:y},{value:`pin`,label:`Épinglés`,icon:`pin`,count:12,content:y},{value:`cat`,label:`Catalogue`,icon:`search`,count:240,content:b}]})})};g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: 'fullscreen'
  },
  render: () => <PageLayout nav={<SideNav />} top={<TopBar title="Caisse" store="Épicerie du Marché" user="Camille" />} aside={<TicketPanel number="0148" lines={[{
    id: 'l1',
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    total: 4_670_000
  }]} />}>
      <Panel title="Zone épinglée" tone="sunken">
        <Inline gap={3}>
          <ProductTile name="Flocons d’avoine" price={3_100_000} category="dry" pinned />
          <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" reason="top" />
        </Inline>
      </Panel>
    </PageLayout>
}`,...g.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'kiloDesktop'
    }
  },
  render: () => <PageLayout nav={<SideNav items={NAV_11} active="n0" />} top={<TopBar title="Caisse" store="Épicerie du Marché" user="Camille" />} aside={<TicketPanel number="0148" lines={[]} />}>
      <Panel title="Zone épinglée" tone="sunken">
        <ProductTile name="Flocons d’avoine" price={3_100_000} category="dry" pinned />
      </Panel>
    </PageLayout>
}`,...v.parameters?.docs?.source},description:{story:`1280x800 with 11 nav items: the nav scrolls in its column, the top bar and the ticket stay put.`,...v.parameters?.docs?.description}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: 'fullscreen'
  },
  render: function Render() {
    const [mode, setMode] = useState('short');
    return <PageLayout nav={<SideNav />} top={<TopBar title="Caisse" store="Magasin d’essai" user="Camille" />} aside={<TicketPanel number="0148" lines={[]} />}>
        <SegmentedControl label="Contenu" value={mode} onChange={setMode} options={[{
        value: 'short',
        label: 'Montant libre'
      }, {
        value: 'tall',
        label: 'Catalogue'
      }]} />
        {mode === 'short' ? short : tall}
      </PageLayout>;
  }
}`,...x.parameters?.docs?.source},description:{story:`Contenu variable: switching between a short and a very tall content must not move the page, the
top bar badges or the ticket (the scrollbar space is always reserved). Cause of the shifts seen
in the till (Montant libre / Catalogue) and the register tabs: the scrollbar appearing and
disappearing, which changed the width of the page. Fixed by \`scrollbar-gutter: stable\`.`,...x.parameters?.docs?.description}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: 'fullscreen'
  },
  render: () => <PageLayout nav={<SideNav />} top={<TopBar title="Caisse" store="Magasin d’essai" user="Camille" />} aside={<TicketPanel number="0148" lines={[{
    id: 'l1',
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    total: 4_670_000
  }]} />}>
      <Tabs label="Produits" keepMounted tabs={[{
      value: 'dyn',
      label: 'Zone dynamique',
      icon: 'sparkles',
      content: short
    }, {
      value: 'pin',
      label: 'Épinglés',
      icon: 'pin',
      count: 12,
      content: short
    }, {
      value: 'cat',
      label: 'Catalogue',
      icon: 'search',
      count: 240,
      content: tall
    }]} />
    </PageLayout>
}`,...S.parameters?.docs?.source},description:{story:`Till centre with tabs (R-F4) and a ticket that fills the full height, total and payment at the bottom.`,...S.parameters?.docs?.description}}};var C=[`Till`,`TillElevenNavItems`,`VariableContent`,`TillWithTabs`];export{g as Till,v as TillElevenNavItems,S as TillWithTabs,x as VariableContent,C as __namedExportsOrder,h as default};