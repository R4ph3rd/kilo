import{t as e}from"./Button-NgOCMO6N.js";import{t}from"./cx-Bi0ZEjD9.js";import{t as n}from"./Badge-Cp196b4x.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=r(),a={ok:{tone:`leaf`,icon:`check`},warning:{tone:`amber`,icon:`alert`},fail:{tone:`danger`,icon:`alert`}},o={ok:`Conforme`,warning:`À vérifier`,fail:`Non conforme`};function s({name:e,status:r,detail:s,action:c,labels:l,className:u,id:d,"data-testid":f}){let p=a[r];return(0,i.jsxs)(`li`,{className:t(`kl-audit`,`is-`+r,u),id:d,"data-testid":f,role:r===`fail`?`alert`:void 0,children:[(0,i.jsxs)(`div`,{children:[(0,i.jsx)(`b`,{children:e}),s&&(0,i.jsx)(`small`,{children:s})]}),(0,i.jsx)(n,{tone:p.tone,icon:p.icon,children:l?.[r]??o[r]}),c]})}s.__docgenInfo={description:`One row of the Conformité audit: name, status badge (icon and word), detail, optional action.`,methods:[],displayName:`AuditCheckRow`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},name:{required:!0,tsType:{name:`string`},description:`Name of the check, for example « Chaîne de hachage des tickets ».`},status:{required:!0,tsType:{name:`union`,raw:`'ok' | 'warning' | 'fail'`,elements:[{name:`literal`,value:`'ok'`},{name:`literal`,value:`'warning'`},{name:`literal`,value:`'fail'`}]},description:``},detail:{required:!1,tsType:{name:`string`},description:`Result detail (already translated), for example « 1 284 tickets vérifiés ».`},action:{required:!1,tsType:{name:`ReactNode`},description:`Optional action (a Button) shown at the end, for example « Voir ».`},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`Record`,elements:[{name:`union`,raw:`'ok' | 'warning' | 'fail'`,elements:[{name:`literal`,value:`'ok'`},{name:`literal`,value:`'warning'`},{name:`literal`,value:`'fail'`}]},{name:`string`}],raw:`Record<AuditCheckStatus, string>`}],raw:`Partial<Record<AuditCheckStatus, string>>`},description:`Status words (already translated).`}}};function c({children:e,className:n,id:r,"data-testid":a,"aria-label":o}){return(0,i.jsx)(`ul`,{className:t(`kl-audit-list`,n),id:r,"data-testid":a,"aria-label":o,children:e})}c.__docgenInfo={description:"`ul` of the Conformité audit: list semantics for `AuditCheckRow` children, token spacing.",methods:[],displayName:`AuditList`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},"aria-label":{required:!1,tsType:{name:`string`},description:`Accessible name of the list (already translated), for example « Contrôles de conformité ».`},children:{required:!1,tsType:{name:`ReactNode`},description:"`AuditCheckRow` items."}}};var l={title:`Compliance/AuditCheckRow`,component:s,tags:[`autodocs`],decorators:[e=>(0,i.jsx)(`ul`,{style:{listStyle:`none`,margin:0,padding:0},children:(0,i.jsx)(e,{})})]},u={args:{name:`Chaîne de hachage des tickets`,status:`ok`,detail:`1 284 tickets vérifiés`}},d={args:{name:`Clôture Z`,status:`warning`,detail:`Dernière clôture il y a 2 jours`}},f={args:{name:`Chaîne de hachage des tickets`,status:`fail`,detail:`Rupture au ticket 0412`,action:(0,i.jsx)(e,{variant:`secondary`,children:`Voir`})}},p={args:{name:`Chaîne de hachage des tickets`,status:`ok`},decorators:[],render:()=>(0,i.jsxs)(c,{"aria-label":`Contrôles de conformité`,children:[(0,i.jsx)(s,{name:`Chaîne de hachage des tickets`,status:`ok`,detail:`1 284 tickets vérifiés`}),(0,i.jsx)(s,{name:`Clôture Z`,status:`warning`,detail:`Dernière clôture il y a 2 jours`}),(0,i.jsx)(s,{name:`Numérotation`,status:`fail`,detail:`Rupture au ticket 0412`})]})};u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Chaîne de hachage des tickets',
    status: 'ok',
    detail: '1 284 tickets vérifiés'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Clôture Z',
    status: 'warning',
    detail: 'Dernière clôture il y a 2 jours'
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Chaîne de hachage des tickets',
    status: 'fail',
    detail: 'Rupture au ticket 0412',
    action: <Button variant="secondary">Voir</Button>
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Chaîne de hachage des tickets',
    status: 'ok'
  },
  decorators: [],
  render: () => <AuditList aria-label="Contrôles de conformité">
      <AuditCheckRow name="Chaîne de hachage des tickets" status="ok" detail="1 284 tickets vérifiés" />
      <AuditCheckRow name="Clôture Z" status="warning" detail="Dernière clôture il y a 2 jours" />
      <AuditCheckRow name="Numérotation" status="fail" detail="Rupture au ticket 0412" />
    </AuditList>
}`,...p.parameters?.docs?.source}}};var m=[`Ok`,`Warning`,`Fail`,`InAuditList`];export{f as Fail,p as InAuditList,u as Ok,d as Warning,m as __namedExportsOrder,l as default};