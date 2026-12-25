import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./Button-NgOCMO6N.js";import{t as r}from"./Stack-DeZ1yU4G.js";import{t as i}from"./TextField-u6p-VPy3.js";import{t as a}from"./DlcBadge-D8rUoOqL.js";import{o,s}from"./eur-CMeyYFEg.js";import{t as c}from"./DataTable-BwOhoPAl.js";import{t as l}from"./jsx-runtime-2GNJ6dy-.js";var u=e(t(),1),d=l(),f={title:`Stock and traceability/DataTable`,component:c,tags:[`autodocs`]},p={args:{caption:`Lots en stock`,columns:[{key:`p`,label:`Produit`},{key:`l`,label:`Lot`},{key:`d`,label:`DLC / DDM`},{key:`q`,label:`Restant`,num:!0}],rows:[{p:`Yaourt fermier`,l:`Y-1204`,d:(0,d.jsx)(a,{days:2,date:`17/12`}),q:`14 pots`},{p:`Lentilles vertes`,l:`L2411-07`,d:(0,d.jsx)(a,{days:350,date:`30/11/27`}),q:`17,8 kg`},{p:`Clémentines`,l:`INT-1214-MDE`,d:(0,d.jsx)(a,{days:6,date:`21/12`}),q:`9,2 kg`}]}},m={args:{caption:`Prix de revient`,columns:[{key:`p`,label:`Produit`},{key:`cost`,label:`Coût au kg`,num:!0},{key:`price`,label:`Prix de vente`,num:!0}],rows:[{p:`Lentilles vertes`,cost:s(3456700),price:o(63e5)},{p:`Riz basmati`,cost:s(25e5),price:o(4e6)}]}},h={args:{caption:`Lots en stock`,columns:[{key:`p`,label:`Produit`},{key:`q`,label:`Restant`,num:!0}],rows:[{p:`Yaourt fermier`,q:`14 pots`},{p:`Lentilles vertes`,q:`17,8 kg`}],onRow:()=>void 0,rowLabel:e=>`Ouvrir ${String(e.p)}`}},g={args:{columns:[{key:`name`,label:`Produit`,fit:!0},{key:`price`,label:`Prix`}],rows:[{name:`Lentilles vertes`,price:`6,30 €/kg`},{name:`Riz basmati`,price:`4,80 €/kg`},{name:`Noix de cajou`,price:`aucun`}],onRow:()=>void 0,rowLabel:e=>`Modifier le prix de ${String(e.name)}`}},_=[{key:`p`,label:`Produit`},{key:`l`,label:`Lot`},{key:`q`,label:`Restant`,num:!0}],v=[{p:`Yaourt fermier bio`,l:`Y-1204`,q:`14 pots`},{p:`Lentilles vertes`,l:`L2411-07`,q:`17,8 kg`},{p:`Noix de cajou`,l:`N-0099`,q:`3,2 kg`}],y={name:`Compact (défaut)`,args:{columns:_,rows:v}},b={args:{columns:_,rows:v,layout:`fill`}};function x(){let[e,t]=(0,u.useState)(null),n=e?[...v].sort((t,n)=>String(t[e.key]).localeCompare(String(n[e.key]),`fr`)*(e.dir===`asc`?1:-1)):v;return(0,d.jsx)(c,{columns:_.map(e=>({...e,sortable:!0})),rows:n,sort:e,onSortChange:t})}var S={args:{columns:_,rows:v},render:()=>(0,d.jsx)(x,{})},C={args:{columns:[{key:`d`,label:`Arrivée`},{key:`p`,label:`Produit`},{key:`q`,label:`Quantité`,num:!0}],rows:[{d:`19/11/26`,p:`Lentilles vertes`,q:`25 kg`},{d:`19/11/26`,p:`Riz basmati`,q:`10 kg`},{d:`18/11/26`,p:`Yaourt fermier`,q:`24 pots`},{d:`18/11/26`,p:`Noix de cajou`,q:`5 kg`},{d:`17/11/26`,p:`Quinoa`,q:`8 kg`}],groupBy:e=>String(e.d),onRow:()=>void 0}};function w(){let[e,t]=(0,u.useState)([`Vrac 5 %`,`Fin de DLC 30 %`,`Fidélité 10 %`]),n=e.map(e=>({n:e,v:`5 %`}));return(0,d.jsx)(c,{columns:[{key:`n`,label:`Remise`},{key:`v`,label:`Valeur`,num:!0}],rows:n,reorderable:!0,handleLabel:e=>`Déplacer la remise ${String(e.n)}`,reorderAnnounce:e=>({grab:`${String(e.row.n)} saisie, position ${e.from+1}`,move:`Position ${e.to+1}`,drop:`${String(e.row.n)} déposée en position ${e.to+1}`,cancel:`Déplacement annulé`})[e.type],onReorder:(e,n)=>t(t=>{let r=[...t];return r.splice(n,0,r.splice(e,1)[0]),r})})}var T={args:{columns:_,rows:v},render:()=>(0,d.jsx)(w,{})};function E(){let[e,t]=(0,u.useState)(1),r=[`Vrac 5 %`,`Fin de DLC 30 %`,`Fidélité 10 %`].map((r,a)=>({n:e===a?(0,d.jsx)(i,{label:`Nom`,defaultValue:r}):r,a:(0,d.jsxs)(`div`,{className:`kl-row`,children:[(0,d.jsx)(n,{size:`sm`,variant:e===a?`pay`:`secondary`,onClick:()=>t(e===a?null:a),children:e===a?`Valider`:`Modifier`}),(0,d.jsx)(n,{size:`sm`,variant:`danger-outline`,children:`Supprimer`})]})}));return(0,d.jsx)(c,{columns:[{key:`n`,label:`Remise`},{key:`a`,label:`Actions`}],rows:r,rowEditing:(t,n)=>n===e})}var D={args:{columns:_,rows:v},render:()=>(0,d.jsx)(E,{})},O={args:{columns:_,rows:v},render:()=>(0,d.jsx)(r,{maxWidth:`size-form-w`,children:(0,d.jsx)(c,{columns:[{key:`name`,label:`Produit`,wrap:!0},{key:`lot`,label:`Lot`},{key:`qty`,label:`Quantité`,num:!0}],rows:[{name:`Barquette de fruits (etiquette prix) pour la vente à emporter`,lot:`L-2041`,qty:`12,500 kg`},{name:`Lentilles vertes`,lot:`L-2042`,qty:`3,250 kg`}]})})};p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    caption: 'Lots en stock',
    columns: [{
      key: 'p',
      label: 'Produit'
    }, {
      key: 'l',
      label: 'Lot'
    }, {
      key: 'd',
      label: 'DLC / DDM'
    }, {
      key: 'q',
      label: 'Restant',
      num: true
    }],
    rows: [{
      p: 'Yaourt fermier',
      l: 'Y-1204',
      d: <DlcBadge days={2} date="17/12" />,
      q: '14 pots'
    }, {
      p: 'Lentilles vertes',
      l: 'L2411-07',
      d: <DlcBadge days={350} date="30/11/27" />,
      q: '17,8 kg'
    }, {
      p: 'Clémentines',
      l: 'INT-1214-MDE',
      d: <DlcBadge days={6} date="21/12" />,
      q: '9,2 kg'
    }]
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    caption: 'Prix de revient',
    columns: [{
      key: 'p',
      label: 'Produit'
    }, {
      key: 'cost',
      label: 'Coût au kg',
      num: true
    }, {
      key: 'price',
      label: 'Prix de vente',
      num: true
    }],
    rows: [{
      p: 'Lentilles vertes',
      cost: eurPrecise(3_456_700),
      price: eur(6_300_000)
    }, {
      p: 'Riz basmati',
      cost: eurPrecise(2_500_000),
      price: eur(4_000_000)
    }]
  }
}`,...m.parameters?.docs?.source},description:{story:"Money cell recipe: `eur()` for amounts, `eurPrecise()` for unit costs and prices below the cent.",...m.parameters?.docs?.description}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    caption: 'Lots en stock',
    columns: [{
      key: 'p',
      label: 'Produit'
    }, {
      key: 'q',
      label: 'Restant',
      num: true
    }],
    rows: [{
      p: 'Yaourt fermier',
      q: '14 pots'
    }, {
      p: 'Lentilles vertes',
      q: '17,8 kg'
    }],
    onRow: () => undefined,
    rowLabel: r => \`Ouvrir \${String(r.p)}\`
  }
}`,...h.parameters?.docs?.source},description:{story:"With `onRow`, rows take focus (Tab), Enter and Space open them; `rowLabel` names each row.",...h.parameters?.docs?.description}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    columns: [{
      key: 'name',
      label: 'Produit',
      fit: true
    }, {
      key: 'price',
      label: 'Prix'
    }],
    rows: [{
      name: 'Lentilles vertes',
      price: '6,30 €/kg'
    }, {
      name: 'Riz basmati',
      price: '4,80 €/kg'
    }, {
      name: 'Noix de cajou',
      price: 'aucun'
    }],
    onRow: () => undefined,
    rowLabel: r => \`Modifier le prix de \${String(r.name)}\`
  }
}`,...g.parameters?.docs?.source},description:{story:"Manual price list: product and price side by side (`fit`), whole row is the hover and click area.",...g.parameters?.docs?.description}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  name: 'Compact (défaut)',
  args: {
    columns: cols,
    rows: data
  }
}`,...y.parameters?.docs?.source},description:{story:`Default: columns take their content width plus the column gap and hug the left.`,...y.parameters?.docs?.description}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    columns: cols,
    rows: data,
    layout: 'fill'
  }
}`,...b.parameters?.docs?.source},description:{story:'`layout="fill"` opts back into full width.',...b.parameters?.docs?.description}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    columns: cols,
    rows: data
  },
  render: () => <SortableDemo />
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    columns: [{
      key: 'd',
      label: 'Arrivée'
    }, {
      key: 'p',
      label: 'Produit'
    }, {
      key: 'q',
      label: 'Quantité',
      num: true
    }],
    rows: [{
      d: '19/11/26',
      p: 'Lentilles vertes',
      q: '25 kg'
    }, {
      d: '19/11/26',
      p: 'Riz basmati',
      q: '10 kg'
    }, {
      d: '18/11/26',
      p: 'Yaourt fermier',
      q: '24 pots'
    }, {
      d: '18/11/26',
      p: 'Noix de cajou',
      q: '5 kg'
    }, {
      d: '17/11/26',
      p: 'Quinoa',
      q: '8 kg'
    }],
    groupBy: r => String(r.d),
    onRow: () => undefined
  }
}`,...C.parameters?.docs?.source}}},T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  args: {
    columns: cols,
    rows: data
  },
  render: () => <ReorderableDemo />
}`,...T.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    columns: cols,
    rows: data
  },
  render: () => <InlineEditDemo />
}`,...D.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  args: {
    columns: cols,
    rows: data
  },
  render: () => <Stack maxWidth="size-form-w">
      <DataTable columns={[{
      key: 'name',
      label: 'Produit',
      wrap: true
    }, {
      key: 'lot',
      label: 'Lot'
    }, {
      key: 'qty',
      label: 'Quantité',
      num: true
    }]} rows={[{
      name: 'Barquette de fruits (etiquette prix) pour la vente à emporter',
      lot: 'L-2041',
      qty: '12,500 kg'
    }, {
      name: 'Lentilles vertes',
      lot: 'L-2042',
      qty: '3,250 kg'
    }]} />
    </Stack>
}`,...O.parameters?.docs?.source},description:{story:"`wrap` on the long text column: at a narrow width it wraps at word boundaries, numbers and amounts stay whole.",...O.parameters?.docs?.description}}};var k=[`Lots`,`MoneyCells`,`KeyboardRows`,`PriceList`,`Compact`,`Fill`,`Sortable`,`Grouped`,`Reorderable`,`InlineEdit`,`WrapColumn`];export{y as Compact,b as Fill,C as Grouped,D as InlineEdit,h as KeyboardRows,p as Lots,m as MoneyCells,g as PriceList,T as Reorderable,S as Sortable,O as WrapColumn,k as __namedExportsOrder,f as default};