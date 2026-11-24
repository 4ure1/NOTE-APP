/**
 * Alignement et bordures dans l'aperçu, en classes du thème des notes (jamais de style en ligne) :
 * - texte d'un paragraphe, titre, élément de liste ou case : .ta-left .ta-center .ta-right .ta-justify ;
 * - bloc, tableau, image dans son conteneur : .al-left .al-center .al-right (sans classe : pleine largeur) ;
 * - bordure : .bd, plus une classe par réglage : couleur (.bd-red…, sans classe gris), trait (.bd-dashed
 *   .bd-dotted .bd-double), épaisseur (.bd-thick), coins (.bd-square .bd-pill).
 * Sert à la barre de mise en forme, à la barre des blocs et au clic droit : mêmes règles, mêmes boutons.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface NoteStyle {
  /** Aligne le texte ; la même valeur une seconde fois retire la classe. Renvoie les éléments changés. */
  setTextAlign(els: Element[], value: string): Element[]
  /** Alignement commun à tous les éléments ('' : aucun, ou différents). */
  textAlignOf(els: Element[]): string
  /** Place les blocs dans leur conteneur ; '' ou la même valeur une seconde fois : pleine largeur. */
  setBlockAlign(els: Element[], value: string): Element[]
  blockAlignOf(els: Element[]): string
  /** Réglage de bordure ('none' la retire, 'bd-blue', 'bd-dashed', 'bd-thick', 'bd-pill'…). */
  setBorder(els: Element[], token: string): Element[]
  /** Réglages de bordure de l'élément, une valeur par groupe ; [] sans bordure. */
  borderOf(el: Element | null): string[]
  /** Blocs de texte touchés par une sélection (paragraphes, titres, éléments de liste, cases…). */
  textBlocks(range: Range): Element[]
  /** Rangée de boutons d'alignement ; get donne la valeur courante, set l'applique. */
  alignRow(kind: 'text' | 'block', get: () => string, set: (value: string) => void): HTMLElement
  /** Réglages de bordure (couleur, trait, épaisseur, coins). */
  borderPanel(get: () => string[], set: (token: string) => void): HTMLElement
}

