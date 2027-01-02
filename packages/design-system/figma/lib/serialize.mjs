// DOM walker. `serialize` is injected into the browser with toString(), so it must stay
// self-contained (no imports, no outer references). Tests pass their own `env`.

export function serialize(root, env) {
  const getStyle =
    (env && env.getStyle) ||
    ((el, pseudo) => root.ownerDocument.defaultView.getComputedStyle(el, pseudo));
  const getRect = (env && env.getRect) || ((el) => el.getBoundingClientRect());
  const getTextRect =
    (env && env.getTextRect) ||
    ((nodes) => {
      const range = root.ownerDocument.createRange();
      range.setStartBefore(nodes[0]);
      range.setEndAfter(nodes[nodes.length - 1]);
      const boxes = Array.from(range.getClientRects()).filter((r) => r.width > 0);
      const r = range.getBoundingClientRect();
      const lines = new Set(boxes.map((b) => Math.round(b.top / 4))).size;
      return { x: r.x, y: r.y, width: r.width, height: r.height, lines: lines || 1 };
    });

  const KEYS = [
    'display',
    'position',
    'flexDirection',
    'flexWrap',
    'flexGrow',
    'justifyContent',
    'alignItems',
    'rowGap',
    'columnGap',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'backgroundColor',
    'backgroundImage',
    'color',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'borderTopStyle',
    'borderRightStyle',
    'borderBottomStyle',
    'borderLeftStyle',
    'borderTopLeftRadius',
    'borderTopRightRadius',
    'borderBottomRightRadius',
    'borderBottomLeftRadius',
    'boxShadow',
    'opacity',
    'overflow',
    'outlineStyle',
    'outlineWidth',
    'outlineColor',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'textTransform',
    'textDecorationLine',
    'whiteSpace',
  ];
  const pick = (cs) => {
    const out = {};
    for (const k of KEYS) out[k] = cs[k] === undefined ? '' : String(cs[k]);
    return out;
  };
  // Chromium computes a 1.5 px border as 1 px. The declared width is read back from the style rules,
  // which keep it: `border: 1.5px solid var(--line)` has no longhand, so the rule text is read.
  const fractional = [];
  const collect = (rules) => {
    for (const rule of Array.from(rules || [])) {
      if (rule.styleSheet) {
        collect(rule.styleSheet.cssRules);
        continue;
      }
      if (rule.media) {
        const view = root.ownerDocument.defaultView;
        if (!view.matchMedia || view.matchMedia(rule.media.mediaText).matches)
          collect(rule.cssRules);
        continue;
      }
      if (rule.cssRules && !rule.selectorText) collect(rule.cssRules);
      if (!rule.selectorText) continue;
      const re =
        /(?:^|[;{\s])border(?:-(top|right|bottom|left))?(?:-width)?\s*:[^;}]*?(?<![\d.])(\d+\.\d+)px/g;
      for (const m of rule.style.cssText.matchAll(re))
        fractional.push({ selector: rule.selectorText, side: m[1] || '', width: +m[2] });
    }
  };
  for (const sheet of Array.from((root.ownerDocument && root.ownerDocument.styleSheets) || []))
    collect(sheet.cssRules);
  const declareBorders = (el, style) => {
    for (const rule of fractional) {
      if (!el.matches(rule.selector)) continue;
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (rule.side && rule.side !== side.toLowerCase()) continue;
        // Only when the rule is the one in force: the computed width is its rounded-down value.
        if (parseFloat(style[`border${side}Width`]) === Math.max(1, Math.floor(rule.width)))
          style[`declared${side}Width`] = `${rule.width}px`;
      }
    }
    return style;
  };
  // Figma takes the declared width into its layout: the browser is made to leave the same room, by
  // padding what it cut off, while it is measured. The reported padding stays the declared one.
  const widened = new Map();
  const widen = () => {
    if (!fractional.length || !root.querySelectorAll) return;
    const found = [];
    for (const el of Array.from(root.querySelectorAll('*'))) {
      if (!el.style || !el.matches) continue;
      const cs = getStyle(el);
      const style = declareBorders(el, pick(cs));
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        const declared = parseFloat(style[`declared${side}Width`]);
        const extra = declared - parseFloat(style[`border${side}Width`]);
        if (extra > 0) found.push({ el, side, padding: style[`padding${side}`], extra });
      }
    }
    for (const f of found) {
      const own = widened.get(f.el) || { before: f.el.getAttribute('style'), padding: {} };
      own.padding[`padding${f.side}`] = f.padding;
      widened.set(f.el, own);
      f.el.style[`padding${f.side}`] = `${(parseFloat(f.padding) || 0) + f.extra}px`;
    }
  };
  const restore = () => {
    for (const [el, { before }] of widened) {
      if (before === null) el.removeAttribute('style');
      else el.setAttribute('style', before);
    }
  };
  const measured = (el, style) => {
    const own = widened.get(el);
    if (!own) return style;
    Object.assign(style, own.padding);
    for (const side of ['Top', 'Right', 'Bottom', 'Left'])
      if (style[`declared${side}Width`])
        style[`border${side}Width`] = style[`declared${side}Width`];
    return style;
  };

  const box = (r) => ({ x: r.x, y: r.y, w: r.width, h: r.height });
  const invisible = (cs) =>
    cs.display === 'none' || cs.visibility === 'hidden' || (cs.opacity !== '' && +cs.opacity === 0);

  const screen = env && env.screen;
  const klClasses = (el) =>
    (el.getAttribute('class') || '').split(/\s+/).filter((c) => c.indexOf('kl-') === 0);
  // Identification of the design-system component that rendered an element, read by the matcher.
  const identify = (node, el) => {
    const cls = klClasses(el);
    if (cls.length) node.cls = cls;
    const kl = el.getAttribute('data-kl');
    if (kl) node.kl = kl;
    if (el.getAttribute('disabled') !== null) node.disabled = true;
    return node;
  };
  // Screen layers get names a designer can read: never a bare `div`.
  const SEMANTIC = {
    header: 'En-tête',
    footer: 'Pied de page',
    nav: 'Navigation',
    main: 'Contenu',
    aside: 'Colonne latérale',
    section: 'Section',
    article: 'Carte',
    form: 'Formulaire',
    fieldset: 'Groupe de champs',
    legend: 'Légende',
    ul: 'Liste',
    ol: 'Liste',
    li: 'Élément',
    dl: 'Liste de valeurs',
    dt: 'Libellé',
    dd: 'Valeur',
    table: 'Tableau',
    thead: 'En-tête du tableau',
    tbody: 'Lignes',
    tr: 'Ligne',
    th: 'Colonne',
    td: 'Cellule',
    button: 'Bouton',
    a: 'Lien',
    label: 'Libellé',
    input: 'Champ',
    textarea: 'Champ',
    select: 'Liste déroulante',
    p: 'Paragraphe',
    h1: 'Titre',
    h2: 'Titre',
    h3: 'Titre',
    h4: 'Titre',
    h5: 'Titre',
    h6: 'Titre',
    span: 'Texte',
    body: 'Page',
  };
  const semanticName = (el, tag) => {
    const cls = klClasses(el)[0];
    const base = cls
      ? cls.slice(3).replace(/__/g, ' / ').replace(/--/g, ' ')
      : SEMANTIC[tag] || 'Groupe';
    const label = el.getAttribute('aria-label') || '';
    const own = /^(button|a|h[1-6])$/.test(tag) ? (el.textContent || '').trim() : '';
    const detail = (label || own).replace(/\s+/g, ' ').slice(0, 40);
    return detail ? `${base} « ${detail} »` : base;
  };

  const nameOf = (el) => {
    const cls = (el.getAttribute('class') || '').split(/\s+/).find((c) => c.indexOf('kl-') === 0);
    return cls || el.tagName.toLowerCase();
  };

  function svgMarkup(el) {
    const clone = el.cloneNode(true);
    const from = [el].concat(Array.from(el.querySelectorAll('*')));
    const to = [clone].concat(Array.from(clone.querySelectorAll('*')));
    for (let i = 0; i < from.length; i++) {
      const cs = getStyle(from[i]);
      const set = (attr, value) => value && to[i].setAttribute(attr, value);
      if (i > 0 && (cs.display === 'none' || cs.visibility === 'hidden')) {
        to[i].setAttribute('display', 'none');
      }
      set('fill', cs.fill);
      set('stroke', cs.stroke);
      if (cs.stroke && cs.stroke !== 'none') set('stroke-width', cs.strokeWidth);
      to[i].removeAttribute('class');
      to[i].removeAttribute('style');
    }
    const r = getRect(el);
    clone.setAttribute('width', String(Math.round(r.width * 100) / 100));
    clone.setAttribute('height', String(Math.round(r.height * 100) / 100));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return clone.outerHTML
      .replace(/ (aria-[a-z]+|focusable|role|data-[a-z-]+)="[^"]*"/g, '')
      .replace(/<title>[^<]*<\/title>/g, '');
  }

  function pseudo(el, which, rect) {
    const cs = getStyle(el, which);
    if (!cs || !cs.content || cs.content === 'none' || cs.content === 'normal') return null;
    if (invisible(cs) || (cs.position !== 'absolute' && cs.position !== 'fixed')) return null;
    const w = parseFloat(cs.width);
    const h = parseFloat(cs.height);
    if (!(w > 0 && h > 0)) return null;
    const left = parseFloat(cs.left);
    const top = parseFloat(cs.top);
    const style = pick(cs);
    const painted =
      !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor) ||
      (style.boxShadow && style.boxShadow !== 'none') ||
      parseFloat(style.borderTopWidth) > 0;
    if (!painted) return null;
    return {
      type: 'box',
      name: which,
      rect: { x: rect.x + (left || 0), y: rect.y + (top || 0), w, h },
      style: { ...style, position: 'absolute' },
      children: [],
    };
  }

  // A text layer is as tall as its line boxes, not as the glyphs a DOM range measures.
  function textNode(cs, text, rect) {
    const r = box(rect);
    const lines = rect.lines || 1;
    const lineHeight = parseFloat(cs.lineHeight);
    if (lineHeight > 0) {
      r.y += (r.h - lineHeight * lines) / 2;
      r.h = lineHeight * lines;
    }
    return { type: 'text', text, rect: r, lines, style: pick(cs) };
  }

  function walk(el) {
    const cs = getStyle(el);
    if (invisible(cs)) return null;
    const tag = el.tagName.toLowerCase();
    const r = getRect(el);
    // Visually hidden helpers (screen reader only text).
    if (r.width <= 1 && r.height <= 1 && cs.overflow === 'hidden') return null;
    if (tag === 'svg') {
      if (r.width <= 0 || r.height <= 0) return null;
      const svg = { type: 'svg', name: 'icon', rect: box(r), svg: svgMarkup(el), style: pick(cs) };
      return identify(svg, el);
    }
    if (tag === 'img' || tag === 'video' || tag === 'canvas') {
      const image = {
        type: 'image',
        name: el.getAttribute('alt') || tag,
        rect: box(r),
        style: pick(cs),
      };
      return identify(image, el);
    }
    const style = measured(el, declareBorders(el, pick(cs)));
    const node = { type: 'box', name: nameOf(el), rect: box(r), style, children: [] };
    identify(node, el);
    if (screen) node.sem = semanticName(el, tag);
    const before = pseudo(el, '::before', node.rect);
    if (before) node.children.push(before);

    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      const type = (el.getAttribute('type') || '').toLowerCase();
      let text = '';
      if (tag === 'select') {
        text = el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].textContent : '';
      } else if (type !== 'checkbox' && type !== 'radio' && type !== 'file') {
        text = el.value || el.getAttribute('placeholder') || '';
      }
      if (text) {
        const pl = parseFloat(cs.paddingLeft) || 0;
        const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.25;
        const height = tag === 'textarea' ? Math.max(lh, 0) : lh;
        const top =
          tag === 'textarea'
            ? r.y + (parseFloat(cs.paddingTop) || 0)
            : r.y + (r.height - height) / 2;
        const t = textNode(cs, text, {
          x: r.x + pl,
          y: top,
          width: Math.max(1, r.width - pl - (parseFloat(cs.paddingRight) || 0)),
          height,
        });
        if (!el.value && tag !== 'select') {
          t.style.color = String(getStyle(el, '::placeholder').color || t.style.color);
        }
        // As wide as the control, not as the glyphs.
        t.fx = 1;
        node.children.push(t);
      }
    } else {
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const text = run.map((n) => n.textContent).join('');
        const clean = /pre/.test(cs.whiteSpace || '')
          ? text
          : text.replace(/[ \t\n]+/g, ' ').trim();
        if (clean) {
          const tr = getTextRect(run);
          if (tr.width > 0 && tr.height > 0) node.children.push(textNode(cs, clean, tr));
        }
        run = [];
      };
      for (const child of el.childNodes) {
        if (child.nodeType === 3) {
          run.push(child);
          continue;
        }
        if (child.nodeType !== 1) continue;
        flush();
        const c = walk(child);
        if (c) node.children.push(...(c.type === 'contents' ? c.children : [c]));
      }
      flush();
    }
    const after = pseudo(el, '::after', node.rect);
    if (after) node.children.push(after);
    if (cs.display === 'contents') return { type: 'contents', children: node.children };
    return node;
  }

  widen();
  try {
    return tree();
  } finally {
    restore();
  }

  function tree() {
    if (screen) {
      // A whole screen: the frame is the viewport (or the full page), painted like the document.
      const painted = (style) => !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor);
      const body = walk(root);
      const html = root.ownerDocument.documentElement;
      const own = pick(getStyle(root));
      const style = painted(own) ? own : pick(getStyle(html));
      const inside = (c) =>
        c.rect.x < screen.w &&
        c.rect.y < screen.h &&
        c.rect.x + c.rect.w > 0 &&
        c.rect.y + c.rect.h > 0;
      const prune = (node) => {
        if (!node.children) return node;
        node.children = node.children.filter(inside);
        node.children.forEach(prune);
        return node;
      };
      const children = body ? (painted(own) ? body.children : [body]) : [];
      return prune({
        type: 'box',
        name: 'screen',
        rect: { x: 0, y: 0, w: screen.w, h: screen.h },
        style: { backgroundColor: style.backgroundColor },
        children,
      });
    }

    // The preview decorator (`<div data-theme style="background: var(--bg)">`) is a host, not a part
    // of the component: what it holds is walked, its own box and fill are not.
    const host = root.querySelector(':scope > [data-theme]') || root;
    const tree = walk(host);
    if (!tree) return null;
    // The story root is only a host: its box becomes the bounds of what is visible inside it.
    let x1 = Infinity;
    let y1 = Infinity;
    let x2 = -Infinity;
    let y2 = -Infinity;
    for (const c of tree.children) {
      x1 = Math.min(x1, c.rect.x);
      y1 = Math.min(y1, c.rect.y);
      x2 = Math.max(x2, c.rect.x + c.rect.w);
      y2 = Math.max(y2, c.rect.y + c.rect.h);
    }
    if (x2 === -Infinity) return null;
    return {
      type: 'box',
      name: 'story',
      rect: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 },
      style: {},
      children: tree.children,
    };
  }
}
