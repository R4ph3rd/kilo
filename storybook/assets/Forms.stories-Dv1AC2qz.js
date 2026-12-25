import{t as e}from"./DateTimeField-9b30EuCQ.js";import{t}from"./FileField-B9oceKmc.js";import{t as n}from"./Stack-DeZ1yU4G.js";import{t as r}from"./TextArea-k1Ma-hpY.js";import{t as i}from"./jsx-runtime-2GNJ6dy-.js";var a=i(),o={title:`Forms/Back office fields`,parameters:{layout:`padded`}},s={render:()=>(0,a.jsxs)(n,{gap:4,children:[(0,a.jsx)(r,{label:`Description en boutique`,maxLength:500,defaultValue:`Lentilles vertes du Puy, en vrac.`,hint:`Visible par les clients.`}),(0,a.jsx)(r,{label:`Retrait`,error:`Le texte est obligatoire.`,required:!0}),(0,a.jsx)(t,{label:`Photo`,accept:`image/*`,onFiles:()=>{},hint:`JPEG ou PNG.`}),(0,a.jsx)(t,{label:`Photo (envoi)`,busy:!0,onFiles:()=>{}}),(0,a.jsx)(e,{label:`Début de l'offre`,value:`2026-12-31T08:30`,onChange:()=>{}})]})};s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  render: () => <Stack gap={4}>
      <TextArea label="Description en boutique" maxLength={500} defaultValue="Lentilles vertes du Puy, en vrac." hint="Visible par les clients." />
      <TextArea label="Retrait" error="Le texte est obligatoire." required />
      <FileField label="Photo" accept="image/*" onFiles={() => {}} hint="JPEG ou PNG." />
      <FileField label="Photo (envoi)" busy onFiles={() => {}} />
      <DateTimeField label="Début de l'offre" value="2026-12-31T08:30" onChange={() => {}} />
    </Stack>
}`,...s.parameters?.docs?.source}}};var c=[`OfferForm`];export{s as OfferForm,c as __namedExportsOrder,o as default};