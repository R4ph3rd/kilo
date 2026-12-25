import{t as e}from"./Button-NgOCMO6N.js";import{t}from"./Grid-NoUgdWdt.js";import{t as n}from"./Select-DWAzo5kg.js";import{t as r}from"./TextField-u6p-VPy3.js";import{t as i}from"./Stack-DeZ1yU4G.js";import{t as a}from"./jsx-runtime-2GNJ6dy-.js";var o=a(),s={title:`Layout/Two-column form`,component:i},c={render:()=>(0,o.jsxs)(i,{gap:4,maxWidth:`size-form-w`,children:[(0,o.jsxs)(t,{min:`size-field-w`,gap:4,children:[(0,o.jsx)(r,{label:`Numéro de lot`}),(0,o.jsx)(r,{label:`DLC`,placeholder:`jj/mm/aaaa`}),(0,o.jsx)(r,{label:`Quantité`,suffix:`g`,inputMode:`numeric`}),(0,o.jsx)(n,{label:`Contenant`,options:[`Bocal 500 g`,`Sachet 1 kg`]})]}),(0,o.jsx)(`div`,{children:(0,o.jsx)(e,{variant:`primary`,size:`lg`,children:`Reconditionner`})})]}),args:{}};c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  render: () => <Stack gap={4} maxWidth="size-form-w">
      <Grid min="size-field-w" gap={4}>
        <TextField label="Numéro de lot" />
        <TextField label="DLC" placeholder="jj/mm/aaaa" />
        <TextField label="Quantité" suffix="g" inputMode="numeric" />
        <Select label="Contenant" options={['Bocal 500 g', 'Sachet 1 kg']} />
      </Grid>
      <div>
        <Button variant="primary" size="lg">
          Reconditionner
        </Button>
      </div>
    </Stack>,
  args: {}
}`,...c.parameters?.docs?.source},description:{story:'Two-column form pattern (R-F7): `Stack maxWidth="size-form-w"` caps the form, a `Grid min="size-field-w"`\nputs two fields side by side and falls back to one column when the container is narrower than two fields.',...c.parameters?.docs?.description}}};var l=[`TwoColumnForm`];export{c as TwoColumnForm,l as __namedExportsOrder,s as default};