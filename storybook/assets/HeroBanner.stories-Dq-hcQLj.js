import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./cx-Bi0ZEjD9.js";import{t as r}from"./Button-NgOCMO6N.js";import{t as i}from"./IconButton-s4AMYc-k.js";import{t as a}from"./ProductImage-BcsRqiR9.js";import{t as o}from"./jsx-runtime-2GNJ6dy-.js";var s=e(t(),1),c=o(),l={region:`Offres du moment`,previous:`Bannière précédente`,next:`Bannière suivante`,goTo:(e,t)=>`Aller à la bannière ${e} sur ${t}`,slide:(e,t)=>`${e} sur ${t}`};function u(){return typeof window<`u`&&!!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches}function d({slides:e,index:t,defaultIndex:o=0,onIndexChange:d,autoplayMs:f=0,labels:p,className:m,id:h,"data-testid":g}){let _={...l,...p},[v,y]=(0,s.useState)(o),[b,x]=(0,s.useState)(!1),S=e.length,C=S?((t??v)%S+S)%S:0,w=e=>{let t=(e%S+S)%S;y(t),d?.(t)};if((0,s.useEffect)(()=>{if(!f||S<2||b||u())return;let e=setTimeout(()=>w(C+1),f);return()=>clearTimeout(e)},[f,S,b,C]),!S)return null;let T=S>1;return(0,c.jsxs)(`section`,{className:n(`kl-hero`,m),id:h,"data-testid":g,"aria-roledescription":`carrousel`,"aria-label":_.region,onMouseEnter:()=>x(!0),onMouseLeave:()=>x(!1),onFocus:()=>x(!0),onBlur:()=>x(!1),children:[e.map((e,t)=>(0,c.jsxs)(`div`,{className:n(`kl-hero__slide`,`kl-tone-`+(e.tone??`leaf`)),role:T?`group`:void 0,"aria-roledescription":T?`diapositive`:void 0,"aria-label":T?_.slide(t+1,S):void 0,hidden:t!==C,children:[(0,c.jsxs)(`div`,{className:`kl-hero__text`,children:[(0,c.jsx)(`h2`,{className:`kl-hero__title`,children:e.title}),e.text&&(0,c.jsx)(`p`,{className:`kl-hero__lead`,children:e.text}),e.ctaLabel&&(e.ctaHref?(0,c.jsx)(`a`,{className:`kl-btn kl-btn--primary kl-btn--lg kl-hero__cta`,href:e.ctaHref,children:(0,c.jsx)(`span`,{children:e.ctaLabel})}):(0,c.jsx)(r,{variant:`primary`,size:`lg`,onClick:e.onCta,className:`kl-hero__cta`,children:e.ctaLabel}))]}),(0,c.jsx)(`div`,{className:`kl-hero__media`,children:(0,c.jsx)(a,{src:e.imageSrc,alt:e.imageAlt??``,category:e.category,eager:t===0,fill:!0})})]},e.id)),T&&(0,c.jsxs)(`div`,{className:`kl-hero__controls`,children:[(0,c.jsx)(i,{icon:`chevron-left`,label:_.previous,variant:`secondary`,onClick:()=>w(C-1)}),(0,c.jsx)(`div`,{className:`kl-hero__dots`,children:e.map((e,t)=>(0,c.jsx)(`button`,{type:`button`,className:`kl-hero__dot`,"aria-label":_.goTo(t+1,S),"aria-current":t===C?`true`:void 0,onClick:()=>w(t)},e.id))}),(0,c.jsx)(i,{icon:`chevron-right`,label:_.next,variant:`secondary`,onClick:()=>w(C+1)})]})]})}d.__docgenInfo={description:`Promo banner carousel. One slide: no controls. Keyboard accessible, no swipe needed.`,methods:[],displayName:`HeroBanner`,props:{className:{required:!1,tsType:{name:`string`},description:``},id:{required:!1,tsType:{name:`string`},description:``},"data-testid":{required:!1,tsType:{name:`string`},description:``},slides:{required:!0,tsType:{name:`Array`,elements:[{name:`HeroSlide`}],raw:`HeroSlide[]`},description:``},index:{required:!1,tsType:{name:`number`},description:`Controlled index.`},defaultIndex:{required:!1,tsType:{name:`number`},description:``,defaultValue:{value:`0`,computed:!1}},onIndexChange:{required:!1,tsType:{name:`signature`,type:`function`,raw:`(index: number) => void`,signature:{arguments:[{type:{name:`number`},name:`index`}],return:{name:`void`}}},description:``},autoplayMs:{required:!1,tsType:{name:`number`},description:`Milliseconds between slides. 0 or absent: manual only. Never rotates when the user prefers reduced motion, or while hovered or focused.`,defaultValue:{value:`0`,computed:!1}},labels:{required:!1,tsType:{name:`Partial`,elements:[{name:`HeroBannerLabels`}],raw:`Partial<HeroBannerLabels>`},description:``}}};var f={title:`Storefront/HeroBanner`,component:d,tags:[`autodocs`]},p=[{id:`saison`,title:`Les fruits de saison sont arrivés`,text:`Pommes, poires et clémentines, cueillies près de chez vous.`,ctaLabel:`Voir les fruits`,category:`fruits`,tone:`blush`},{id:`vrac`,title:`-20 % sur les fruits secs en vrac`,text:`Amandes, noix et abricots, à la pesée, jusqu'au 15/01/2027.`,ctaLabel:`Découvrir`,category:`vrac-sale`,tone:`amber`},{id:`panier`,title:`Le panier de la semaine`,text:`Légumes frais, prêt à retirer en magasin.`,ctaLabel:`Voir le panier`,category:`legumes`,tone:`leaf`}],m={args:{slides:p}},h={args:{slides:[p[0]]}},g={args:{slides:p,autoplayMs:5e3}};p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`[{
  id: 'saison',
  title: 'Les fruits de saison sont arrivés',
  text: 'Pommes, poires et clémentines, cueillies près de chez vous.',
  ctaLabel: 'Voir les fruits',
  category: 'fruits',
  tone: 'blush'
}, {
  id: 'vrac',
  title: '-20 % sur les fruits secs en vrac',
  text: "Amandes, noix et abricots, à la pesée, jusqu'au 15/01/2027.",
  ctaLabel: 'Découvrir',
  category: 'vrac-sale',
  tone: 'amber'
}, {
  id: 'panier',
  title: 'Le panier de la semaine',
  text: 'Légumes frais, prêt à retirer en magasin.',
  ctaLabel: 'Voir le panier',
  category: 'legumes',
  tone: 'leaf'
}]`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    slides
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    slides: [slides[0] as HeroSlide]
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    slides,
    autoplayMs: 5000
  }
}`,...g.parameters?.docs?.source}}};var _=[`slides`,`Carousel`,`SingleBanner`,`Autoplay`];export{g as Autoplay,m as Carousel,h as SingleBanner,_ as __namedExportsOrder,f as default,p as slides};