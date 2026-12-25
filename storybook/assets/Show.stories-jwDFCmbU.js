import{t as e}from"./Banner-Dm3IlKVE.js";import{t}from"./cx-Bi0ZEjD9.js";import{t as n}from"./jsx-runtime-2GNJ6dy-.js";var r=n();function i({above:e,below:n,children:i,className:a,id:o,"data-testid":s}){return(0,r.jsx)(`div`,{className:t(`kl-show`,e&&`kl-show--above-`+e,n&&`kl-show--below-`+n,a),id:o,"data-testid":s,children:i})}i.__docgenInfo={description:"CSS-only visibility by viewport width, so app code never writes a media query or a pixel.\nThe wrapper has `display: contents` when visible and is `display: none` otherwise: nothing in the\nlayout moves, and server rendering needs no JavaScript. Hidden content is also removed from the\naccessibility tree. Prefer one responsive component; use `Show` to swap whole blocks.",methods:[],displayName:`Show`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},above:{required:!1,tsType:{name:`unknown`},description:"Visible from this breakpoint width up (`md` = 768 and wider)."},below:{required:!1,tsType:{name:`unknown`},description:"Visible below this breakpoint width (`md` = narrower than 768)."},children:{required:!0,tsType:{name:`ReactNode`},description:``}}};var a={title:`Layout/Show`,component:i,tags:[`autodocs`]},o={args:{children:null},render:()=>(0,r.jsxs)(r.Fragment,{children:[(0,r.jsx)(i,{below:`md`,children:(0,r.jsx)(e,{tone:`info`,title:`Mobile`,children:`Affiché sous 768 px de large.`})}),(0,r.jsx)(i,{above:`md`,children:(0,r.jsx)(e,{tone:`success`,title:`Bureau`,children:`Affiché à partir de 768 px de large.`})})]})};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    children: null
  },
  render: () => <>
      <Show below="md">
        <Banner tone="info" title="Mobile">
          Affiché sous 768 px de large.
        </Banner>
      </Show>
      <Show above="md">
        <Banner tone="success" title="Bureau">
          Affiché à partir de 768 px de large.
        </Banner>
      </Show>
    </>
}`,...o.parameters?.docs?.source}}};var s=[`MobileOrDesktop`];export{o as MobileOrDesktop,s as __namedExportsOrder,a as default};