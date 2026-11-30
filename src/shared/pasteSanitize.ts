/**
 * Collage de HTML riche dans l'aperçu (page web, Word, autre note) : on garde la structure utile, on
 * retire la mise en forme d'origine.
 *
 * - Gardés : paragraphes, titres, listes, tableaux, citations, code, gras / italique / souligné, liens,
 *   images, retours à la ligne ; et les classes du thème des notes (copier-coller d'une note à l'autre
 *   garde .step, .note, les couleurs .o / .g…, les cartes .node, les fonds bg-*…).
 * - Retirés : styles, polices, <span>/<font> sans classe du thème, <div> anonymes (devenus des
 *   paragraphes s'ils ne contiennent que du texte), scripts, styles, iframes, commentaires, attributs
 *   d'événement.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */
export function sanitizePastedHtml(doc: Document, html: string): DocumentFragment {
  const KEEP = [
    'P',
    'BR',
    'B',
    'STRONG',
    'I',
    'EM',
    'U',
    'S',
    'A',
    'CODE',
    'PRE',
    'UL',
    'OL',
    'LI',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'BLOCKQUOTE',
    'TABLE',
    'THEAD',
    'TBODY',
    'TFOOT',
    'TR',
    'TH',
    'TD',
    'HR',
    'IMG',
    'SUB',
    'SUP',
    'MARK',
    'KBD',
    'DETAILS',
    'SUMMARY',
    'FIGURE',
    'FIGCAPTION',
    'DIV',
    'SPAN'
  ]
  const DROP = [
    'SCRIPT',
    'STYLE',
    'META',
    'LINK',
    'TITLE',
    'IFRAME',
    'OBJECT',
    'EMBED',
    'NOSCRIPT',
    'TEMPLATE'
  ]
  // Classes du thème des notes (theme.css) : gardées
  // Mise en forme (barre de mise en forme, alignement, bordures) : reconnue par son préfixe
  const STYLE_CLASS =
    /^(hl-(yellow|green|blue|pink|orange)|ff-(serif|sans|mono)|fs-(small|large|xlarge|[0-9]{1,2})|ta-(left|center|right|justify)|al-(left|center|right)|bd|bd-(red|orange|yellow|green|teal|blue|purple|brown|dashed|dotted|double|thick|square|pill)|language-[a-z0-9+#-]{1,20}|shape|uml-sec|sh-[a-z]{2,10}|shm-(hollow|dashed|w[135]))$/
  const THEME_CLASSES = [
    'base',
    'b',
    't',
    'y',
    'o',
    'l',
    'g',
    'p',
    'a',
    'r',
    'k',
    'f',
    's',
    'n',
    'c',
    'step',
    'purple',
    'orange',
    'green',
    'red',
    'yellow',
    'teal',
    'blue',
    'brown',
    'gray',
    'label',
    'note',
    'result',
    'warn',
    'bad',
    'value',
    'duo',
    'quiz-item',
    'q-title',
    'tag',
    'figure',
    'nf-chart',
    'caption',
    'lang',
    'java',
    'py',
    'keyword',
    'divider',
    'rule',
    'chapter-break',
    'ls-disc',
    'ls-circle',
    'ls-square',
    'ls-none',
    'ls-decimal',
    'ls-lower-alpha',
    'ls-upper-alpha',
    'ls-lower-roman',
    'ls-upper-roman',
    'mk-red',
    'mk-orange',
    'mk-yellow',
    'mk-green',
    'mk-purple',
    'mk-teal',
    'mk-blue',
    'mk-brown',
    'mk-gray',
    'node',
    'node-title',
    'nodes',
    'icon',
    'container',
    'canvas',
    'bg-red',
    'bg-orange',
    'bg-yellow',
    'bg-green',
    'bg-purple',
    'bg-teal',
    'bg-blue',
    'bg-brown',
    'bg-gray'
  ]
  const ATTRS: Record<string, string[]> = {
    A: ['href', 'title'],
    IMG: ['src', 'alt', 'width', 'height'],
    TD: ['colspan', 'rowspan'],
    TH: ['colspan', 'rowspan'],
    OL: ['start'],
    DETAILS: ['open']
  }
  const INLINE = [
    'B',
    'STRONG',
    'I',
    'EM',
    'U',
    'S',
    'A',
    'CODE',
    'SUB',
    'SUP',
    'MARK',
    'KBD',
    'SPAN',
    'BR',
    'IMG',
    'MJX-CONTAINER'
  ]

  const template = doc.createElement('template')
  template.innerHTML = html
  const root = template.content

  function themeClasses(el: Element): string {
    const kept: string[] = []
    const list = (el.getAttribute('class') || '').split(' ')
    for (const c of list)
      if (c && (THEME_CLASSES.indexOf(c) !== -1 || STYLE_CLASS.test(c)) && kept.indexOf(c) === -1)
        kept.push(c)
    return kept.join(' ')
  }

  function unwrap(el: Element): void {
    const parent = el.parentNode
    if (!parent) return
    while (el.firstChild) parent.insertBefore(el.firstChild, el)
    parent.removeChild(el)
  }

  function onlyInline(el: Element): boolean {
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && INLINE.indexOf(c.nodeName.toUpperCase()) === -1) return false
    }
    return true
  }

  /** Icône de la barre d'insertion (svg.ico) : gardée, avec des formes simples seulement. */
  function isIcon(el: Element): boolean {
    return (' ' + (el.getAttribute('class') || '') + ' ').indexOf(' ico ') !== -1
  }

  function cleanIcon(svg: Element): void {
    const SHAPES = ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']
    const GEOMETRY = /^(d|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|points)$/
    const ICON_CLASS = /^(ico|ico-l|ico-xl|al-(left|center|right)|[rogytbp])$/
    const classes = (svg.getAttribute('class') || '').split(' ').filter((c) => ICON_CLASS.test(c))
    Array.prototype.slice.call(svg.attributes).forEach((a: Attr) => {
      if (['viewBox', 'role', 'aria-label'].indexOf(a.name) === -1) svg.removeAttribute(a.name)
    })
    svg.setAttribute('class', classes.join(' '))
    Array.prototype.slice.call(svg.childNodes).forEach((n: Node) => {
      const shape = n as Element
      if (n.nodeType !== 1 || SHAPES.indexOf(n.nodeName.toLowerCase()) === -1) {
        svg.removeChild(n)
        return
      }
      while (shape.firstChild) shape.removeChild(shape.firstChild)
      Array.prototype.slice.call(shape.attributes).forEach((a: Attr) => {
        // Nombres et lettres de tracé seulement : ni url(), ni script
        if (!GEOMETRY.test(a.name) || !/^[-0-9a-zA-Z.,\s]*$/.test(a.value)) {
          shape.removeAttribute(a.name)
        }
      })
    })
  }

  /** Dessin d'un canvas (flèches, traits, contour d'une forme) : tracés et textes seulement. */
  const DRAWING = /^(canvas-links|canvas-ink|shape-bg)$/
  function isDrawing(el: Element): boolean {
    return (el.getAttribute('class') || '').split(' ').some((c) => DRAWING.test(c))
  }

  function cleanDrawing(svg: Element): void {
    const CLASSES =
      /^(canvas-links|canvas-ink|shape-bg|link|link-(line|head|text|from|mid|to)|lk-[a-z]{4,8}|ink|iw[26]|ihl|red|orange|yellow|green|purple|teal|blue|brown)$/
    const ATTRS_OK: Record<string, RegExp> = {
      d: /^[-0-9a-zA-Z.,\s]*$/,
      viewBox: /^[-0-9.\s]*$/,
      preserveAspectRatio: /^none$/,
      x: /^-?[0-9.]+$/,
      y: /^-?[0-9.]+$/,
      'text-anchor': /^(start|middle|end)$/,
      'data-from': /^[\w-]{1,12}:[a-z]+(@[0-9.]+)?$/,
      'data-to': /^[\w-]{1,12}:[a-z]+(@[0-9.]+)?$/
    }
    const tidy = (el: Element): void => {
      const classes = (el.getAttribute('class') || '').split(' ').filter((c) => CLASSES.test(c))
      Array.prototype.slice.call(el.attributes).forEach((a: Attr) => {
        const known = Object.prototype.hasOwnProperty.call(ATTRS_OK, a.name)
        const rule = known ? ATTRS_OK[a.name] : null
        if (!rule || !rule.test(a.value)) el.removeAttribute(a.name)
      })
      if (classes.length) el.setAttribute('class', classes.join(' '))
      Array.prototype.slice.call(el.childNodes).forEach((n: Node) => {
        const tag = n.nodeName.toLowerCase()
        if (n.nodeType === 3) {
          // Du texte seulement dans <text> ; ailleurs, les blancs
          if (el.nodeName.toLowerCase() !== 'text' && (n.nodeValue || '').trim()) el.removeChild(n)
        } else if (n.nodeType !== 1 || ['g', 'path', 'text'].indexOf(tag) === -1) el.removeChild(n)
        else tidy(n as Element)
      })
    }
    tidy(svg)
  }

  /** Place et taille d'un canvas ou d'une de ses cartes : des pixels seulement. */
  function placeStyle(el: Element): string {
    const has = (e: Element | null, c: string): boolean =>
      !!e && (' ' + (e.getAttribute('class') || '') + ' ').indexOf(' ' + c + ' ') !== -1
    const props = has(el, 'canvas')
      ? ['width', 'height']
      : has(el, 'node') && has(el.parentElement, 'canvas')
        ? ['left', 'top', 'width', 'min-height']
        : []
    const style = el.getAttribute('style') || ''
    return props
      .map((p) => {
        const m = new RegExp('(?:^|[;\\s])' + p + '\\s*:\\s*(-?[0-9.]+px)').exec(style)
        return m ? p + ': ' + m[1] + ';' : ''
      })
      .filter((v) => v)
      .join(' ')
  }

  function clean(node: Node): void {
    // Enfants d'abord (la liste change pendant le parcours)
    const children = Array.prototype.slice.call(node.childNodes) as Node[]
    children.forEach((child) => {
      if (child.nodeType === 8) {
        child.parentNode!.removeChild(child)
        return
      }
      if (child.nodeType !== 1) return
      const el = child as Element
      const tag = el.nodeName.toUpperCase()
      if (tag === 'SVG' && isIcon(el)) {
        cleanIcon(el)
        return
      }
      if (tag === 'SVG' && isDrawing(el)) {
        cleanDrawing(el)
        return
      }
      if (tag === 'MJX-CONTAINER' && el.getAttribute('data-nf-tex')) {
        const tex = (el.getAttribute('data-nf-tex') || '').trim()
        const isDisp = tex.indexOf('$$') === 0 || el.getAttribute('display') === 'true'
        while (el.firstChild) el.removeChild(el.firstChild)
        Array.prototype.slice.call(el.attributes).forEach((attr: Attr) => {
          el.removeAttribute(attr.name)
        })
        el.setAttribute('contenteditable', 'false')
        el.setAttribute('jax', 'SVG')
        if (isDisp) el.setAttribute('display', 'true')
        el.setAttribute('data-nf-tex', tex)
        el.textContent = tex
        return
      }
      if (DROP.indexOf(tag) !== -1) {
        el.remove()
        return
      }
      clean(el)
      if (KEEP.indexOf(tag) === -1) {
        unwrap(el)
        return
      }
      const classes = themeClasses(el)
      const place = placeStyle(el)
      const id = place ? el.getAttribute('data-node') || '' : ''
      // Attributs : seulement ceux qui ont un sens dans une note
      const allowed = ATTRS[tag] || []
      Array.prototype.slice.call(el.attributes).forEach((attr: Attr) => {
        if (allowed.indexOf(attr.name) === -1) el.removeAttribute(attr.name)
      })
      if (classes) el.setAttribute('class', classes)
      if (place) el.setAttribute('style', place)
      if (/^[\w-]{1,12}$/.test(id)) el.setAttribute('data-node', id)
      if (tag === 'A') {
        const href = (el.getAttribute('href') || '').trim().toLowerCase()
        if (href.indexOf('javascript:') === 0 || href.indexOf('data:') === 0)
          el.removeAttribute('href')
      }
      if (tag === 'SPAN' && !classes) {
        unwrap(el)
      } else if (tag === 'DIV' && !classes) {
        // <div> anonyme : un paragraphe s'il ne contient que du texte, sinon son contenu seul
        if (onlyInline(el) && (el.textContent || '').trim()) {
          const p = el.ownerDocument.createElement('p')
          while (el.firstChild) p.appendChild(el.firstChild)
          el.replaceWith(p)
        } else {
          unwrap(el)
        }
      }
    })
  }
  clean(root)

  // Texte nu au premier niveau à côté de blocs : regroupé en paragraphes
  const hasBlock = Array.prototype.some.call(
    root.childNodes,
    (n: Node) => n.nodeType === 1 && INLINE.indexOf(n.nodeName.toUpperCase()) === -1
  )
  if (hasBlock) {
    let run: Element | null = null
    const children = Array.prototype.slice.call(root.childNodes) as Node[]
    children.forEach((n) => {
      const inline =
        n.nodeType === 3 || (n.nodeType === 1 && INLINE.indexOf(n.nodeName.toUpperCase()) !== -1)
      if (!inline) {
        run = null
        return
      }
      if (n.nodeType === 3 && !(n.textContent || '').trim() && !run) {
        root.removeChild(n)
        return
      }
      if (!run) {
        run = doc.createElement('p')
        root.insertBefore(run, n)
      }
      run.appendChild(n)
    })
  }
  return root
}
