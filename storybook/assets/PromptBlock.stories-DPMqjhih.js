import{t as e}from"./PromptBlock-BpQRUxZq.js";var t={title:`Actions/PromptBlock`,component:e,tags:[`autodocs`]},n={args:{title:`Changer les polices`,description:`À coller dans votre assistant, à la racine du projet.`,text:`Dans site/site.config.json, remplace la police des titres.
Ne modifie aucun autre fichier, puis lance la vérification.`}},r={args:{title:`Commande`,text:`pnpm site:check --config site/site.config.json `.repeat(6)}};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: {
    title: 'Changer les polices',
    description: 'À coller dans votre assistant, à la racine du projet.',
    text: 'Dans site/site.config.json, remplace la police des titres.\\nNe modifie aucun autre fichier, puis lance la vérification.'
  }
}`,...n.parameters?.docs?.source}}},r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`{
  args: {
    title: 'Commande',
    text: 'pnpm site:check --config site/site.config.json '.repeat(6)
  }
}`,...r.parameters?.docs?.source}}};var i=[`Prompt`,`LongLine`];export{r as LongLine,n as Prompt,i as __namedExportsOrder,t as default};