import{t as e}from"./PromptBlock-BpQRUxZq.js";import{t}from"./Text-BjibVkeC.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./jsx-runtime-2GNJ6dy-.js";var i=r();function a({steps:e,label:t,level:r=3,className:a,id:o,"data-testid":s}){let c=`h${r}`;return(0,i.jsx)(`ol`,{className:n(`kl-guide`,a),id:o,"data-testid":s,"aria-label":t,role:`list`,children:e.map((e,t)=>(0,i.jsxs)(`li`,{className:`kl-guide__step`,children:[(0,i.jsx)(`span`,{className:`kl-guide__num`,"aria-hidden":`true`,children:t+1}),(0,i.jsxs)(`div`,{className:`kl-guide__main`,children:[(0,i.jsx)(c,{className:`kl-guide__title`,children:e.title}),e.children&&(0,i.jsx)(`div`,{className:`kl-guide__body`,children:e.children})]})]},e.id??e.title))})}a.__docgenInfo={description:"Numbered instructions read one after the other, each with its own content. For the position in a\nform or a wizard use `StepIndicator`.",methods:[],displayName:`GuideSteps`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},steps:{required:!0,tsType:{name:`Array`,elements:[{name:`GuideStep`}],raw:`GuideStep[]`},description:``},label:{required:!0,tsType:{name:`string`},description:`Accessible name of the list.`},level:{required:!1,tsType:{name:`union`,raw:`2 | 3 | 4`,elements:[{name:`literal`,value:`2`},{name:`literal`,value:`3`},{name:`literal`,value:`4`}]},description:`Heading level of the step titles. Default 3.`,defaultValue:{value:`3`,computed:!1}}}};var o={title:`Navigation/GuideSteps`,component:a,tags:[`autodocs`]},s={args:{label:`Personnaliser mon site`,steps:[{title:`Récupérer le modèle`,children:(0,i.jsx)(t,{children:`Créez votre copie du modèle.`})},{title:`Changer les couleurs`,children:(0,i.jsx)(e,{title:`Demande à coller`,text:`Change la couleur principale du site en vert sapin, sans toucher au reste.`})},{title:`Publier`}]}};s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Personnaliser mon site',
    steps: [{
      title: 'Récupérer le modèle',
      children: <Text>Créez votre copie du modèle.</Text>
    }, {
      title: 'Changer les couleurs',
      children: <PromptBlock title="Demande à coller" text="Change la couleur principale du site en vert sapin, sans toucher au reste." />
    }, {
      title: 'Publier'
    }]
  }
}`,...s.parameters?.docs?.source}}};var c=[`SiteGuide`];export{s as SiteGuide,c as __namedExportsOrder,o as default};