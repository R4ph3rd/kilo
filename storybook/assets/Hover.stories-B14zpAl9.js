import{t as e}from"./Button-NgOCMO6N.js";import{t}from"./Chip-CcTDrsyo.js";import{t as n}from"./IconButton-s4AMYc-k.js";import{t as r}from"./Inline-CcWY1OSr.js";import{t as i}from"./ProductTile-B0Ns4iaH.js";import{t as a}from"./SegmentedControl-CKtyI1VT.js";import{t as o}from"./Stack-DeZ1yU4G.js";import{t as s}from"./Tabs-B8CwOKVI.js";import{t as c}from"./TextField-u6p-VPy3.js";import{t as l}from"./jsx-runtime-2GNJ6dy-.js";var u=l(),d={title:`Foundations/Survol`,parameters:{layout:`padded`}},f={render:()=>(0,u.jsxs)(o,{gap:6,children:[(0,u.jsxs)(r,{gap:3,children:[(0,u.jsx)(e,{variant:`primary`,children:`Primaire`}),(0,u.jsx)(e,{variant:`primary`,className:`is-hover`,children:`Primaire survolé`}),(0,u.jsx)(e,{variant:`secondary`,children:`Secondaire`}),(0,u.jsx)(e,{variant:`secondary`,className:`is-hover`,children:`Secondaire survolé`}),(0,u.jsx)(e,{variant:`ghost`,children:`Discret`}),(0,u.jsx)(e,{variant:`ghost`,className:`is-hover`,children:`Discret survolé`}),(0,u.jsx)(n,{icon:`settings`,label:`Réglages`,className:`is-hover`})]}),(0,u.jsxs)(r,{gap:3,children:[(0,u.jsx)(t,{children:`Repos`}),(0,u.jsx)(t,{className:`is-hover`,children:`Survolé`}),(0,u.jsx)(t,{selected:!0,children:`Sélectionné`})]}),(0,u.jsxs)(r,{gap:3,align:`start`,children:[(0,u.jsx)(i,{name:`Lentilles vertes`,price:63e5,category:`bulk`}),(0,u.jsx)(i,{name:`Lentilles vertes`,price:63e5,category:`bulk`,className:`is-hover`}),(0,u.jsx)(i,{name:`Lentilles vertes`,price:63e5,category:`bulk`,selected:!0})]}),(0,u.jsx)(c,{label:`Champ (survolez-le : la bordure se fonce)`,defaultValue:`Noix`}),(0,u.jsx)(a,{label:`Mode`,options:[{value:`a`,label:`Montant libre`},{value:`b`,label:`Catalogue`}]}),(0,u.jsx)(s,{label:`Zones`,tabs:[{value:`a`,label:`Zone dynamique`},{value:`b`,label:`Épinglés`}]})]})};f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  render: () => <Stack gap={6}>
      <Inline gap={3}>
        <Button variant="primary">Primaire</Button>
        <Button variant="primary" className="is-hover">
          Primaire survolé
        </Button>
        <Button variant="secondary">Secondaire</Button>
        <Button variant="secondary" className="is-hover">
          Secondaire survolé
        </Button>
        <Button variant="ghost">Discret</Button>
        <Button variant="ghost" className="is-hover">
          Discret survolé
        </Button>
        <IconButton icon="settings" label="Réglages" className="is-hover" />
      </Inline>
      <Inline gap={3}>
        <Chip>Repos</Chip>
        <Chip className="is-hover">Survolé</Chip>
        <Chip selected>Sélectionné</Chip>
      </Inline>
      <Inline gap={3} align="start">
        <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" />
        <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" className="is-hover" />
        <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" selected />
      </Inline>
      <TextField label="Champ (survolez-le : la bordure se fonce)" defaultValue="Noix" />
      <SegmentedControl label="Mode" options={[{
      value: 'a',
      label: 'Montant libre'
    }, {
      value: 'b',
      label: 'Catalogue'
    }]} />
      <Tabs label="Zones" tabs={[{
      value: 'a',
      label: 'Zone dynamique'
    }, {
      value: 'b',
      label: 'Épinglés'
    }]} />
    </Stack>
}`,...f.parameters?.docs?.source},description:{story:"Hover states (R-G7). Real hover works with a mouse (the rules sit under `@media (hover: hover)`\nso a touch screen never keeps one). In this story the `is-hover` class forces the look so it\ncan be reviewed and snapshotted without a pointer.",...f.parameters?.docs?.description}}};var p=[`Survol`];export{f as Survol,p as __namedExportsOrder,d as default};