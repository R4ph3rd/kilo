import{s as e}from"./iframe-3GeUkZ47.js";import{t}from"./react-CU92pqRo.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./Icon-Dl0YU2vE.js";import{t as i}from"./jsx-runtime-DKNKS0Fp.js";var a=e(t(),1),o=i();function s({label:e,hideLabel:t,options:i,value:s,defaultValue:c,onChange:l,name:u,disabled:d,className:f,id:p,"data-testid":m}){let h=(0,a.useId)(),[g,_]=(0,a.useState)(c??null),v=s===void 0?g:s;return(0,o.jsxs)(`fieldset`,{className:n(`kl-choices`,f),id:p,"data-testid":m,role:`radiogroup`,"aria-labelledby":h+`l`,disabled:d,children:[(0,o.jsx)(`legend`,{id:h+`l`,className:t?`kl-sr`:`kl-choices__label`,children:e}),(0,o.jsx)(`div`,{className:`kl-choices__list`,children:i.map((e,t)=>{let i=v===e.value,a=d||e.disabled,s=`${h}t${t}`,c=`${h}d${t}`;return(0,o.jsxs)(`label`,{className:n(`kl-choice`,i&&`is-selected`,a&&`is-disabled`),children:[(0,o.jsx)(`input`,{type:`radio`,className:`kl-choice__input`,name:u??h,value:e.value,checked:i,disabled:a,"aria-labelledby":s,"aria-describedby":e.description?c:void 0,onChange:()=>{_(e.value),l?.(e.value)}}),(0,o.jsx)(`span`,{className:`kl-choice__mark`,"aria-hidden":`true`,children:i&&(0,o.jsx)(r,{name:`check`,size:20})}),e.icon&&(0,o.jsx)(`span`,{className:`kl-choice__icon`,"aria-hidden":`true`,children:(0,o.jsx)(r,{name:e.icon,size:32})}),(0,o.jsx)(`span`,{id:s,className:`kl-choice__title`,children:e.title}),e.description&&(0,o.jsx)(`span`,{id:c,className:`kl-choice__desc`,children:e.description})]},e.value)})})]})}s.__docgenInfo={description:`Big touch cards, one choice among a few. Native radios: Tab enters the group, the arrows move the
selection, Space selects.`,methods:[],displayName:`ChoiceCardGroup`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},label:{required:!0,tsType:{name:`string`},description:`Question asked, the accessible name of the group (already translated).`},hideLabel:{required:!1,tsType:{name:`boolean`},description:"Keeps `label` as the accessible name but hides it (the screen title already asks)."},options:{required:!0,tsType:{name:`Array`,elements:[{name:`ChoiceCardOption`}],raw:`ChoiceCardOption[]`},description:``},value:{required:!1,tsType:{name:`union`,raw:`string | null`,elements:[{name:`string`},{name:`null`}]},description:"Controlled selection. `null`: nothing selected."},defaultValue:{required:!1,tsType:{name:`string`},description:``},onChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(value: string) => void`,signature:{arguments:[{type:{name:`string`},name:`value`}],return:{name:`void`}}},description:``},name:{required:!1,tsType:{name:`string`},description:`Name of the native radios. Generated when absent.`},disabled:{required:!1,tsType:{name:`boolean`},description:``}}};var c={title:`Setup/ChoiceCardGroup`,component:s,tags:[`autodocs`],args:{label:`Comment voulez-vous commencer ?`,options:[{value:`empty`,title:`Magasin vide`,description:`Vous créez vos propres produits.`,icon:`box`},{value:`bulk`,title:`Jeu d'essai vrac`,description:`Des bacs et des produits pour essayer.`,icon:`scale`},{value:`greens`,title:`Jeu d'essai primeur`,description:`Des fruits et légumes pour essayer.`,icon:`leaf`}]}},l={},u={args:{defaultValue:`bulk`}},d={args:{defaultValue:`empty`,disabled:!0}},f={args:{options:[{value:`empty`,title:`Magasin vide`,icon:`box`},{value:`bulk`,title:`Jeu d'essai vrac`,icon:`scale`,disabled:!0}]}};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    defaultValue: 'bulk'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    defaultValue: 'empty',
    disabled: true
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    options: [{
      value: 'empty',
      title: 'Magasin vide',
      icon: 'box'
    }, {
      value: 'bulk',
      title: "Jeu d'essai vrac",
      icon: 'scale',
      disabled: true
    }]
  }
}`,...f.parameters?.docs?.source}}};var p=[`NothingSelected`,`Selected`,`Disabled`,`OneOptionDisabled`];export{d as Disabled,l as NothingSelected,f as OneOptionDisabled,u as Selected,p as __namedExportsOrder,c as default};