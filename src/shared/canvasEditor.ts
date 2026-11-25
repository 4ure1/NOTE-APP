/**
 * Édition des canvas dans l'aperçu : cartes placées librement (.canvas > .node) reliées par des flèches
 * souples (<svg class="canvas-links"> > <g class="link" data-from="1:right" data-to="2:left">).
 *
 * Au survol d'une carte : un point au milieu de chaque bord (tirer pour relier à une autre carte, la
 * flèche suit la souris), une barre (déplacer, couleur, nouvelle carte, supprimer) et une poignée de
 * largeur. Clic sur une flèche : sélection, Suppr l'efface.
 *
 * Tout ce qui est enregistré est du HTML/SVG statique (positions en style, tracés en d), lisible hors de
 * l'application et à l'export. L'interface ajoutée est marquée data-injected-preview-helpers
 * (retirée par cleanPreviewDocument). La note n'est modifiée qu'après un geste réel (onChange).
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString(), avec celle de createCanvasGeometry.
 */
import type { CanvasBox, CanvasGeometry, CanvasPoint, CanvasSide } from './canvasGeometry'

import type { AlignKind, SnapGuide, Snapping } from './snapping'
import type { ShapeKit } from './shapeKit'

export interface CanvasEditorOptions {
  geometry: CanvasGeometry
  onChange: () => void
  /** Appelé juste avant de modifier la note (instantané pour l'annulation). */
  beforeChange?: () => void
  isEnabled: () => boolean
  /** Position et taille d'une carte dans son canvas (offsetLeft… par défaut ; remplaçable en test). */
  measure?: (node: Element) => CanvasBox
  /** Accroche aux voisins et rangement ; absent : déplacement libre, pas de rangement. */
  snapping?: Snapping
  /** Formes (.node.shape) ; absent : traitées comme des cartes. */
  shapes?: ShapeKit
  /** Bouton « Ajouter à Mes formes » ; absent : pas de bouton. */
  onSaveShape?: (shape: Record<string, unknown>) => void
}

export type CanvasArrange = AlignKind | 'same-width' | 'same-height' | 'spread-x' | 'spread-y'

export interface CanvasEditor {
  /** Cartes sélectionnées (Ctrl+clic, clic sur la poignée, cadre tiré dans le vide). */
  select(nodes: Element[]): void
  selected(): Element[]
  /** Nouvelle carte à l'endroit d'un dépôt ; html : icône (carte sans cadre), ou carte toute faite (node : forme). */
  dropNode(
    canvas: Element,
    at: { clientX: number; clientY: number } | null,
    content: { title: string; html: string; node?: boolean }
  ): Element
  /** Canvas où l'on travaille (dernier clic, curseur, sélection), pour y poser une forme. */
  current(): Element | null
  /** Réponse à onSaveShape : le bouton le montre un instant. */
  shapeSaved(done: boolean): void
  /** Curseur dans une forme qui vient d'être posée avec son canvas. */
  enter(canvas: Element): void
  /** Aligne, égalise ou répartit les cartes sélectionnées. */
  arrange(action: CanvasArrange): void
  /** Recalcule les flèches d'un canvas (et retire celles dont une carte a disparu). */
  relayout(canvas: Element): void
  /** Relie deux cartes ; renvoie la flèche (existante si déjà reliées). */
  connect(
    canvas: Element,
    fromNode: Element,
    fromSide: CanvasSide,
    toNode: Element,
    toSide: CanvasSide
  ): Element | null
  removeLink(link: Element): void
  /** Nouvelle carte : à droite de after, ou au point at (coordonnées du canvas), sinon en haut à gauche. */
  addNode(canvas: Element, after: Element | null, at?: CanvasPoint): Element
  removeNode(node: Element): void
  cycleColor(node: Element): void
  /** Couleur choisie dans la palette ('' = gris). */
  setColor(node: Element, color: string): void
}

