import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./Icon-BxICEHc0.js";import{t as i}from"./jsx-runtime-2GNJ6dy-.js";var a=e(t(),1),o=i();function s({stream:e=null,label:t,state:i,errorText:s,className:c,id:l,"data-testid":u}){let d=(0,a.useRef)(null),f=i??(e?`active`:`idle`),p=f===`active`;return(0,a.useEffect)(()=>{let t=d.current;t&&(t.srcObject=p?e:null)},[e,p]),(0,o.jsx)(`div`,{className:n(`kl-camera`,`kl-camera--${f}`,c),id:l,"data-testid":u,"data-state":f,role:`group`,"aria-label":t,children:p?(0,o.jsx)(`video`,{ref:d,className:`kl-camera__video`,autoPlay:!0,playsInline:!0,muted:!0,"aria-label":t}):(0,o.jsxs)(`div`,{className:`kl-camera__ph`,role:f===`error`?`alert`:void 0,children:[(0,o.jsx)(r,{name:f===`error`?`alert`:`scan`,size:32}),(0,o.jsx)(`span`,{children:f===`error`?s??t:t})]})})}s.__docgenInfo={description:`Live camera preview (barcode and QR scan), full container width, fixed aspect ratio.`,methods:[],displayName:`CameraPreview`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},stream:{required:!1,tsType:{name:`union`,raw:`MediaStream | null`,elements:[{name:`MediaStream`},{name:`null`}]},description:`Live camera stream attached to the video element.`,defaultValue:{value:`null`,computed:!1}},label:{required:!0,tsType:{name:`string`},description:`Accessible name already translated (also the idle placeholder text).`},state:{required:!1,tsType:{name:`union`,raw:`'idle' | 'active' | 'error'`,elements:[{name:`literal`,value:`'idle'`},{name:`literal`,value:`'active'`},{name:`literal`,value:`'error'`}]},description:"Default: `active` when a stream is given, otherwise `idle`."},errorText:{required:!1,tsType:{name:`string`},description:"Error text already translated, shown in the `error` state."}}};var c={title:`Receiving/CameraPreview`,component:s,tags:[`autodocs`],args:{label:`Aperçu de la caméra`}},l={args:{state:`idle`,label:`Caméra en attente`}},u={args:{state:`error`,errorText:`Accès à la caméra refusé : autorisez-la dans les réglages.`}},d={args:{state:`idle`},decorators:[e=>(0,o.jsx)(`div`,{style:{width:320},children:(0,o.jsx)(e,{})})]};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    state: 'idle',
    label: 'Caméra en attente'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    state: 'error',
    errorText: 'Accès à la caméra refusé : autorisez-la dans les réglages.'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    state: 'idle'
  },
  decorators: [S => <div style={{
    width: 320
  }}>
        <S />
      </div>]
}`,...d.parameters?.docs?.source}}};var f=[`Idle`,`Error`,`Narrow`];export{u as Error,l as Idle,d as Narrow,f as __namedExportsOrder,c as default};