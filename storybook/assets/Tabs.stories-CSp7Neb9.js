import{t as e}from"./Tabs-B8CwOKVI.js";import{t}from"./jsx-runtime-2GNJ6dy-.js";var n=t(),r={title:`Navigation/Tabs`,component:e,tags:[`autodocs`]},i=[{value:`dyn`,label:`Zone dynamique`,icon:`sparkles`,content:(0,n.jsx)(`p`,{children:`Tuiles dynamiques`})},{value:`pin`,label:`Épinglés`,count:12,icon:`pin`,content:(0,n.jsx)(`p`,{children:`Tuiles épinglées`})},{value:`cat`,label:`Catalogue`,count:240,icon:`search`,content:(0,n.jsx)(`p`,{children:`Catalogue complet`})}],a={args:{label:`Produits`,tabs:i}},o={args:{label:`Produits`,keepMounted:!0,tabs:i.map(e=>({...e,content:(0,n.jsx)(`input`,{"aria-label":`Recherche ${e.label}`})}))}},s={args:{label:`Produits`,tabs:i.map((e,t)=>({...e,disabled:t===1}))}};a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Produits',
    tabs
  }
}`,...a.parameters?.docs?.source},description:{story:`Till centre: three tabs replace three stacked sections (R-F4).`,...a.parameters?.docs?.description}}},o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Produits',
    keepMounted: true,
    tabs: tabs.map(t => ({
      ...t,
      content: <input aria-label={\`Recherche \${t.label}\`} />
    }))
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    label: 'Produits',
    tabs: tabs.map((t, i) => ({
      ...t,
      disabled: i === 1
    }))
  }
}`,...s.parameters?.docs?.source}}};var c=[`Till`,`KeepMounted`,`WithDisabledTab`];export{o as KeepMounted,a as Till,s as WithDisabledTab,c as __namedExportsOrder,r as default};