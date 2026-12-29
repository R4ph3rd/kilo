import{s as e}from"./iframe-3GeUkZ47.js";import{t}from"./react-CU92pqRo.js";import{t as n}from"./lentilles-B7aRkTzw.js";import{t as r}from"./Grid-BaXOxMoL.js";import{t as i}from"./ProductCard-DvgTveVQ.js";import{t as a}from"./jsx-runtime-DKNKS0Fp.js";var o=e(t(),1),s=a(),c={title:`Storefront/ProductCard`,component:i,tags:[`autodocs`],args:{name:`Pommes Gala`,description:`Croquantes et sucrées, cueillies à moins de 50 km.`,price:32e5,unit:`kg`,category:`fruits`}},l=[{value:250,label:`250 g`},{value:500,label:`500 g`},{value:1e3,label:`1 kg`}],u={},d={args:{stock:`low`}},f={args:{stock:`out`}},p={args:{price:4e6,promoPrice:32e5}},m={args:{unit:`pièce`,price:125e4,quantity:2}},h={args:{name:`Lentilles vertes du Puy`,category:`vrac-sale`,description:`En vrac, à la pesée.`,price:63e5,weightOptions:l,weight:500,estimatedTotal:315e4}};function g(e){let[t,n]=(0,o.useState)(0),[a,c]=(0,o.useState)(500),[u,d]=(0,o.useState)(0);return(0,s.jsxs)(r,{min:`size-card-w`,gap:4,children:[(0,s.jsx)(i,{...e,unit:`pièce`,price:125e4,quantity:t,onAdd:()=>{n(1),d(u+1)},onQuantityChange:n,feedback:u?`Ajouté au panier`:void 0,feedbackKey:u}),(0,s.jsx)(i,{...e,name:`Amandes entières`,category:`vrac-sale`,price:149e5,unit:`kg`,weightOptions:l,weight:a,onWeightChange:c,estimatedTotal:14900*a})]})}var _={name:`Interactive`,render:e=>(0,s.jsx)(g,{...e})},v={render:e=>(0,s.jsxs)(r,{min:`size-card-w`,gap:4,children:[(0,s.jsx)(i,{...e,name:`Carottes`,description:`De saison.`}),(0,s.jsx)(i,{...e,name:`Lentilles vertes du Puy, agriculture biologique`,description:`En vrac, à la pesée. Récolte de l'année, conservation au sec.`,weightOptions:l,weight:500,estimatedTotal:315e4}),(0,s.jsx)(i,{...e,name:`Miel de fleurs`,unit:`pièce`,price:75e5})]})},y={render:e=>(0,s.jsxs)(r,{min:`size-card-w`,gap:4,children:[(0,s.jsx)(i,{...e,name:`Pommes Gala`,imageSrc:n}),(0,s.jsx)(i,{...e,name:`Lentilles vertes`,imageSrc:n,imageGenerated:!0,price:63e5,weightOptions:l,weight:500,estimatedTotal:315e4}),(0,s.jsx)(i,{...e,name:`Lentilles corail`,imageSrc:n,stock:`low`})]})},b={args:{name:`Lentilles vertes`,price:63e5,unit:`kg`},render:e=>(0,s.jsxs)(r,{min:`size-card-w`,gap:3,children:[(0,s.jsx)(i,{...e,imageSrc:n,imageGenerated:!0,stock:`low`}),(0,s.jsx)(i,{...e,name:`Lentilles corail`,imageSrc:n})]})};u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    stock: 'low'
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    stock: 'out'
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    price: 4_000_000,
    promoPrice: 3_200_000
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    unit: 'pièce',
    price: 1_250_000,
    quantity: 2
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes du Puy',
    category: 'vrac-sale',
    description: 'En vrac, à la pesée.',
    price: 6_300_000,
    weightOptions: weights,
    weight: 500,
    estimatedTotal: 3_150_000
  }
}`,...h.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  name: 'Interactive',
  render: a => <Interactive {...a} />
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  render: args => <Grid min="size-card-w" gap={4}>
      <ProductCard {...args} name="Carottes" description="De saison." />
      <ProductCard {...args} name="Lentilles vertes du Puy, agriculture biologique" description="En vrac, à la pesée. Récolte de l'année, conservation au sec." weightOptions={weights} weight={500} estimatedTotal={3_150_000} />
      <ProductCard {...args} name="Miel de fleurs" unit="pièce" price={7_500_000} />
    </Grid>
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  render: args => <Grid min="size-card-w" gap={4}>
      <ProductCard {...args} name="Pommes Gala" imageSrc={lentils} />
      <ProductCard {...args} name="Lentilles vertes" imageSrc={lentils} imageGenerated price={6_300_000} weightOptions={weights} weight={500} estimatedTotal={3_150_000} />
      <ProductCard {...args} name="Lentilles corail" imageSrc={lentils} stock="low" />
    </Grid>
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'Lentilles vertes',
    price: 6_300_000,
    unit: 'kg'
  },
  render: args => <Grid min="size-card-w" gap={3}>
      <ProductCard {...args} imageSrc={lentils} imageGenerated stock="low" />
      <ProductCard {...args} name="Lentilles corail" imageSrc={lentils} />
    </Grid>
}`,...b.parameters?.docs?.source}}};var x=[`InStock`,`LowStock`,`OutOfStock`,`Promo`,`InCart`,`Weighed`,`Interactive_`,`AlignedRow`,`MixedPhotoRow`,`AiGeneratedPhoto`];export{b as AiGeneratedPhoto,v as AlignedRow,m as InCart,u as InStock,_ as Interactive_,d as LowStock,y as MixedPhotoRow,f as OutOfStock,p as Promo,h as Weighed,x as __namedExportsOrder,c as default};