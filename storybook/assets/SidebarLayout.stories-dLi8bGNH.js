import{t as e}from"./CategoryNav-BcgJAqzr.js";import{t}from"./Container-DEHP50Be.js";import{t as n}from"./Grid-NoUgdWdt.js";import{t as r}from"./ProductCard-DdEcZzFx.js";import{t as i}from"./SidebarLayout-B2se44De.js";import{t as a}from"./jsx-runtime-2GNJ6dy-.js";var o=a(),s={title:`Layout/SidebarLayout`,component:i,tags:[`autodocs`],parameters:{layout:`fullscreen`}},c={args:{aside:null,children:null},render:()=>(0,o.jsx)(t,{children:(0,o.jsx)(i,{asideLabel:`Catégories`,aside:(0,o.jsx)(e,{label:`Catégories`,value:`fruits`,items:[{id:`all`,label:`Tout`,count:6},{id:`fruits`,label:`Fruits`,count:3},{id:`legumes`,label:`Légumes`,count:3}]}),children:(0,o.jsxs)(n,{min:`size-card-w`,gap:4,children:[(0,o.jsx)(r,{name:`Pommes Gala`,category:`fruits`,price:32e5,unit:`kg`}),(0,o.jsx)(r,{name:`Poires`,category:`fruits`,price:39e5,unit:`kg`,stock:`low`}),(0,o.jsx)(r,{name:`Carottes`,category:`legumes`,price:21e5,unit:`kg`})]})})})};c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    aside: null,
    children: null
  },
  render: () => <Container>
      <SidebarLayout asideLabel="Catégories" aside={<CategoryNav label="Catégories" value="fruits" items={[{
      id: 'all',
      label: 'Tout',
      count: 6
    }, {
      id: 'fruits',
      label: 'Fruits',
      count: 3
    }, {
      id: 'legumes',
      label: 'Légumes',
      count: 3
    }]} />}>
        <Grid min="size-card-w" gap={4}>
          <ProductCard name="Pommes Gala" category="fruits" price={3_200_000} unit="kg" />
          <ProductCard name="Poires" category="fruits" price={3_900_000} unit="kg" stock="low" />
          <ProductCard name="Carottes" category="legumes" price={2_100_000} unit="kg" />
        </Grid>
      </SidebarLayout>
    </Container>
}`,...c.parameters?.docs?.source}}};var l=[`CategoriesAndProducts`];export{c as CategoriesAndProducts,l as __namedExportsOrder,s as default};