export function createNoteStyle(doc: Document): NoteStyle {
  const HELPER = 'data-injected-preview-helpers'
  const TEXT_ALIGN = ['left', 'center', 'right', 'justify']
  const BLOCK_ALIGN = ['left', 'center', 'right']
  const COLORS: Array<[string, string, string]> = [
    ['bd-gray', 'Gris', '#8b949e'],
    ['bd-red', 'Rouge', '#ef4444'],
    ['bd-orange', 'Orange', '#e0823d'],
    ['bd-yellow', 'Jaune', '#d4b13a'],
    ['bd-green', 'Vert', '#57ab5a'],
    ['bd-teal', 'Turquoise', '#3fb9a8'],
    ['bd-blue', 'Bleu', '#4a8fe7'],
    ['bd-purple', 'Violet', '#a371f7'],
    ['bd-brown', 'Marron', '#a08065']
  ]
  const LINES: Array<[string, string, string]> = [
    ['bd-solid', 'Trait plein', 'border-top:2px solid'],
    ['bd-dashed', 'Tirets', 'border-top:2px dashed'],
    ['bd-dotted', 'Pointillés', 'border-top:2px dotted'],
    ['bd-double', 'Double trait', 'border-top:4px double']
  ]
  const WIDTHS: Array<[string, string, string]> = [
    ['bd-thin', 'Trait fin', 'border-top:1px solid'],
    ['bd-thick', 'Trait épais', 'border-top:4px solid']
  ]
  const SHAPES: Array<[string, string, string]> = [
    ['bd-square', 'Coins droits', 'border:2px solid;border-radius:0'],
    ['bd-round', 'Coins arrondis', 'border:2px solid;border-radius:4px'],
    ['bd-pill', 'Pilule', 'border:2px solid;border-radius:9px']
  ]
  // Valeurs par défaut de chaque groupe : aucune classe écrite dans la note
  const DEFAULTS = ['bd-gray', 'bd-solid', 'bd-thin', 'bd-round']
  const GROUPS = [COLORS, LINES, WIDTHS, SHAPES].map((g) => g.map((x) => x[0]))
  const BLOCKS =
    'p, h1, h2, h3, h4, h5, h6, li, td, th, div, blockquote, summary, figcaption, dt, dd'

  function changeClass(el: Element, remove: string[], add: string): boolean {
    const before = el.getAttribute('class') || ''
    remove.forEach((c) => el.classList.remove(c))
    if (add) el.classList.add(add)
    if (el.getAttribute('class') === '') el.removeAttribute('class')
    return (el.getAttribute('class') || '') !== before
  }

  function alignOf(els: Element[], prefix: string, values: string[]): string {
    if (!els.length) return ''
    const found = values.find((v) => els.every((el) => el.classList.contains(prefix + v)))
    return found || ''
  }

  function setAlign(els: Element[], prefix: string, values: string[], value: string): Element[] {
    if (value && values.indexOf(value) === -1) return []
    const add = value && alignOf(els, prefix, values) !== value ? prefix + value : ''
    const all = values.map((v) => prefix + v)
    return els.filter((el) => changeClass(el, all, add))
  }

  function setBorder(els: Element[], token: string): Element[] {
    if (token === 'none') {
      const all = GROUPS.reduce((a, g) => a.concat(g), ['bd'])
      return els.filter((el) => changeClass(el, all, ''))
    }
    const group = GROUPS.find((g) => g.indexOf(token) !== -1)
    if (!group) return []
    const add = DEFAULTS.indexOf(token) !== -1 ? '' : token
    return els.filter((el) => {
      const started = changeClass(el, [], 'bd')
      return changeClass(el, group, add) || started
    })
  }

  function borderOf(el: Element | null): string[] {
    if (!el || !el.classList.contains('bd')) return []
    return GROUPS.map((g, i) => g.find((c) => el.classList.contains(c)) || DEFAULTS[i])
  }

  function textBlocks(range: Range): Element[] {
    const root = range.commonAncestorContainer
    const texts: Node[] = []
    if (root.nodeType === 3) texts.push(root)
    else {
      const walker = doc.createTreeWalker(root, 4)
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        if ((t.nodeValue || '').trim() && range.intersectsNode(t)) texts.push(t)
      }
    }
    const found: Element[] = []
    texts.forEach((t) => {
      // Fin de sélection posée juste avant un texte (triple-clic) : ce bloc n'est pas sélectionné
      if (t !== root && t === range.endContainer && range.endOffset === 0) return
      const el = t.parentElement
      if (!el || el.closest('pre, svg, [' + HELPER + '], [contenteditable="false"]')) return
      const block = el.closest(BLOCKS)
      if (!block || !doc.body || !doc.body.contains(block)) return
      if (block.matches('.container, .duo, .nodes, .canvas')) return
      if (found.indexOf(block) === -1) found.push(block)
    })
    return found
  }

  // ---------- Boutons ----------
  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-note-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-note-style'
    style.setAttribute(HELPER, 'true')
    style.textContent = [
      '.nf-ns-row{display:flex;flex-wrap:wrap;align-items:center;gap:2px;}',
      '.nf-ns-row button{all:unset;display:grid;place-items:center;width:26px;height:24px;border-radius:5px;',
      'color:#d4d4d8;cursor:pointer;box-sizing:border-box;}',
      '.nf-ns-row button:hover{background:rgba(255,255,255,.1);color:#fff;}',
      '.nf-ns-row button.nf-on{background:rgba(56,189,248,.18);color:#38bdf8;}',
      '.nf-ns-row button i{display:block;width:14px;border-color:currentColor !important;}',
      '.nf-ns-row button i.nf-ns-box{height:12px;box-sizing:border-box;}',
      '.nf-ns-row button b{display:block;width:14px;height:14px;border-radius:4px;}',
      '.nf-ns-panel{display:grid;gap:4px;padding:4px;width:258px;}',
      '.nf-ns-gap{width:1px;height:16px;margin:0 4px;background:rgba(255,255,255,.16);}'
    ].join('')
    doc.head.appendChild(style)
  }

  function row(): HTMLElement {
    ensureStyle()
    const r = doc.createElement('div')
    r.className = 'nf-ns-row'
    return r
  }

  function button(parent: HTMLElement, title: string, html: string, run: () => void): HTMLElement {
    const b = doc.createElement('button')
    b.setAttribute('type', 'button')
    b.title = title
    b.setAttribute('aria-label', title)
    b.innerHTML = html
    b.addEventListener('mousedown', (e) => {
      // La sélection de texte et le menu restent en place
      e.preventDefault()
      e.stopPropagation()
      run()
    })
    parent.appendChild(b)
    return b
  }

  function gap(parent: HTMLElement): void {
    const g = doc.createElement('span')
    g.className = 'nf-ns-gap'
    parent.appendChild(g)
  }

  /** Quatre lignes de texte (x de départ et longueur selon l'alignement), ou un bloc dans son cadre. */
  function icon(kind: 'text' | 'block', value: string): string {
    const open =
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" ' +
      'stroke-width="1.5" stroke-linecap="round" aria-hidden="true">'
    if (kind === 'block') {
      const x = value === 'left' ? 3.5 : value === 'right' ? 6.5 : 5
      return (
        open +
        '<path d="' +
        (value === 'left' ? 'M1 1.5v13' : value === 'right' ? 'M15 1.5v13' : 'M8 1v2.5M8 12.5V15') +
        '"/><rect x="' +
        x +
        '" y="5" width="6" height="6" rx="1.2" fill="currentColor" stroke="none"/></svg>'
      )
    }
    const lengths = value === 'justify' ? [12, 12, 12, 12] : [12, 7, 12, 7]
    const lines = lengths
      .map((len, i) => {
        const x = value === 'right' ? 14 - len : value === 'center' ? 8 - len / 2 : 2
        return 'M' + x + ' ' + (3 + i * 3.4) + 'h' + len
      })
      .join('')
    return open + '<path d="' + lines + '"/></svg>'
  }

  function alignRow(
    kind: 'text' | 'block',
    get: () => string,
    set: (value: string) => void
  ): HTMLElement {
    const r = row()
    const names: Record<string, string> =
      kind === 'text'
        ? {
            left: 'Texte à gauche',
            center: 'Centrer le texte',
            right: 'Texte à droite',
            justify: 'Justifier'
          }
        : {
            left: 'Placer au début',
            center: 'Centrer dans la page',
            right: 'Placer à la fin'
          }
    const buttons = (kind === 'text' ? TEXT_ALIGN : BLOCK_ALIGN).map((v) => {
      const b = button(r, names[v], icon(kind, v), () => {
        set(v)
        refresh()
      })
      return { v, b }
    })
    const refresh = (): void => {
      const current = get()
      buttons.forEach((x) => {
        x.b.classList.toggle('nf-on', x.v === current)
        x.b.setAttribute('aria-pressed', x.v === current ? 'true' : 'false')
      })
    }
    refresh()
    return r
  }

  function borderPanel(get: () => string[], set: (token: string) => void): HTMLElement {
    const panel = doc.createElement('div')
    panel.className = 'nf-ns-panel'
    const buttons: Array<{ token: string; b: HTMLElement }> = []
    const refresh = (): void => {
      const current = get()
      buttons.forEach((x) => {
        const on = current.indexOf(x.token) !== -1
        x.b.classList.toggle('nf-on', on)
        x.b.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
    }
    const add = (parent: HTMLElement, token: string, title: string, html: string): void => {
      const b = button(parent, title, html, () => {
        set(token)
        refresh()
      })
      if (token !== 'none') buttons.push({ token, b })
    }
    const colors = row()
    COLORS.forEach((c) =>
      add(
        colors,
        c[0],
        'Bordure : ' + c[1].toLowerCase(),
        '<b style="background:' + c[2] + '"></b>'
      )
    )
    panel.appendChild(colors)
    const lines = row()
    LINES.forEach((l) => add(lines, l[0], l[1], '<i style="' + l[2] + '"></i>'))
    gap(lines)
    WIDTHS.forEach((w) => add(lines, w[0], w[1], '<i style="' + w[2] + '"></i>'))
    panel.appendChild(lines)
    const shapes = row()
    SHAPES.forEach((s) => add(shapes, s[0], s[1], '<i class="nf-ns-box" style="' + s[2] + '"></i>'))
    gap(shapes)
    add(shapes, 'none', 'Retirer la bordure', '&#10005;')
    panel.appendChild(shapes)
    refresh()
    return panel
  }

  return {
    setTextAlign: (els, value) => setAlign(els, 'ta-', TEXT_ALIGN, value),
    textAlignOf: (els) => alignOf(els, 'ta-', TEXT_ALIGN),
    setBlockAlign: (els, value) => setAlign(els, 'al-', BLOCK_ALIGN, value),
    blockAlignOf: (els) => alignOf(els, 'al-', BLOCK_ALIGN),
    setBorder,
    borderOf,
    textBlocks,
    alignRow,
    borderPanel
  }
}
