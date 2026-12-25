import{t as e}from"./DataTable-BwOhoPAl.js";import{t}from"./Numpad-azpz5V9b.js";import{t as n}from"./StatCard-DM5mr2Dt.js";import{t as r}from"./Grid-NoUgdWdt.js";import{t as i}from"./jsx-runtime-2GNJ6dy-.js";var a=i(),o={title:`Layout/Grid`,component:r,tags:[`autodocs`]},s={render:e=>(0,a.jsxs)(r,{...e,children:[(0,a.jsx)(n,{label:`Ventes du jour`,value:`1 451 €`,tone:`leaf`}),(0,a.jsx)(n,{label:`Étiquettes`,value:`12`,tone:`blush`}),(0,a.jsx)(n,{label:`Lots à J-3`,value:`4`})]}),args:{columns:3,gap:4}},c={render:()=>(0,a.jsxs)(r,{columns:2,gap:8,children:[(0,a.jsx)(e,{caption:`Comptage des espèces`,columns:[{key:`k`,label:`Mode`,fit:!0},{key:`v`,label:`Compté`,num:!0}],rows:[{k:`Espèces`,v:`124,50 €`},{k:`Cartes`,v:`842,10 €`}]}),(0,a.jsx)(t,{label:`Espèces comptées`})]})};s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  render: args => <Grid {...args}>
      <StatCard label="Ventes du jour" value="1 451 €" tone="leaf" />
      <StatCard label="Étiquettes" value="12" tone="blush" />
      <StatCard label="Lots à J-3" value="4" />
    </Grid>,
  args: {
    columns: 3,
    gap: 4
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  render: () => <Grid columns={2} gap={8}>
      <DataTable caption="Comptage des espèces" columns={[{
      key: 'k',
      label: 'Mode',
      fit: true
    }, {
      key: 'v',
      label: 'Compté',
      num: true
    }]} rows={[{
      k: 'Espèces',
      v: '124,50 €'
    }, {
      k: 'Cartes',
      v: '842,10 €'
    }]} />
      <Numpad label="Espèces comptées" />
    </Grid>
}`,...c.parameters?.docs?.source},description:{story:"Two-column form pattern (day close, counts): values on the left, `Numpad` on the right. Two equal columns of `Grid`; the left column is a compact table, not stretched.",...c.parameters?.docs?.description}}};var l=[`ThreeColumns`,`ValuesAndNumpad`];export{s as ThreeColumns,c as ValuesAndNumpad,l as __namedExportsOrder,o as default};