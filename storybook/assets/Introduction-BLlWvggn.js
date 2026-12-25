import{t as e}from"./jsx-runtime-2GNJ6dy-.js";import{n as t}from"./lib-Cjj6Uz58.js";import{a as n}from"./dist-Gycdxsbq.js";var r=e();function i(e){let i={code:`code`,h1:`h1`,h2:`h2`,li:`li`,ol:`ol`,p:`p`,pre:`pre`,ul:`ul`,...t(),...e.components};return(0,r.jsxs)(r.Fragment,{children:[(0,r.jsx)(n,{title:`Introduction`}),`
`,(0,r.jsx)(i.h1,{id:`kilo-design-system`,children:`Kilo design system`}),`
`,(0,r.jsx)(i.p,{children:`Kilo is the design system of a local-first till and back office for bulk grocers and greengrocers: receiving, stock, checkout, price labels. It borrows HelloFresh's warm cream ground, leaf green and small uppercase food tags, and Klarna's deep plum ink, pink accent, pill controls and condensed headlines.`}),`
`,(0,r.jsx)(i.h2,{id:`principles`,children:`Principles`}),`
`,(0,r.jsxs)(i.ol,{children:[`
`,(0,r.jsxs)(i.li,{children:[`Built for a queue. One main action per view, targets of at least `,(0,r.jsx)(i.code,{children:`size-touch`}),`, no motion that moves a tile during a sale.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Readable at 60 cm on a 15 inch screen. Running text at the till is `,(0,r.jsx)(i.code,{children:`caption`}),` (14px) or larger. `,(0,r.jsx)(i.code,{children:`overline`}),` is for badges only.`]}),`
`,(0,r.jsx)(i.li,{children:`Colour carries a role and always comes with a word or an icon.`}),`
`,(0,r.jsxs)(i.li,{children:[`Offline is normal. Show it with `,(0,r.jsx)(i.code,{children:`SyncStatus`}),` and keep every sale path open.`]}),`
`,(0,r.jsx)(i.li,{children:`Prices and weights are facts. Display the scale's weight untouched and freeze printed prices.`}),`
`]}),`
`,(0,r.jsx)(i.h2,{id:`content`,children:`Content`}),`
`,(0,r.jsxs)(i.ul,{children:[`
`,(0,r.jsx)(i.li,{children:`Interface copy is French, sentence case, addressed with « vous ».`}),`
`,(0,r.jsx)(i.li,{children:`Buttons name the act: « Encaisser 24,60 € », « Confirmer la ligne », « Imprimer ».`}),`
`,(0,r.jsx)(i.li,{children:`Errors state the fact and the way out: « Prix minimal : 5,70 €/kg ».`}),`
`,(0,r.jsxs)(i.li,{children:[`Numbers use French format: `,(0,r.jsx)(i.code,{children:`6,30 €/kg`}),`, `,(0,r.jsx)(i.code,{children:`0,742 kg`}),`, dates `,(0,r.jsx)(i.code,{children:`JJ/MM/AAAA`}),`, `,(0,r.jsx)(i.code,{children:`J-3`}),` for expiry countdowns. Format money with `,(0,r.jsx)(i.code,{children:`eur`}),` from `,(0,r.jsx)(i.code,{children:`@kilo/design-system`}),`.`]}),`
`,(0,r.jsx)(i.li,{children:`No emoji.`}),`
`]}),`
`,(0,r.jsx)(i.h2,{id:`colour`,children:`Colour`}),`
`,(0,r.jsxs)(i.ul,{children:[`
`,(0,r.jsxs)(i.li,{children:[`Ground `,(0,r.jsx)(i.code,{children:`bg`}),`, content on `,(0,r.jsx)(i.code,{children:`surface`}),`, recessed areas `,(0,r.jsx)(i.code,{children:`surface-sunken`}),`. Text in `,(0,r.jsx)(i.code,{children:`ink`}),`, secondary in `,(0,r.jsx)(i.code,{children:`ink-muted`}),`.`]}),`
`,(0,r.jsxs)(i.li,{children:[(0,r.jsx)(i.code,{children:`ink`}),` fill: the main action and the selected state.`]}),`
`,(0,r.jsxs)(i.li,{children:[(0,r.jsx)(i.code,{children:`leaf`}),`: money and validation (Encaisser, Confirmer), in stock, success.`]}),`
`,(0,r.jsxs)(i.li,{children:[(0,r.jsx)(i.code,{children:`blush`}),`: highlight (current section, Top ventes, selected container). Never a text colour on cream.`]}),`
`,(0,r.jsxs)(i.li,{children:[(0,r.jsx)(i.code,{children:`citrus`}),`: lots to sell before expiry. `,(0,r.jsx)(i.code,{children:`amber`}),`: low stock and prices to review. `,(0,r.jsx)(i.code,{children:`danger`}),`: refusal and destruction.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Category tints for tiles without photo: bulk `,(0,r.jsx)(i.code,{children:`lilac-soft`}),`, vegetables `,(0,r.jsx)(i.code,{children:`leaf-soft`}),`, fruit `,(0,r.jsx)(i.code,{children:`blush-soft`}),`, dry goods `,(0,r.jsx)(i.code,{children:`amber-soft`}),`.`]}),`
`,(0,r.jsx)(i.li,{children:`Light and dark themes share every token name. Light is the default for daylight shops.`}),`
`]}),`
`,(0,r.jsx)(i.h2,{id:`type`,children:`Type`}),`
`,(0,r.jsxs)(i.ul,{children:[`
`,(0,r.jsxs)(i.li,{children:[`Display: Bricolage Grotesque, semi-condensed (`,(0,r.jsx)(i.code,{children:`font-display`}),`). Titles, totals, weights, prices.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Text: Figtree (`,(0,r.jsx)(i.code,{children:`font-sans`}),`), with tabular figures everywhere amounts line up.`]}),`
`,(0,r.jsx)(i.li,{children:`Both are SIL Open Font License and shipped as files, so the app works offline.`}),`
`]}),`
`,(0,r.jsx)(i.h2,{id:`shape-depth-space`,children:`Shape, depth, space`}),`
`,(0,r.jsxs)(i.ul,{children:[`
`,(0,r.jsxs)(i.li,{children:[`Pills (`,(0,r.jsx)(i.code,{children:`radius-pill`}),`) for anything you tap to act. `,(0,r.jsx)(i.code,{children:`radius-md`}),` for tiles and cards, `,(0,r.jsx)(i.code,{children:`radius-lg`}),` for panels and dialogs, `,(0,r.jsx)(i.code,{children:`radius-xl`}),` for the scale, `,(0,r.jsx)(i.code,{children:`radius-xs`}),` for badges.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Separate with `,(0,r.jsx)(i.code,{children:`line`}),` borders and `,(0,r.jsx)(i.code,{children:`shadow-card`}),`. `,(0,r.jsx)(i.code,{children:`shadow-overlay`}),` is for dialogs only.`]}),`
`,(0,r.jsxs)(i.li,{children:[`4px base. `,(0,r.jsx)(i.code,{children:`space-3`}),` between tiles, `,(0,r.jsx)(i.code,{children:`space-4`}),` inside cards, `,(0,r.jsx)(i.code,{children:`space-6`}),` screen gutters.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Till layout: `,(0,r.jsx)(i.code,{children:`SideNav`}),` on the left, pinned and dynamic tile zones with catalogue in the centre, `,(0,r.jsx)(i.code,{children:`TicketPanel`}),` (`,(0,r.jsx)(i.code,{children:`size-ticket-w`}),`) on the right. Separate pinned from dynamic with a heading each.`]}),`
`]}),`
`,(0,r.jsx)(i.h2,{id:`motion-focus-states`,children:`Motion, focus, states`}),`
`,(0,r.jsxs)(i.ul,{children:[`
`,(0,r.jsx)(i.li,{children:`Press scales to 0.97 in 80ms. Reduced motion removes transitions.`}),`
`,(0,r.jsxs)(i.li,{children:[`Focus ring: 3px solid `,(0,r.jsx)(i.code,{children:`focus`}),`.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Disabled controls use `,(0,r.jsx)(i.code,{children:`surface-sunken`}),` with `,(0,r.jsx)(i.code,{children:`ink-muted`}),`.`]}),`
`,(0,r.jsxs)(i.li,{children:[`Control boundaries use `,(0,r.jsx)(i.code,{children:`line-strong`}),`; `,(0,r.jsx)(i.code,{children:`line`}),` is decorative.`]}),`
`]}),`
`,(0,r.jsx)(i.h2,{id:`iconography`,children:`Iconography`}),`
`,(0,r.jsxs)(i.p,{children:[`Lucide line icons (ISC), 2px stroke, through `,(0,r.jsx)(i.code,{children:`Icon`}),`. Icons sit next to a label everywhere except `,(0,r.jsx)(i.code,{children:`IconButton`}),`. There is no logo yet: set the name in `,(0,r.jsx)(i.code,{children:`display-xl`}),`.`]}),`
`,(0,r.jsx)(i.h2,{id:`using-the-package`,children:`Using the package`}),`
`,(0,r.jsx)(i.pre,{children:(0,r.jsx)(i.code,{className:`language-ts`,children:`import '@kilo/design-system/styles.css'; // tokens, fonts, component styles
import { Button, ProductTile, eur } from '@kilo/design-system';
`})}),`
`,(0,r.jsxs)(i.p,{children:[`Switch light and dark with the theme toolbar above. Apps set `,(0,r.jsx)(i.code,{children:`data-theme="dark"`}),` on a wrapping element. Rules: `,(0,r.jsx)(i.code,{children:`docs/design-system/RULES.md`}),`. Component index: `,(0,r.jsx)(i.code,{children:`docs/design-system/INDEX.md`}),`.`]})]})}function a(e={}){let{wrapper:n}={...t(),...e.components};return n?(0,r.jsx)(n,{...e,children:(0,r.jsx)(i,{...e})}):i(e)}export{a as default};