export function installCanvasEditor(doc: Document, options: CanvasEditorOptions): CanvasEditor {
  const geo = options.geometry
  const SVG_NS = 'http://www.w3.org/2000/svg'
  const COLORS = ['', 'red', 'orange', 'yellow', 'green', 'purple', 'teal', 'blue', 'brown']
  const HELPER = 'data-injected-preview-helpers'
  // Place gardée au-dessus d'une carte dont part (ou où arrive) une flèche par le haut
  const TOP_ROOM = 28
  // Distance d'accroche aux voisins, en pixels d'écran (Alt l'ignore)
  const SNAP = 6
  const snapping = options.snapping
  const shapes = options.shapes
  const view = doc.defaultView
  const before = (): void => {
    if (options.beforeChange) options.beforeChange()
  }

  const measure =
    options.measure ||
    ((el: Element): CanvasBox => {
      const h = el as HTMLElement
      return { x: h.offsetLeft, y: h.offsetTop, w: h.offsetWidth, h: h.offsetHeight }
    })

  // ---------- Écriture lisible dans le code ----------
  function indentOf(el: Node): string {
    const prev = el.previousSibling
    if (!prev || prev.nodeType !== 3) return ''
    const data = prev.textContent || ''
    const nl = data.lastIndexOf('\n')
    if (nl === -1) return ''
    const tail = data.slice(nl + 1)
    return tail.trim() === '' ? tail : ''
  }

  function appendIndented(parent: Element, child: Node): void {
    const pi = indentOf(parent)
    const last = parent.lastChild
    if (last && last.nodeType === 3 && (last.textContent || '').trim() === '') {
      parent.insertBefore(doc.createTextNode('\n' + pi + '  '), last)
      parent.insertBefore(child, last)
    } else {
      parent.appendChild(doc.createTextNode('\n' + pi + '  '))
      parent.appendChild(child)
      parent.appendChild(doc.createTextNode('\n' + pi))
    }
  }

  function insertAfterIndented(ref: Element, child: Node): void {
    const parent = ref.parentNode
    if (!parent) return
    const ws = doc.createTextNode('\n' + indentOf(ref))
    parent.insertBefore(ws, ref.nextSibling)
    parent.insertBefore(child, ws.nextSibling)
  }

  function removeIndented(el: Element): void {
    const prev = el.previousSibling
    if (prev && prev.nodeType === 3 && (prev.textContent || '').trim() === '') prev.remove()
    el.remove()
  }

  // ---------- Modèle ----------
  function nodesOf(canvas: Element): Element[] {
    return Array.from(canvas.children).filter((c) => c.classList.contains('node'))
  }

  function nodeById(canvas: Element, id: string): Element | null {
    return nodesOf(canvas).find((n) => n.getAttribute('data-node') === id) || null
  }

  function idOf(canvas: Element, node: Element): string {
    let id = node.getAttribute('data-node')
    if (id) return id
    let max = 0
    nodesOf(canvas).forEach((n) => {
      const v = parseInt(n.getAttribute('data-node') || '', 10)
      if (!isNaN(v) && v > max) max = v
    })
    id = String(max + 1)
    node.setAttribute('data-node', id)
    return id
  }

  function linksSvg(canvas: Element, create: boolean): Element | null {
    const found = Array.from(canvas.children).find(
      (c) => c.nodeName.toLowerCase() === 'svg' && c.classList.contains('canvas-links')
    )
    if (found || !create) return found || null
    const svg = doc.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('class', 'canvas-links')
    const first = canvas.firstElementChild
    if (first) {
      canvas.insertBefore(svg, first)
      const ws = doc.createTextNode('\n' + indentOf(first))
      canvas.insertBefore(ws, first)
    } else {
      appendIndented(canvas, svg)
    }
    return svg
  }

  function linksOf(canvas: Element): Element[] {
    const svg = linksSvg(canvas, false)
    if (!svg) return []
    return Array.from(svg.children).filter((c) => c.classList.contains('link'))
  }

  function setPath(link: Element, cls: string, d: string): void {
    let path = Array.from(link.children).find((c) => c.classList.contains(cls))
    if (!path) {
      path = doc.createElementNS(SVG_NS, 'path')
      path.setAttribute('class', cls)
      link.appendChild(path)
    }
    if (path.getAttribute('d') !== d) path.setAttribute('d', d)
  }

  /** Limites d'une flèche : le canvas coupe ce qui dépasse en haut, en bas et à gauche. */
  function boundsOf(canvas: Element): { minX: number; minY: number; maxY?: number } {
    const h = canvas.clientHeight || 0
    return h ? { minX: 4, minY: 4, maxY: h - 4 } : { minX: 4, minY: 4 }
  }

  /** Flèche par le haut d'une carte collée au bord : toutes les cartes descendent pour lui faire place. */
  function makeTopRoom(canvas: Element): void {
    let top = TOP_ROOM
    nodesOf(canvas).forEach((n) => {
      if (hasTopLink(canvas, n)) top = Math.min(top, measure(n).y)
    })
    const shift = Math.round(TOP_ROOM - top)
    if (shift <= 0) return
    const boxes = nodesOf(canvas).map((n) => ({ n: n as HTMLElement, y: measure(n).y }))
    boxes.forEach((b) => {
      b.n.style.top = Math.round(b.y + shift) + 'px'
    })
    growCanvas(canvas)
    relayout(canvas)
  }

  function hasTopLink(canvas: Element, node: Element): boolean {
    const id = node.getAttribute('data-node')
    if (!id) return false
    return linksOf(canvas).some((l) =>
      [l.getAttribute('data-from'), l.getAttribute('data-to')].some((v) => {
        const end = geo.parseEnd(v)
        return !!end && end.node === id && end.side === 'top'
      })
    )
  }

  function isShape(node: Element | null): node is HTMLElement {
    return !!node && node.classList.contains('shape')
  }

  /** Point d'accroche d'un bord : sur le contour d'une forme, sinon au milieu du bord de la carte. */
  function anchorOf(node: Element, side: CanvasSide): CanvasPoint {
    const box = measure(node)
    const type = shapes ? shapes.typeOf(node) : ''
    if (!shapes || !type) return geo.anchor(box, side)
    const p = shapes.anchor(type, side)
    return { x: box.x + box.w * p.x, y: box.y + box.h * p.y }
  }

  function drawShapes(canvas: Element): void {
    if (!shapes) return
    nodesOf(canvas).forEach((n) => {
      if (!isShape(n)) return
      const b = measure(n)
      shapes.draw(n, b.w, b.h)
    })
  }

  function layoutLink(canvas: Element, link: Element): boolean {
    const from = geo.parseEnd(link.getAttribute('data-from'))
    const to = geo.parseEnd(link.getAttribute('data-to'))
    const a = from && nodeById(canvas, from.node)
    const b = to && nodeById(canvas, to.node)
    if (!from || !to || !a || !b) return false
    const path = geo.linkPath(
      anchorOf(a, from.side),
      from.side,
      anchorOf(b, to.side),
      to.side,
      boundsOf(canvas)
    )
    setPath(link, 'link-line', path.line)
    setPath(link, 'link-head', path.head)
    return true
  }

  function relayout(canvas: Element): void {
    drawShapes(canvas)
    linksOf(canvas).forEach((link) => {
      if (!layoutLink(canvas, link)) {
        if (link === selectedLink) selectLink(null)
        removeIndented(link)
      }
    })
  }

  function growCanvas(canvas: Element): void {
    let bottom = 0
    nodesOf(canvas).forEach((n) => {
      const b = measure(n)
      bottom = Math.max(bottom, b.y + b.h)
    })
    const c = canvas as HTMLElement
    const needed = Math.ceil(bottom + 28)
    if (needed > (c.clientHeight || 0)) c.style.height = needed + 'px'
  }

  function connect(
    canvas: Element,
    fromNode: Element,
    fromSide: CanvasSide,
    toNode: Element,
    toSide: CanvasSide
  ): Element | null {
    if (fromNode === toNode) return null
    const fromId = idOf(canvas, fromNode)
    const toId = idOf(canvas, toNode)
    const fromValue = geo.formatEnd({ node: fromId, side: fromSide })
    const toValue = geo.formatEnd({ node: toId, side: toSide })
    const existing = linksOf(canvas).find(
      (l) => l.getAttribute('data-from') === fromValue && l.getAttribute('data-to') === toValue
    )
    if (existing) return existing
    const svg = linksSvg(canvas, true)!
    const link = doc.createElementNS(SVG_NS, 'g')
    link.setAttribute('class', 'link')
    link.setAttribute('data-from', fromValue)
    link.setAttribute('data-to', toValue)
    appendIndented(svg, link)
    layoutLink(canvas, link)
    if (fromSide === 'top' || toSide === 'top') makeTopRoom(canvas)
    return link
  }

  function removeLink(link: Element): void {
    if (link === selectedLink) selectLink(null)
    removeIndented(link)
  }

  function colorOf(node: Element): string {
    for (const c of COLORS) if (c && node.classList.contains(c)) return c
    return ''
  }

  function cycleColor(node: Element): void {
    const current = colorOf(node)
    if (current) node.classList.remove(current)
    const next = COLORS[(COLORS.indexOf(current) + 1) % COLORS.length]
    if (next) node.classList.add(next)
  }

  function setColor(node: Element, color: string): void {
    COLORS.forEach((c) => {
      if (c) node.classList.remove(c)
    })
    if (color && COLORS.indexOf(color) !== -1) node.classList.add(color)
  }

  function addNode(canvas: Element, after: Element | null, at?: CanvasPoint): Element {
    const node = doc.createElement('div')
    const base = after ? measure(after) : { x: 24, y: 48, w: 230, h: 0 }
    const color = after
      ? COLORS[(COLORS.indexOf(colorOf(after)) + 1) % COLORS.length] || COLORS[1]
      : COLORS[1]
    node.className = color ? 'node ' + color : 'node'
    const left = after ? base.x + base.w + 60 : at ? Math.max(0, at.x - 115) : base.x
    const top = after ? base.y : at ? Math.max(0, at.y - 20) : base.y
    node.style.left = Math.round(left) + 'px'
    node.style.top = Math.round(top) + 'px'
    node.style.width = Math.round(base.w || 230) + 'px'
    if (after) insertAfterIndented(after, node)
    else appendIndented(canvas, node)
    idOf(canvas, node)
    const title = doc.createElement('div')
    title.className = 'node-title'
    title.textContent = 'Nouvelle carte'
    const p = doc.createElement('p')
    p.appendChild(doc.createElement('br'))
    appendIndented(node, title)
    appendIndented(node, p)
    return node
  }

  /** Première place libre d'un canvas pour une carte de w × h px. */
  function freePlace(canvas: Element, w: number, h: number): CanvasPoint {
    const boxes = nodesOf(canvas).map(measure)
    const width = Math.max(canvas.clientWidth || 700, w + 48)
    const bottom = boxes.reduce((m, b) => Math.max(m, b.y + b.h), 0)
    for (let y = 40; y <= bottom + 24; y += 20) {
      for (let x = 24; x + w <= width - 24; x += 20) {
        const free = boxes.every(
          (b) =>
            x + w + 20 <= b.x || x >= b.x + b.w + 20 || y + h + 20 <= b.y || y >= b.y + b.h + 20
        )
        if (free) return { x, y }
      }
    }
    return { x: 24, y: bottom ? bottom + 24 : 40 }
  }

  /** Copie d'une carte, avec un nouveau numéro. */
  function addCopy(canvas: Element, source: Element, after: Element | null): HTMLElement {
    const node = source.cloneNode(true) as HTMLElement
    node.removeAttribute('data-node')
    if (after) insertAfterIndented(after, node)
    else appendIndented(canvas, node)
    idOf(canvas, node)
    return node
  }

  function dropNode(
    canvas: Element,
    at: { clientX: number; clientY: number } | null,
    content: { title: string; html: string; node?: boolean }
  ): Element {
    before()
    if (content.node) {
      const template = doc.createElement('template')
      template.innerHTML = content.html
      const source = template.content.querySelector('.node')
      if (source) {
        const shape = addCopy(canvas, source, null)
        const b = measure(shape)
        const w = b.w || parseFloat(shape.style.width) || 140
        const h = b.h || parseFloat(shape.style.minHeight) || 70
        const point = at ? local(canvas, at) : null
        const place = point ? { x: point.x - w / 2, y: point.y - h / 2 } : freePlace(canvas, w, h)
        shape.style.left = Math.max(0, Math.round(place.x)) + 'px'
        shape.style.top = Math.max(0, Math.round(place.y)) + 'px'
        growCanvas(canvas)
        relayout(canvas)
        enterNode(shape)
        options.onChange()
        return shape
      }
    }
    const p = at ? local(canvas, at) : freePlace(canvas, 230, 90)
    const node = addNode(canvas, null, p) as HTMLElement
    const title = node.querySelector('.node-title')
    if (title) title.textContent = content.title
    if (content.html) {
      const width = 130
      node.className = 'node icon blue'
      node.style.width = width + 'px'
      node.style.left = Math.max(0, Math.round(p.x - width / 2)) + 'px'
      const holder = node.querySelector('p')
      if (holder && title) {
        holder.innerHTML = content.html
        // L'icône au-dessus de son nom
        node.insertBefore(holder, title)
      }
    }
    growCanvas(canvas)
    showUi(node)
    options.onChange()
    return node
  }

  function copyBeside(canvas: Element, source: Element): Element {
    const b = measure(source)
    const copy = addCopy(canvas, source, source)
    copy.style.left = Math.round(b.x + b.w + 60) + 'px'
    return copy
  }

  const WIDTHS = ['', 'shm-w3', 'shm-w5', 'shm-w1']
  function cycleWidth(node: Element): void {
    const current = WIDTHS.find((c) => c && node.classList.contains(c)) || ''
    if (current) node.classList.remove(current)
    const next = WIDTHS[(WIDTHS.indexOf(current) + 1) % WIDTHS.length]
    if (next) node.classList.add(next)
  }

  /** Forme décrite par ses réglages, pour « Mes formes » (jamais son HTML). */
  function describeShape(node: Element): Record<string, unknown> {
    const b = measure(node)
    const lines = Array.from(node.children)
      .filter((c) => !c.classList.contains('shape-bg'))
      .map((c) => (c.textContent || '').split(String.fromCharCode(8203)).join('').trim())
    const text = lines.join('\n').trim()
    const mods: string[] = []
    node.classList.forEach((c) => {
      if (c.indexOf('shm-') === 0) mods.push(c)
    })
    return {
      type: shapes ? shapes.typeOf(node) : '',
      w: b.w,
      h: b.h,
      color: colorOf(node),
      mods,
      text,
      name: text.split('\n')[0]
    }
  }

  function removeNode(node: Element): void {
    const canvas = node.parentElement
    const id = node.getAttribute('data-node')
    if (canvas && id) {
      linksOf(canvas).forEach((l) => {
        const a = geo.parseEnd(l.getAttribute('data-from'))
        const b = geo.parseEnd(l.getAttribute('data-to'))
        if ((a && a.node === id) || (b && b.node === id)) removeLink(l)
      })
    }
    if (node === hovered) hideUi()
    removeIndented(node)
  }

  // ---------- Sélection de cartes et rangement ----------
  function boxOf(node: Element): CanvasBox {
    const b = measure(node)
    return { x: b.x, y: b.y, w: b.w, h: b.h }
  }

  function setChosen(nodes: Element[]): void {
    chosen = nodes.filter((n) => n.isConnected)
    drawChosen()
  }

  function toggleChosen(node: Element): void {
    const same = chosen.filter((n) => n !== node && n.parentElement === node.parentElement)
    setChosen(chosen.indexOf(node) !== -1 ? same : same.concat([node]))
  }

  function drawChosen(): void {
    if (chosenUi) chosenUi.remove()
    chosenUi = null
    chosen = chosen.filter((n) => n.isConnected)
    if (frame && hovered) {
      frame.classList.toggle('nf-grouped', chosen.length > 1 && chosen.indexOf(hovered) !== -1)
    }
    if (!chosen.length || !chosen[0].parentElement) return
    const canvas = chosen[0].parentElement
    ensureUi(canvas)
    const layer = doc.createElement('div')
    const boxes = chosen.map(boxOf)
    boxes.forEach((b) => {
      const p = doc.createElement('div')
      p.className = 'nf-cv-picked'
      p.style.cssText =
        'left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px'
      layer.appendChild(p)
    })
    chosenUi = layer
    ui!.appendChild(layer)
    if (chosen.length < 2 || !snapping) return
    const bar = doc.createElement('div')
    bar.className = 'nf-cv-actions'
    const svg = (d: string): string =>
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" ' +
      'stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="' +
      d +
      '"/></svg>'
    const ACTIONS: Array<[string, string, string] | null> = [
      ['left', 'Aligner à gauche', 'M2 1.5v13M5 4.5h8M5 11.5h5'],
      ['center', 'Aligner les milieux', 'M8 1.5v13M3.5 4.5h9M5.5 11.5h5'],
      ['right', 'Aligner à droite', 'M14 1.5v13M3 4.5h8M6 11.5h5'],
      null,
      ['top', 'Aligner en haut', 'M1.5 2h13M4.5 5v8M11.5 5v5'],
      ['middle', 'Aligner à mi-hauteur', 'M1.5 8h13M4.5 3.5v9M11.5 5.5v5'],
      ['bottom', 'Aligner en bas', 'M1.5 14h13M4.5 3v8M11.5 6v5'],
      null,
      ['same-width', 'Même largeur', 'M2 5h12M2 11h12M2 3.5v3M14 3.5v3M2 9.5v3M14 9.5v3'],
      ['same-height', 'Même hauteur', 'M5 2v12M11 2v12M3.5 2h3M3.5 14h3M9.5 2h3M9.5 14h3'],
      null,
      ['spread-x', 'Répartir en largeur', 'M1.5 2v12M14.5 2v12M6.5 5.5h3v5h-3z'],
      ['spread-y', 'Répartir en hauteur', 'M2 1.5h12M2 14.5h12M5.5 6.5h5v3h-5z']
    ]
    ACTIONS.forEach((a) => {
      if (!a) {
        bar.appendChild(doc.createElement('i'))
        return
      }
      const b = doc.createElement('button')
      b.setAttribute('type', 'button')
      b.setAttribute('data-arrange', a[0])
      b.title = a[1]
      b.setAttribute('aria-label', a[1])
      if (a[0].indexOf('spread') === 0 && chosen.length < 3) b.className = 'nf-off'
      b.innerHTML = svg(a[2])
      bar.appendChild(b)
    })
    layer.appendChild(bar)
    // Au-dessus des cartes, sinon dessous
    const x = Math.min.apply(
      null,
      boxes.map((b) => b.x)
    )
    const y = Math.min.apply(
      null,
      boxes.map((b) => b.y)
    )
    const bottom = Math.max.apply(
      null,
      boxes.map((b) => b.y + b.h)
    )
    const w = bar.offsetWidth || 270
    const right = canvas.scrollLeft + (canvas.clientWidth || x + w + 8)
    bar.style.left = Math.max(4, Math.min(x, right - w - 4)) + 'px'
    bar.style.top = Math.round(y >= 44 ? y - 42 : bottom + 10) + 'px'
  }

  function applyBoxes(canvas: Element, nodes: Element[], boxes: CanvasBox[]): boolean {
    let changed = false
    nodes.forEach((n, i) => {
      const el = n as HTMLElement
      const old = boxOf(n)
      const b = boxes[i]
      if (Math.round(old.x) !== Math.round(b.x)) {
        el.style.left = Math.round(b.x) + 'px'
        changed = true
      }
      if (Math.round(old.y) !== Math.round(b.y)) {
        el.style.top = Math.round(b.y) + 'px'
        changed = true
      }
      if (Math.round(old.w) !== Math.round(b.w)) {
        el.style.width = Math.round(b.w) + 'px'
        changed = true
      }
      if (Math.round(old.h) !== Math.round(b.h)) {
        el.style.minHeight = Math.round(b.h) + 'px'
        changed = true
      }
    })
    if (changed) {
      growCanvas(canvas)
      relayout(canvas)
    }
    return changed
  }

  function arrange(action: CanvasArrange): void {
    chosen = chosen.filter((n) => n.isConnected)
    if (!snapping || chosen.length < 2) return
    const canvas = chosen[0].parentElement
    if (!canvas) return
    const boxes = chosen.map(boxOf)
    let next: CanvasBox[]
    if (action === 'same-width') next = snapping.equalize(boxes, 'w')
    else if (action === 'same-height') next = snapping.equalize(boxes, 'h')
    else if (action === 'spread-x') next = snapping.distribute(boxes, 'x')
    else if (action === 'spread-y') next = snapping.distribute(boxes, 'y')
    else next = snapping.align(boxes, action)
    before()
    const changed = applyBoxes(canvas, chosen, next)
    drawChosen()
    if (hovered) placeFrame(hovered)
    if (changed) options.onChange()
  }

  /** Repères d'accroche, dans la couche temporaire (jamais enregistrés). */
  function showGuides(guides: SnapGuide[]): void {
    if (!temp) return
    Array.from(temp.querySelectorAll('.nf-cv-guide')).forEach((g) => g.remove())
    guides.forEach((g) => {
      const p = doc.createElementNS(SVG_NS, 'path')
      p.setAttribute('class', 'nf-cv-guide')
      p.setAttribute(
        'd',
        g.axis === 'x'
          ? 'M ' + g.at + ' ' + (g.from - 10) + ' V ' + (g.to + 10)
          : 'M ' + (g.from - 10) + ' ' + g.at + ' H ' + (g.to + 10)
      )
      temp!.appendChild(p)
    })
  }

  // ---------- Interface (jamais enregistrée) ----------
  let ui: HTMLElement | null = null
  let frame: HTMLElement | null = null
  let temp: SVGElement | null = null
  let hovered: Element | null = null
  let selectedLink: Element | null = null
  let drag: null | {
    kind: 'link' | 'move' | 'resize' | 'canvas' | 'marquee'
    canvas: Element
    node: Element
    side?: CanvasSide
    // Cartes déplacées ensemble et leur place de départ
    group: Array<{ node: Element; box: CanvasBox }>
    additive: boolean
    startX: number
    startY: number
    // Zoom de l'aperçu au début du geste (pixels d'écran par pixel CSS)
    zoom: number
    box: CanvasBox
    moved: boolean
    /** Forme tirée par son milieu : l'annulation n'est notée qu'au premier vrai mouvement. */
    body?: boolean
  } = null
  // Cartes sélectionnées d'un même canvas, et leur barre d'actions
  let chosen: Element[] = []
  let chosenUi: HTMLElement | null = null

  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-canvas-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-canvas-style'
    style.setAttribute(HELPER, 'true')
    style.textContent = [
      '.nf-cv-ui{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5;}',
      '.nf-cv-temp{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;}',
      '.nf-cv-drag{fill:none;stroke:#38bdf8;stroke-width:2;stroke-dasharray:6 4;}',
      '.nf-cv-drag-head{fill:#38bdf8;}',
      '.nf-cv-sel{fill:none;stroke:#38bdf8;stroke-width:6;stroke-opacity:0.45;stroke-linecap:round;}',
      '.nf-cv-target{fill:rgba(56,189,248,0.06);stroke:#38bdf8;stroke-width:1.5;rx:12;}',
      '.nf-cv-guide{stroke:#f472b6;stroke-width:1.2;stroke-dasharray:4 4;fill:none;}',
      '.nf-cv-marquee{fill:rgba(56,189,248,0.08);stroke:#38bdf8;stroke-width:1;stroke-dasharray:4 3;}',
      '.nf-cv-picked{position:absolute;border-radius:12px;outline:2px solid #38bdf8;outline-offset:2px;}',
      '.nf-cv-actions{position:absolute;display:flex;gap:1px;padding:3px;border-radius:8px;pointer-events:auto;',
      'background:#202024;border:1px solid rgba(255,255,255,0.14);box-shadow:0 8px 22px rgba(0,0,0,0.45);z-index:4;}',
      '.nf-cv-actions button{all:unset;display:grid;place-items:center;width:24px;height:24px;border-radius:5px;',
      'color:#d4d4d8;cursor:pointer;}',
      '.nf-cv-actions button:hover{background:rgba(56,189,248,0.18);color:#fff;}',
      '.nf-cv-actions button.nf-off{opacity:.35;pointer-events:none;}',
      '.nf-cv-actions i{width:1px;margin:4px 3px;background:rgba(255,255,255,.16);}',
      '.nf-cv-frame.nf-grouped .nf-cv-bar{display:none;}',
      '.nf-cv-frame{position:absolute;display:none;}',
      '.nf-cv-handle{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;',
      'background:#1e1e1e;border:2px solid #38bdf8;pointer-events:auto;cursor:crosshair;box-sizing:border-box;z-index:3;',
      'transition:transform .12s ease, background .12s ease;}',
      '.nf-cv-handle:hover{transform:scale(1.35);background:#38bdf8;}',
      '.nf-cv-handle::before{content:"";position:absolute;inset:-6px;border-radius:50%;}',
      '.nf-cv-bar{position:absolute;right:0;top:-38px;display:flex;gap:2px;padding:2px;border-radius:7px;',
      'background:#202024;border:1px solid rgba(255,255,255,0.14);box-shadow:0 4px 14px rgba(0,0,0,0.45);pointer-events:auto;}',
      '.nf-cv-bar button{all:unset;width:22px;height:22px;line-height:22px;text-align:center;border-radius:5px;',
      'font:13px/22px "Segoe UI",sans-serif;color:#d4d4d8;cursor:pointer;}',
      '.nf-cv-bar button svg{display:inline-block;vertical-align:-2px;}',
      '.nf-cv-frame:not(.nf-shape) .nf-cv-only-shape{display:none;}',
      '.nf-cv-bar button.nf-on{background:rgba(56,189,248,0.22);color:#fff;}',
      '.nf-cv-bar button:hover{background:rgba(56,189,248,0.18);color:#fff;}',
      '.nf-cv-bar button[data-act="move"]{cursor:grab;}',
      '.nf-cv-grip{position:absolute;left:-26px;top:2px;width:18px;height:24px;border-radius:5px;display:flex;',
      'align-items:center;justify-content:center;font:14px/1 "Segoe UI",sans-serif;color:#a1a1aa;background:#202024;',
      'border:1px solid rgba(255,255,255,0.12);cursor:grab;pointer-events:auto;user-select:none;}',
      '.nf-cv-grip:hover{color:#fff;border-color:#38bdf8;}',
      '.nf-cv-palette{position:absolute;right:10px;top:14px;display:none;flex-wrap:wrap;gap:6px;width:150px;',
      'padding:8px;border-radius:9px;background:#202024;border:1px solid rgba(255,255,255,0.14);',
      'box-shadow:0 10px 26px rgba(0,0,0,0.5);pointer-events:auto;z-index:2;}',
      '.nf-cv-palette.nf-open{display:flex;}',
      '.nf-cv-empty{all:unset;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:none;',
      'padding:8px 14px;border-radius:8px;border:1px dashed rgba(56,189,248,0.6);color:#7dd3fc;cursor:pointer;',
      'font:13px "Segoe UI",sans-serif;background:rgba(56,189,248,0.06);pointer-events:auto;}',
      '.nf-cv-empty:hover{background:rgba(56,189,248,0.14);color:#fff;}',
      '.nf-cv-empty.nf-on{display:block;}',
      '.nf-cv-swatch{width:22px;height:22px;border-radius:6px;cursor:pointer;box-sizing:border-box;',
      'border:2px solid transparent;transition:transform .1s ease;}',
      '.nf-cv-swatch:hover{transform:scale(1.15);border-color:#fff;}',
      '.nf-cv-swatch.nf-current{border-color:#38bdf8;}',
      'body[contenteditable="true"] .canvas{outline:1px dashed rgba(255,255,255,0.09);outline-offset:2px;}',
      '.nf-cv-canvas-resize{position:absolute;right:3px;bottom:3px;width:16px;height:16px;border-radius:4px;display:none;',
      'pointer-events:auto;cursor:nwse-resize;background:linear-gradient(135deg,transparent 45%,rgba(56,189,248,0.85) 45%,',
      'rgba(56,189,248,0.85) 55%,transparent 55%,transparent 70%,rgba(56,189,248,0.85) 70%,rgba(56,189,248,0.85) 80%,transparent 80%);}',
      '.nf-cv-canvas-resize.nf-on{display:block;}',
      '.nf-cv-resize{position:absolute;right:-7px;bottom:-7px;width:14px;height:14px;border-radius:4px;cursor:nwse-resize;',
      'background:#38bdf8;border:2px solid #1e1e1e;pointer-events:auto;box-sizing:border-box;}'
    ].join('')
    doc.head.appendChild(style)
  }

  function ensureUi(canvas: Element): void {
    ensureStyle()
    if (!ui) {
      ui = doc.createElement('div')
      ui.className = 'nf-cv-ui'
      ui.setAttribute(HELPER, 'true')
      ui.setAttribute('contenteditable', 'false')
      temp = doc.createElementNS(SVG_NS, 'svg') as SVGElement
      temp.setAttribute('class', 'nf-cv-temp')
      ui.appendChild(temp)
      frame = doc.createElement('div')
      frame.className = 'nf-cv-frame'
      geo.SIDES.forEach((side) => {
        const h = doc.createElement('span')
        h.className = 'nf-cv-handle'
        h.setAttribute('data-side', side)
        h.title = 'Tirer pour relier à une autre carte'
        frame!.appendChild(h)
      })
      const bar = doc.createElement('div')
      bar.className = 'nf-cv-bar'
      const icon = (d: string): string =>
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" ' +
        'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        d +
        '</svg>'
      const buttons: Array<[string, string, string, string?]> = [
        ['move', '⠿', 'Déplacer'],
        ['color', '◐', 'Changer la couleur'],
        [
          'fill',
          icon(
            '<rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".4"/>'
          ),
          'Fond',
          'shape'
        ],
        ['dash', icon('<path d="M1.5 8h3M6.5 8h3M11.5 8h3"/>'), 'Tirets', 'shape'],
        [
          'width',
          icon(
            '<path d="M2 4h12" stroke-width="1"/><path d="M2 8h12" stroke-width="2"/><path d="M2 12.5h12" stroke-width="3"/>'
          ),
          'Épaisseur du trait',
          'shape'
        ],
        ['add', '+', 'Nouvelle carte à côté'],
        ['delete', '×', 'Supprimer, avec ses flèches']
      ]
      if (options.onSaveShape) {
        buttons.splice(6, 0, [
          'save',
          icon('<path d="M4 2.5h8v11L8 10.4 4 13.5z"/>'),
          'Ajouter à Mes formes',
          'shape'
        ])
      }
      buttons.forEach(([act, label, title, only]) => {
        const b = doc.createElement('button')
        b.setAttribute('data-act', act)
        b.setAttribute('type', 'button')
        b.title = title
        b.setAttribute('aria-label', title)
        b.innerHTML = label
        if (only) b.className = 'nf-cv-only-' + only
        bar.appendChild(b)
      })
      frame.appendChild(bar)
      // Poignée de la carte (déplacer), comme celle des blocs
      const grip = doc.createElement('span')
      grip.className = 'nf-cv-grip'
      grip.title = 'Glisser pour déplacer la carte'
      grip.textContent = '⠿'
      frame.appendChild(grip)
      // Palette du bouton couleur
      const palette = doc.createElement('div')
      palette.className = 'nf-cv-palette'
      const SWATCH: Record<string, string> = {
        '': '#8b949e',
        red: '#ef4444',
        orange: '#e0823d',
        yellow: '#d4b13a',
        green: '#57ab5a',
        purple: '#a371f7',
        teal: '#3fb9a8',
        blue: '#4a8fe7',
        brown: '#a08065'
      }
      COLORS.forEach((c) => {
        const s = doc.createElement('span')
        s.className = 'nf-cv-swatch'
        s.setAttribute('data-color', c)
        s.title = c || 'gris'
        s.style.background = SWATCH[c]
        palette.appendChild(s)
      })
      frame.appendChild(palette)
      const resize = doc.createElement('span')
      resize.className = 'nf-cv-resize'
      resize.title = 'Taille de la carte (largeur et hauteur)'
      frame.appendChild(resize)
      ui.appendChild(frame)
      // Taille du canvas : coin bas-droit, visible au survol du canvas
      const canvasResize = doc.createElement('span')
      canvasResize.className = 'nf-cv-canvas-resize'
      canvasResize.title = 'Taille du canvas'
      ui.appendChild(canvasResize)
      // Canvas vide : bouton pour créer la première carte
      const empty = doc.createElement('button')
      empty.className = 'nf-cv-empty'
      empty.setAttribute('type', 'button')
      empty.textContent = '+ Nouvelle carte (ou double-clic dans le canvas)'
      ui.appendChild(empty)
    }
    if (ui.parentNode !== canvas) {
      clearTemp()
      // Sélection d'un autre canvas : oubliée
      if (chosen.length && chosen[0].parentElement !== canvas) chosen = []
      if (chosenUi) chosenUi.remove()
      chosenUi = null
      canvas.appendChild(ui)
    }
  }

  function placeFrame(node: Element): void {
    if (!frame) return
    const b = measure(node)
    frame.style.left = b.x + 'px'
    frame.style.top = b.y + 'px'
    frame.style.width = b.w + 'px'
    frame.style.height = b.h + 'px'
    frame.style.display = 'block'
    const type = shapes ? shapes.typeOf(node) : ''
    frame.classList.toggle('nf-shape', !!type)
    const pressed: Record<string, boolean> = {
      fill: !node.classList.contains('shm-hollow'),
      dash: node.classList.contains('shm-dashed')
    }
    Object.keys(pressed).forEach((act) => {
      const b = frame!.querySelector('[data-act="' + act + '"]')
      if (b) b.classList.toggle('nf-on', pressed[act])
    })
    const pos: Record<string, [string, string]> = {}
    geo.SIDES.forEach((side) => {
      const a = anchorOf(node, side)
      pos[side] = [
        b.w ? Math.round(((a.x - b.x) / b.w) * 1000) / 10 + '%' : '50%',
        b.h ? Math.round(((a.y - b.y) / b.h) * 1000) / 10 + '%' : '50%'
      ]
    })
    Array.from(frame.querySelectorAll('.nf-cv-handle')).forEach((h) => {
      const p = pos[h.getAttribute('data-side') || 'top']
      ;(h as HTMLElement).style.left = p[0]
      // Carte collée au haut du canvas : le point reste entier au lieu d'être coupé par le bord
      const clipped = h.getAttribute('data-side') === 'top' && b.y < 8
      ;(h as HTMLElement).style.top = clipped ? Math.round(8 - b.y) + 'px' : p[1]
    })
    placeBar(b)
  }

  /**
   * Barre de la carte : au-dessus, sinon à droite, sinon à gauche, sinon dans le bas de la carte. Jamais
   * sur un point de bord, ni coupée par le canvas ; sur les côtés, jamais sur une carte voisine.
   */
  function placeBar(b: CanvasBox): void {
    const bar = frame && (frame.querySelector('.nf-cv-bar') as HTMLElement | null)
    const canvas = ui && ui.parentElement
    if (!bar || !canvas) return
    const w = bar.offsetWidth || 100
    const h = bar.offsetHeight || 28
    const visibleRight = canvas.scrollLeft + (canvas.clientWidth || Infinity)
    let left = b.w - w
    let top = -h - 10
    const free = (x: number, y: number): boolean =>
      nodesOf(canvas).every((n) => {
        if (n === hovered) return true
        const o = measure(n)
        return x + w < o.x || x > o.x + o.w || y + h < o.y || y > o.y + o.h
      })
    if (b.y + top < 2 || b.x + left < 2) {
      // Sur les côtés : au-dessus du point du milieu
      const sideTop = Math.max(2 - b.y, Math.min(0, b.h / 2 - h - 10))
      if (b.y + top >= 2 && b.x + w <= visibleRight) {
        left = 0
      } else if (b.x + b.w + 14 + w <= visibleRight && free(b.x + b.w + 14, b.y + sideTop)) {
        left = b.w + 14
        top = sideTop
      } else if (b.x - 34 - w >= 2 && free(b.x - 34 - w, b.y + sideTop)) {
        left = -34 - w
        top = sideTop
      } else {
        left = Math.max(2 - b.x, b.w - w - 12)
        top = b.h - h - 10
      }
    }
    bar.style.left = Math.round(left) + 'px'
    bar.style.right = 'auto'
    bar.style.top = Math.round(top) + 'px'
  }

  function showUi(node: Element): void {
    const canvas = node.parentElement
    if (!canvas) return
    ensureUi(canvas)
    if (hovered !== node) togglePalette(false)
    hovered = node
    if (frame)
      frame.classList.toggle('nf-grouped', chosen.length > 1 && chosen.indexOf(node) !== -1)
    placeFrame(node)
  }

  function togglePalette(open?: boolean): void {
    if (!frame) return
    const palette = frame.querySelector('.nf-cv-palette')
    if (!palette) return
    const on = open === undefined ? !palette.classList.contains('nf-open') : open
    palette.classList.toggle('nf-open', on)
    if (on && hovered) {
      const current = colorOf(hovered)
      Array.from(palette.children).forEach((s) =>
        s.classList.toggle('nf-current', (s.getAttribute('data-color') || '') === current)
      )
    }
  }

  function hideUi(): void {
    togglePalette(false)
    hovered = null
    if (frame) frame.style.display = 'none'
  }

  function svgPath(cls: string, d: string): void {
    if (!temp) return
    let p = temp.querySelector('.' + cls)
    if (!p) {
      p = doc.createElementNS(SVG_NS, 'path')
      p.setAttribute('class', cls)
      temp.appendChild(p)
    }
    p.setAttribute('d', d)
  }

  function clearTemp(keepSelection?: boolean): void {
    if (!temp) return
    Array.from(temp.children).forEach((c) => {
      if (keepSelection && c.classList.contains('nf-cv-sel')) return
      c.remove()
    })
  }

  function showTarget(box: CanvasBox | null): void {
    if (!temp) return
    let r = temp.querySelector('.nf-cv-target')
    if (!box) {
      if (r) r.remove()
      return
    }
    if (!r) {
      r = doc.createElementNS(SVG_NS, 'rect')
      r.setAttribute('class', 'nf-cv-target')
      temp.appendChild(r)
    }
    r.setAttribute('x', String(box.x - 4))
    r.setAttribute('y', String(box.y - 4))
    r.setAttribute('width', String(box.w + 8))
    r.setAttribute('height', String(box.h + 8))
  }

  function selectLink(link: Element | null): void {
    selectedLink = link
    if (!temp) return
    const old = temp.querySelector('.nf-cv-sel')
    if (old) old.remove()
    if (!link) return
    const line = Array.from(link.children).find((c) => c.classList.contains('link-line'))
    if (line) svgPath('nf-cv-sel', line.getAttribute('d') || '')
  }

  // Pixels d'écran par pixel CSS dans le canvas (zoom de l'aperçu ; 1 sans zoom)
  function zoomOf(canvas: Element): number {
    const c = canvas as HTMLElement
    const w = c.offsetWidth
    const r = canvas.getBoundingClientRect().width
    return w > 0 && r > 0 ? r / w : 1
  }

  function local(canvas: Element, e: { clientX: number; clientY: number }): CanvasPoint {
    const rect = canvas.getBoundingClientRect()
    const c = canvas as HTMLElement
    const z = zoomOf(canvas)
    return {
      x: (e.clientX - rect.left) / z - (c.clientLeft || 0) + (c.scrollLeft || 0),
      y: (e.clientY - rect.top) / z - (c.clientTop || 0) + (c.scrollTop || 0)
    }
  }

  function targetAt(canvas: Element, p: CanvasPoint, except: Element): Element | null {
    const nodes = nodesOf(canvas).filter((n) => n !== except)
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (geo.contains(measure(nodes[i]), p, 14)) return nodes[i]
    }
    return null
  }

  // Pendant un geste : feuille de style temporaire (rien n'est posé sur la note elle-même)
  function setDragging(on: boolean): void {
    let lock = doc.getElementById('nf-cv-lock')
    if (on && !lock && doc.head) {
      lock = doc.createElement('style')
      lock.id = 'nf-cv-lock'
      lock.setAttribute(HELPER, 'true')
      lock.textContent = '*{user-select:none !important;cursor:grabbing !important;}'
      doc.head.appendChild(lock)
    } else if (!on && lock) {
      lock.remove()
    }
  }

  function canvasOfEvent(target: EventTarget | null): Element | null {
    const el = target && (target as Element).closest ? (target as Element) : null
    return el ? el.closest('.canvas') : null
  }

  function focusTitle(node: Element): void {
    const title =
      node.querySelector('.node-title') || (isShape(node) ? node.querySelector('p') : null)
    const sel = doc.getSelection()
    if (title && sel) {
      const r = doc.createRange()
      r.selectNodeContents(title)
      sel.removeAllRanges()
      sel.addRange(r)
    }
  }

  function enterNode(node: Element): void {
    active = node.parentElement
    showUi(node)
    focusTitle(node)
  }

  // Canvas où l'on travaille : dernier clic dans un canvas, tant qu'on n'a pas cliqué ailleurs
  let active: Element | null = null
  function current(): Element | null {
    if (chosen.length && chosen[0].isConnected) return chosen[0].parentElement
    if (active && active.isConnected) return active
    const sel = doc.getSelection()
    const at = sel && sel.anchorNode
    const el = at ? (at.nodeType === 1 ? (at as Element) : at.parentElement) : null
    return el ? el.closest('.canvas') : null
  }

  /** Curseur dans le texte d'une forme, à l'endroit cliqué (sinon à la fin). */
  function caretIn(node: Element, e: PointerEvent): void {
    const sel = doc.getSelection()
    const text = Array.from(node.children)
      .filter((c) => !c.classList.contains('shape-bg'))
      .pop()
    if (!sel || !text) return
    // Texte vide : Chrome n'y place le curseur que sur une ligne (retirée à l'enregistrement)
    if (!text.firstChild) text.appendChild(doc.createElement('br'))
    const body = doc.body as HTMLElement
    if (body && body.focus && doc.activeElement !== body) body.focus({ preventScroll: true })
    const at = doc.caretRangeFromPoint ? doc.caretRangeFromPoint(e.clientX, e.clientY) : null
    const inside =
      at && node.contains(at.startContainer) && at.startContainer.nodeType === 3 ? at : null
    const r = inside || doc.createRange()
    if (!inside) {
      const last = text.lastChild
      if (last && last.nodeType === 3) r.setStart(last, (last.nodeValue || '').length)
      else r.setStart(text, 0)
    }
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
  }

  /** Le curseur est déjà dans cette carte : on y écrit. */
  function isWriting(node: Element): boolean {
    const sel = doc.getSelection()
    return !!sel && !!sel.anchorNode && node.contains(sel.anchorNode)
  }

  /** Retour arrière au début ou Suppr à la fin d'une forme : son contour et ses voisines restent. */
  function guardShapeText(e: KeyboardEvent): boolean {
    if ((e.key !== 'Backspace' && e.key !== 'Delete') || !options.isEnabled()) return false
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return false
    const r = sel.getRangeAt(0)
    const el =
      r.startContainer.nodeType === 1
        ? (r.startContainer as Element)
        : r.startContainer.parentElement
    const node = el ? el.closest('.canvas > .node.shape') : null
    if (!node) return false
    const rest = doc.createRange()
    rest.selectNodeContents(node)
    if (e.key === 'Backspace') rest.setEnd(r.startContainer, r.startOffset)
    else rest.setStart(r.startContainer, r.startOffset)
    if (rest.toString().split(String.fromCharCode(8203)).join('').trim() !== '') return false
    // Un paragraphe vide de plus : il s'efface normalement
    const texts = Array.from(node.children).filter((c) => !c.classList.contains('shape-bg'))
    const own = texts.find((t) => t === el || t.contains(el))
    const edge = e.key === 'Backspace' ? texts[0] : texts[texts.length - 1]
    if (own && own !== edge) return false
    e.preventDefault()
    e.stopImmediatePropagation()
    return true
  }

  // Double-clic dans le vide d'un canvas : nouvelle carte à cet endroit
  function onDoubleClick(e: MouseEvent): void {
    if (!options.isEnabled()) return
    const target = e.target as Element | null
    if (!target || !target.closest || target.closest('.node') || (ui && ui.contains(target))) return
    const canvas = canvasOfEvent(target)
    if (!canvas) return
    e.preventDefault()
    before()
    const created = addNode(canvas, null, local(canvas, e))
    growCanvas(canvas)
    showUi(created)
    focusTitle(created)
    options.onChange()
  }

  // Bande de 8 px le long du bord d'une carte : la saisir déplace la carte ; plus à l'intérieur, le clic
  // place le curseur comme d'habitude
  function onEdge(node: Element, e: PointerEvent): boolean {
    const canvas = node.parentElement
    if (!canvas) return false
    const b = measure(node)
    const p = local(canvas, e)
    const d = Math.min(p.x - b.x, b.x + b.w - p.x, p.y - b.y, b.y + b.h - p.y)
    return d >= -2 && d <= 8
  }

  function onPointerDown(e: PointerEvent): void {
    if (!options.isEnabled()) return
    const target = e.target as Element | null
    if (!target || !target.closest) return
    const inUi = ui && ui.contains(target)
    active = canvasOfEvent(target)
    if (hovered && !hovered.isConnected) hideUi()
    if (inUi && target.closest('.nf-cv-canvas-resize') && ui!.parentElement) {
      e.preventDefault()
      e.stopPropagation()
      const canvas = ui!.parentElement
      before()
      startDrag('canvas', canvas, canvas, e)
      return
    }
    if (inUi && target.closest('.nf-cv-empty') && ui!.parentElement) {
      e.preventDefault()
      e.stopPropagation()
      const canvas = ui!.parentElement
      before()
      const created = addNode(canvas, null)
      target.closest('.nf-cv-empty')!.classList.remove('nf-on')
      growCanvas(canvas)
      showUi(created)
      focusTitle(created)
      options.onChange()
      return
    }
    const arranging = inUi ? target.closest('[data-arrange]') : null
    if (arranging) {
      e.preventDefault()
      e.stopPropagation()
      arrange(arranging.getAttribute('data-arrange') as CanvasArrange)
      return
    }
    if (inUi && hovered) {
      const canvas = hovered.parentElement!
      const handle = target.closest('.nf-cv-handle')
      const button = target.closest('.nf-cv-bar button')
      const resize = target.closest('.nf-cv-resize')
      e.preventDefault()
      e.stopPropagation()
      selectLink(null)
      const swatch = target.closest('.nf-cv-swatch')
      if (swatch) {
        before()
        setColor(hovered, swatch.getAttribute('data-color') || '')
        togglePalette(false)
        options.onChange()
        return
      }
      if (target.closest('.nf-cv-grip')) {
        before()
        togglePalette(false)
        startDrag('move', canvas, hovered, e)
        return
      }
      if (button) {
        const act = button.getAttribute('data-act')
        if (act !== 'color') togglePalette(false)
        if (act === 'move') {
          before()
          startDrag('move', canvas, hovered, e)
        } else if (act === 'color') {
          togglePalette()
        } else if (act === 'add') {
          before()
          const node = isShape(hovered) ? copyBeside(canvas, hovered) : addNode(canvas, hovered)
          growCanvas(canvas)
          relayout(canvas)
          showUi(node)
          focusTitle(node)
          options.onChange()
        } else if (act === 'fill' || act === 'dash') {
          before()
          hovered.classList.toggle(act === 'fill' ? 'shm-hollow' : 'shm-dashed')
          placeFrame(hovered)
          options.onChange()
        } else if (act === 'width') {
          before()
          cycleWidth(hovered)
          options.onChange()
        } else if (act === 'save') {
          if (options.onSaveShape) options.onSaveShape(describeShape(hovered))
        } else if (act === 'delete') {
          before()
          removeNode(hovered)
          options.onChange()
        }
        return
      }
      if (handle) {
        startDrag('link', canvas, hovered, e, handle.getAttribute('data-side') as CanvasSide)
        return
      }
      if (resize) {
        before()
        startDrag('resize', canvas, hovered, e)
      }
      return
    }
    togglePalette(false)
    // Ctrl+clic sur une carte : l'ajoute à la sélection (ou l'en retire)
    const card = target.closest('.canvas > .node')
    if (card && e.button === 0 && (e.ctrlKey || e.metaKey) && !target.closest('a')) {
      e.preventDefault()
      e.stopPropagation()
      toggleChosen(card)
      return
    }
    // Clic sur le bord d'une carte (bande de 8 px) : déplacement
    if (target.matches('.canvas > .node') && e.button === 0 && onEdge(target, e)) {
      e.preventDefault()
      showUi(target)
      before()
      startDrag('move', target.parentElement!, target, e)
      return
    }
    // Forme : la tirer par n'importe où la déplace ; un simple clic place le curseur dans son texte
    const form = target.closest('.canvas > .node.shape')
    if (form && e.button === 0 && !e.shiftKey && !target.closest('a') && !isWriting(form)) {
      e.preventDefault()
      if (chosen.indexOf(form) === -1) setChosen([])
      if (selectedLink) selectLink(null)
      showUi(form)
      startDrag('move', form.parentElement!, form, e)
      drag!.body = true
      return
    }
    // Clic dans le vide d'un canvas : sélection de la flèche la plus proche
    const canvas = canvasOfEvent(target)
    // Clic dans un texte ou dans le vide : la sélection de cartes disparaît (Retour arrière est au texte)
    if (chosen.length && !e.shiftKey) setChosen([])
    if (canvas && !target.closest('.node')) {
      const p = local(canvas, e)
      let best: Element | null = null
      let bestDist = 9
      linksOf(canvas).forEach((l) => {
        const line = Array.from(l.children).find((c) => c.classList.contains('link-line'))
        const d = line ? geo.distanceToLine(line.getAttribute('d') || '', p) : Infinity
        if (d < bestDist) {
          bestDist = d
          best = l
        }
      })
      if (best) {
        e.preventDefault()
        ensureUi(canvas)
        selectLink(best)
        return
      }
      if (selectedLink) selectLink(null)
      // Sinon : cadre de sélection tiré dans le vide
      if (snapping && e.button === 0) {
        ensureUi(canvas)
        startDrag('marquee', canvas, canvas, e)
      }
      return
    }
    if (selectedLink) selectLink(null)
  }

  function startDrag(
    kind: 'link' | 'move' | 'resize' | 'canvas' | 'marquee',
    canvas: Element,
    node: Element,
    e: PointerEvent,
    side?: CanvasSide
  ): void {
    // Carte d'une sélection : toute la sélection se déplace avec elle
    const together =
      kind === 'move' && chosen.length > 1 && chosen.indexOf(node) !== -1 ? chosen : [node]
    drag = {
      kind,
      canvas,
      node,
      side,
      group: kind === 'move' ? together.map((n) => ({ node: n, box: boxOf(n) })) : [],
      additive: e.ctrlKey || e.metaKey || e.shiftKey,
      startX: e.clientX,
      startY: e.clientY,
      zoom: zoomOf(canvas),
      box:
        kind === 'canvas'
          ? {
              x: 0,
              y: 0,
              w: (canvas as HTMLElement).offsetWidth,
              h: (canvas as HTMLElement).offsetHeight
            }
          : kind === 'marquee'
            ? { ...local(canvas, e), w: 0, h: 0 }
            : measure(node),
      moved: false
    }
    setDragging(true)
  }

  function onPointerMove(e: PointerEvent): void {
    if (drag) {
      e.preventDefault()
      const d = drag
      const dx = (e.clientX - d.startX) / d.zoom
      const dy = (e.clientY - d.startY) / d.zoom
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > 2) {
        d.moved = true
        if (d.body) before()
      }
      const el = d.node as HTMLElement
      if (d.kind === 'marquee') {
        const p = local(d.canvas, e)
        drawMarquee({
          x: Math.min(p.x, d.box.x),
          y: Math.min(p.y, d.box.y),
          w: Math.abs(p.x - d.box.x),
          h: Math.abs(p.y - d.box.y)
        })
      } else if (d.kind === 'move') {
        if (!d.moved) return
        moveGroup(d.canvas, d.group, dx, dy, SNAP / d.zoom, e.altKey)
        placeFrame(d.node)
        if (chosen.length) drawChosen()
      } else if (d.kind === 'resize') {
        // Largeur libre ; hauteur minimale (le contenu peut toujours l'agrandir)
        let size = { w: d.box.w + dx, h: d.box.h + dy }
        if (snapping && !e.altKey) {
          const snap = snapping.size(
            { x: d.box.x, y: d.box.y, w: size.w, h: size.h },
            nodesOf(d.canvas)
              .filter((n) => n !== d.node)
              .map(boxOf),
            { threshold: SNAP / d.zoom }
          )
          size = { w: snap.w, h: snap.h }
          showGuides(snap.guides)
        } else showGuides([])
        const least = isShape(el) ? { w: 24, h: 24 } : { w: 140, h: 60 }
        el.style.width = Math.max(least.w, Math.round(size.w)) + 'px'
        el.style.minHeight = Math.max(least.h, Math.round(size.h)) + 'px'
        growCanvas(d.canvas)
        relayout(d.canvas)
        placeFrame(d.node)
        if (chosen.length) drawChosen()
      } else if (d.kind === 'canvas') {
        // Canvas : jamais plus petit que ses cartes ; pleine largeur dès qu'il atteint son conteneur
        const c = d.canvas as HTMLElement
        let bottom = 0
        let right = 0
        nodesOf(d.canvas).forEach((n) => {
          const b = measure(n)
          bottom = Math.max(bottom, b.y + b.h)
          right = Math.max(right, b.x + b.w)
        })
        c.style.height = Math.round(Math.max(120, bottom + 24, d.box.h + dy)) + 'px'
        const parentWidth = c.parentElement ? c.parentElement.clientWidth : Infinity
        const width = Math.max(280, right + 24, d.box.w + dx)
        if (width >= parentWidth - 2) c.style.removeProperty('width')
        else c.style.width = Math.round(width) + 'px'
      } else if (d.kind === 'link' && d.side) {
        const p = local(d.canvas, e)
        const from = anchorOf(d.node, d.side)
        const target = targetAt(d.canvas, p, d.node)
        let path
        if (target) {
          const box = measure(target)
          const side = geo.nearestSide(box, p)
          path = geo.linkPath(from, d.side, anchorOf(target, side), side, boundsOf(d.canvas))
          showTarget(box)
        } else {
          path = geo.linkPath(from, d.side, p, null, boundsOf(d.canvas))
          showTarget(null)
        }
        svgPath('nf-cv-drag', path.line)
        svgPath('nf-cv-drag-head', path.head)
      }
      return
    }
    if (!options.isEnabled()) return
    const target = e.target as Element | null
    if (!target || !target.closest) return
    if (ui && ui.contains(target)) return
    const overCanvas = canvasOfEvent(target)
    if (overCanvas) {
      if (hovered && hovered.parentElement !== overCanvas) hideUi()
      ensureUi(overCanvas)
    }
    const canvasResize = ui ? ui.querySelector('.nf-cv-canvas-resize') : null
    if (canvasResize) canvasResize.classList.toggle('nf-on', !!overCanvas)
    const node = target.closest('.canvas > .node')
    if (node) {
      if (node !== hovered) showUi(node)
      return
    }
    // Survol d'un canvas sans carte : bouton « Nouvelle carte »
    const over = canvasOfEvent(target)
    if (over && !nodesOf(over).length) {
      ensureUi(over)
      const empty = ui!.querySelector('.nf-cv-empty')
      if (empty) empty.classList.add('nf-on')
    } else if (ui) {
      const empty = ui.querySelector('.nf-cv-empty')
      if (empty) empty.classList.remove('nf-on')
    }
    if (hovered) {
      const canvas = hovered.parentElement
      if (!canvas || !geo.contains(measure(hovered), local(canvas, e), 34)) hideUi()
    }
  }

  /** Déplace des cartes ensemble : accroche du groupe aux autres cartes, sans sortir du canvas. */
  function moveGroup(
    canvas: Element,
    group: Array<{ node: Element; box: CanvasBox }>,
    dx: number,
    dy: number,
    threshold: number,
    free: boolean
  ): void {
    const xs = group.map((g) => g.box.x)
    const ys = group.map((g) => g.box.y)
    const left = Math.min.apply(null, xs)
    const top = Math.min.apply(null, ys)
    const right = Math.max.apply(
      null,
      group.map((g) => g.box.x + g.box.w)
    )
    const bottom = Math.max.apply(
      null,
      group.map((g) => g.box.y + g.box.h)
    )
    let x = left + dx
    let y = top + dy
    let guides: SnapGuide[] = []
    if (snapping && !free) {
      const others = nodesOf(canvas)
        .filter((n) => !group.some((g) => g.node === n))
        .map(boxOf)
      const snap = snapping.move({ x, y, w: right - left, h: bottom - top }, others, {
        threshold,
        center: canvas.clientWidth ? canvas.clientWidth / 2 : undefined
      })
      x = snap.x
      y = snap.y
      guides = snap.guides
    }
    // Place gardée pour les flèches du haut
    let minTop = 0
    group.forEach((g) => {
      if (hasTopLink(canvas, g.node)) {
        minTop = Math.max(minTop, Math.min(TOP_ROOM, g.box.y) - (g.box.y - top))
      }
    })
    const inside = { x: Math.max(0, x), y: Math.max(minTop, y) }
    if (inside.x !== x) guides = guides.filter((g) => g.axis !== 'x')
    if (inside.y !== y) guides = guides.filter((g) => g.axis !== 'y')
    group.forEach((g) => {
      const el = g.node as HTMLElement
      el.style.left = Math.round(g.box.x + inside.x - left) + 'px'
      el.style.top = Math.round(g.box.y + inside.y - top) + 'px'
    })
    showGuides(guides)
    growCanvas(canvas)
    relayout(canvas)
  }

  function drawMarquee(box: CanvasBox): void {
    if (!temp) return
    let r = temp.querySelector('.nf-cv-marquee')
    if (!r) {
      r = doc.createElementNS(SVG_NS, 'rect')
      r.setAttribute('class', 'nf-cv-marquee')
      temp.appendChild(r)
    }
    r.setAttribute('x', String(box.x))
    r.setAttribute('y', String(box.y))
    r.setAttribute('width', String(box.w))
    r.setAttribute('height', String(box.h))
  }

  function onPointerUp(e: PointerEvent): void {
    if (!drag) return
    const d = drag
    drag = null
    setDragging(false)
    showGuides([])
    if (d.kind === 'marquee') {
      clearTemp(true)
      if (!d.moved) return
      const p = local(d.canvas, e)
      const area = {
        x: Math.min(p.x, d.box.x),
        y: Math.min(p.y, d.box.y),
        w: Math.abs(p.x - d.box.x),
        h: Math.abs(p.y - d.box.y)
      }
      const inside = nodesOf(d.canvas).filter((n) => {
        const b = measure(n)
        return (
          b.x < area.x + area.w && b.x + b.w > area.x && b.y < area.y + area.h && b.y + b.h > area.y
        )
      })
      const kept = d.additive ? chosen.filter((n) => inside.indexOf(n) === -1) : []
      setChosen(kept.concat(inside))
      return
    }
    // Simple clic sur la poignée ou le bord : sélection de la carte
    if (d.kind === 'move' && !d.moved && d.body) {
      caretIn(d.node, e)
      return
    }
    if (d.kind === 'move' && !d.moved) {
      if (d.additive) toggleChosen(d.node)
      else setChosen(chosen.length === 1 && chosen[0] === d.node ? [] : [d.node])
      return
    }
    if (d.kind === 'link' && d.side) {
      clearTemp(true)
      const p = local(d.canvas, e)
      const target = targetAt(d.canvas, p, d.node)
      if (target) {
        before()
        connect(d.canvas, d.node, d.side, target, geo.nearestSide(measure(target), p))
        if (hovered) placeFrame(hovered)
        options.onChange()
      }
      return
    }
    if (d.moved) options.onChange()
  }

  /** Touches sur les cartes sélectionnées ; true si gérée. */
  function onChosenKey(e: KeyboardEvent): boolean {
    chosen = chosen.filter((n) => n.isConnected)
    if (!chosen.length || drag) return false
    const canvas = chosen[0].parentElement
    if (!canvas) return false
    const step = e.shiftKey ? 10 : 1
    const ARROWS: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step]
    }
    const stop = (): void => {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    if (ARROWS[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
      stop()
      before()
      moveGroup(
        canvas,
        chosen.map((n) => ({ node: n, box: boxOf(n) })),
        ARROWS[e.key][0],
        ARROWS[e.key][1],
        0,
        true
      )
      drawChosen()
      if (hovered) placeFrame(hovered)
      options.onChange()
      return true
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      stop()
      before()
      chosen.slice().forEach(removeNode)
      setChosen([])
      options.onChange()
      return true
    }
    if (e.key === 'Escape') {
      stop()
      setChosen([])
      return true
    }
    // Une frappe reprend la main normalement
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) setChosen([])
    return false
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (onChosenKey(e)) return
    if (!selectedLink && guardShapeText(e)) return
    if (!selectedLink) return
    if (!selectedLink.isConnected) {
      selectLink(null)
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      e.stopImmediatePropagation()
      before()
      removeLink(selectedLink)
      options.onChange()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      selectLink(null)
    } else {
      selectLink(null)
    }
  }

  function onInput(): void {
    // Le texte d'une carte change sa hauteur : ses flèches suivent (la saisie est enregistrée de toute façon)
    const sel = doc.getSelection()
    const anchor = sel && sel.anchorNode
    const el = anchor ? (anchor.nodeType === 1 ? (anchor as Element) : anchor.parentElement) : null
    const canvas = el ? el.closest('.canvas') : null
    if (!canvas) return
    growCanvas(canvas)
    relayout(canvas)
    if (hovered && hovered.parentElement === canvas) placeFrame(hovered)
    if (selectedLink) selectLink(selectedLink.isConnected ? selectedLink : null)
  }

  ensureStyle()
  if (view) {
    view.addEventListener('pointerdown', onPointerDown as EventListener, true)
    view.addEventListener('pointermove', onPointerMove as EventListener, true)
    view.addEventListener('pointerup', onPointerUp as EventListener, true)
    view.addEventListener('pointercancel', onPointerUp as EventListener, true)
    view.addEventListener('dblclick', onDoubleClick as EventListener, true)
    view.addEventListener('keydown', onKeyDown as EventListener, true)
    doc.addEventListener('input', onInput, true)
  }

  return {
    relayout,
    connect,
    removeLink,
    addNode,
    removeNode,
    cycleColor,
    setColor,
    dropNode,
    current,
    shapeSaved: (done) => {
      const b = frame && (frame.querySelector('[data-act="save"]') as HTMLElement | null)
      if (!b) return
      b.style.color = done ? '#4ade80' : '#f87171'
      setTimeout(() => b.style.removeProperty('color'), 1400)
    },
    enter: (canvas) => {
      const node = nodesOf(canvas)[0]
      if (node) enterNode(node)
    },
    select: setChosen,
    selected: () => chosen.slice(),
    arrange
  }
}
