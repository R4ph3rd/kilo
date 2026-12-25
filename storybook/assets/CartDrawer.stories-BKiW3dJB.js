import{t as e}from"./CartLine-CovzJTci.js";import{t}from"./CartSummary-CP2Rf6W7.js";import{t as n}from"./EmptyState-ChBmbAhl.js";import{t as r}from"./CartDrawer-BaTIizvQ.js";import{t as i}from"./jsx-runtime-2GNJ6dy-.js";var a=i(),o={title:`Storefront/CartDrawer`,component:r,tags:[`autodocs`],parameters:{layout:`fullscreen`},args:{open:!0,title:`Votre panier`,onClose:()=>{},children:null}},s={args:{children:(0,a.jsxs)(a.Fragment,{children:[(0,a.jsx)(e,{name:`Pommes Gala`,category:`fruits`,unit:`pièce`,unitPrice:125e4,quantity:2,lineTotal:25e5,onQuantityChange:()=>{},onRemove:()=>{}}),(0,a.jsx)(e,{name:`Lentilles vertes du Puy`,category:`vrac-sale`,unit:`kg`,unitPrice:63e5,weightOptions:[{value:250,label:`250 g`},{value:500,label:`500 g`},{value:1e3,label:`1 kg`}],weight:500,estimated:!0,lineTotal:315e4,onWeightChange:()=>{},onRemove:()=>{}})]}),footer:(0,a.jsx)(t,{itemsCount:2,subtotal:565e4,estimated:!0,ctaLabel:`Commander`,onCta:()=>{}})}},c={args:{children:(0,a.jsx)(n,{title:`Votre panier est vide`,icon:`cart`,children:`Ajoutez des produits depuis la boutique.`})}},l={args:{...s.args,fullScreenOnMobile:!0}};s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    children: <>
        <CartLine name="Pommes Gala" category="fruits" unit="pièce" unitPrice={1_250_000} quantity={2} lineTotal={2_500_000} onQuantityChange={() => {}} onRemove={() => {}} />
        <CartLine name="Lentilles vertes du Puy" category="vrac-sale" unit="kg" unitPrice={6_300_000} weightOptions={[{
        value: 250,
        label: '250 g'
      }, {
        value: 500,
        label: '500 g'
      }, {
        value: 1000,
        label: '1 kg'
      }]} weight={500} estimated lineTotal={3_150_000} onWeightChange={() => {}} onRemove={() => {}} />
      </>,
    footer: <CartSummary itemsCount={2} subtotal={5_650_000} estimated ctaLabel="Commander" onCta={() => {}} />
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    children: <EmptyState title="Votre panier est vide" icon="cart">
        Ajoutez des produits depuis la boutique.
      </EmptyState>
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    ...WithLines.args,
    fullScreenOnMobile: true
  }
}`,...l.parameters?.docs?.source}}};var u=[`WithLines`,`Empty`,`FullScreenOnMobile`];export{c as Empty,l as FullScreenOnMobile,s as WithLines,u as __namedExportsOrder,o as default};