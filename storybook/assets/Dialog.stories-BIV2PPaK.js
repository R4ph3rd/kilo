import{s as e}from"./iframe-CetmJtRb.js";import{t}from"./react-D7NsdKVP.js";import{t as n}from"./DataTable-BwOhoPAl.js";import{t as r}from"./ProgressBar-BLxK8p1v.js";import{t as i}from"./Dialog-DIeCknti.js";import{t as a}from"./jsx-runtime-2GNJ6dy-.js";var o=e(t(),1),s=a(),c={title:`Feedback/Dialog`,component:i,tags:[`autodocs`]},l={args:{inline:!0,title:`Vendre un produit en rupture ?`,confirmLabel:`Vendre`,children:`Le stock théorique de Tomates cœur de bœuf est à zéro. La vente sera enregistrée.`}},u={args:{inline:!0,danger:!0,title:`Annuler le ticket ?`,confirmLabel:`Annuler le ticket`,cancelLabel:`Garder`,children:`Les lignes seront marquées annulées.`}},d={args:{inline:!0,info:!0,title:`Pourquoi ce prix ?`,children:`Prix calculé à partir du coût moyen pondéré et du taux de marque cible.`}},f={args:{inline:!0,blocking:!0,title:`Chargement du jeu d’essai`,children:(0,s.jsx)(r,{label:`Produits et lots`,value:45,showValue:!0})}},p=Array.from({length:40},(e,t)=>`Ligne ${t+1} : Riz basmati 0,742 kg`),m={args:{info:!0,title:`Détail de la commande`,children:(0,s.jsx)(`ul`,{children:p.map(e=>(0,s.jsx)(`li`,{children:e},e))})}},h=[{no:`0148`,hour:`10:42`,total:`24,60 €`},{no:`0149`,hour:`10:51`,total:`8,20 €`},{no:`0150`,hour:`11:03`,total:`31,90 €`}],g={args:{title:`Ticket`,info:!0,children:null},render:function(){let[e,t]=(0,o.useState)(null);return(0,s.jsxs)(s.Fragment,{children:[(0,s.jsx)(n,{caption:`Tickets du jour`,columns:[{key:`no`,label:`Ticket`,fit:!0},{key:`hour`,label:`Heure`,fit:!0},{key:`total`,label:`Total`,num:!0}],rows:h,rowLabel:e=>`Ouvrir le ticket ${String(e.no)}`,onRow:(e,n)=>t({no:String(e.no),origin:n})}),e&&(0,s.jsx)(i,{info:!0,title:`Ticket ${e.no}`,origin:e.origin??void 0,onCancel:()=>t(null),children:`Détail du ticket.`})]})}},_={args:{inline:!0,size:`lg`,info:!0,title:`Détail de la livraison`,children:(0,s.jsx)(n,{caption:`Lignes reçues`,columns:[{key:`no`,label:`Ticket`},{key:`hour`,label:`Heure`},{key:`total`,label:`Total`,num:!0}],rows:h})}};l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    inline: true,
    title: 'Vendre un produit en rupture ?',
    confirmLabel: 'Vendre',
    children: 'Le stock théorique de Tomates cœur de bœuf est à zéro. La vente sera enregistrée.'
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    inline: true,
    danger: true,
    title: 'Annuler le ticket ?',
    confirmLabel: 'Annuler le ticket',
    cancelLabel: 'Garder',
    children: 'Les lignes seront marquées annulées.'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    inline: true,
    info: true,
    title: 'Pourquoi ce prix ?',
    children: 'Prix calculé à partir du coût moyen pondéré et du taux de marque cible.'
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    inline: true,
    blocking: true,
    title: 'Chargement du jeu d’essai',
    children: <ProgressBar label="Produits et lots" value={45} showValue />
  }
}`,...f.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    info: true,
    title: 'Détail de la commande',
    children: <ul>
        {LONG.map(l => <li key={l}>{l}</li>)}
      </ul>
  }
}`,...m.parameters?.docs?.source},description:{story:`Open the story: the page behind does not scroll, the body scrolls, Escape, scrim click and the cross close.`,...m.parameters?.docs?.description}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    title: 'Ticket',
    info: true,
    children: null
  },
  render: function Render() {
    const [open, setOpen] = useState<{
      no: string;
      origin: HTMLElement | null;
    } | null>(null);
    return <>
        <DataTable caption="Tickets du jour" columns={[{
        key: 'no',
        label: 'Ticket',
        fit: true
      }, {
        key: 'hour',
        label: 'Heure',
        fit: true
      }, {
        key: 'total',
        label: 'Total',
        num: true
      }]} rows={TICKETS} rowLabel={r => \`Ouvrir le ticket \${String(r.no)}\`}
      // The row element is the origin of the animation.
      onRow={(r, row) => setOpen({
        no: String(r.no),
        origin: row
      })} />
        {open && <Dialog info title={\`Ticket \${open.no}\`} origin={open.origin ?? undefined} onCancel={() => setOpen(null)}>
            Détail du ticket.
          </Dialog>}
      </>;
  }
}`,...g.parameters?.docs?.source},description:{story:`Click a row: the dialog grows out of it and shrinks back to it on close (Fermer, Escape, scrim).`,...g.parameters?.docs?.description}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    inline: true,
    size: 'lg',
    info: true,
    title: 'Détail de la livraison',
    children: <DataTable caption="Lignes reçues" columns={[{
      key: 'no',
      label: 'Ticket'
    }, {
      key: 'hour',
      label: 'Heure'
    }, {
      key: 'total',
      label: 'Total',
      num: true
    }]} rows={TICKETS} />
  }
}`,..._.parameters?.docs?.source},description:{story:'`size="lg"`: a wide detail window that hosts a compact table without a sideways scroll.',..._.parameters?.docs?.description}}};var v=[`Inline`,`Danger`,`Info`,`Blocking`,`LongContentScrolls`,`GrowsFromTableRow`,`LargeWithCompactTable`];export{f as Blocking,u as Danger,g as GrowsFromTableRow,d as Info,l as Inline,_ as LargeWithCompactTable,m as LongContentScrolls,v as __namedExportsOrder,c as default};