/**
 * Dessin à main levée dans un canvas de l'aperçu : crayon, surligneur, gomme, redressement, sélection des
 * traits. Un trait est un <path class="ink"> statique de <svg class="canvas-ink"> ; couleur et épaisseur par
 * classes du thème.
 *
 * En mode dessin, une couche posée sur le canvas reçoit la souris ; ses événements ne vont pas aux autres
 * outils de l'aperçu (installé avant eux). L'interface est marquée data-injected-preview-helpers.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */
import type { InkBox, InkKit, InkPoint } from './inkKit'

export interface InkShapeSpec extends InkBox {
  type: string
  color: string
  mods: string[]
}

export interface InkToolOptions {
  kit: InkKit
  isEnabled: () => boolean
  beforeChange: () => void
  onChange: () => void
  undo: () => void
  /** Pose une forme redressée. */
  addShape: (canvas: Element, spec: InkShapeSpec) => void
  /** Agrandit le canvas pour que les traits y tiennent. */
  grow: (canvas: Element) => void
  onSaveShape?: (shape: Record<string, unknown>) => void
  /** Des cartes sont aussi sélectionnées (Suppr et les flèches les concernent aussi). */
  hasCards?: () => boolean
  /** Supprime les cartes sélectionnées, sans étape d'annulation de plus. */
  deleteCards?: () => void
  /** Cet élément est dans une carte sélectionnée. */
  inChosenCard?: (target: Element) => boolean
  /** Cartes sélectionnées déplacées avec les traits (start puis décalages depuis le début). */
  cards?: {
    start: (canvas: Element) => void
    move: (dx: number, dy: number) => void
    clear: () => void
  }
  /** Dessin, sélection de traits ou plus rien (Échap ne doit pas quitter le plein écran). */
  onState?: (busy: boolean) => void
}

/** 'erase' efface un trait entier, 'cut' seulement ce qu'elle touche. */
export type InkMode = 'select' | 'pen' | 'hl' | 'erase' | 'cut'

export interface InkTool {
  start(canvas: Element): void
  stop(): void
  isActive(): boolean
  /** Le contenu de la note vient d'être remplacé (annulation). */
  refresh(): void
  /** Sélectionne les traits d'une zone (cadre tiré dans le vide). */
  selectIn(canvas: Element, area: InkBox, additive: boolean): void
  selected(): Element[]
  /** Traits sélectionnés déplacés avec des cartes (startMove puis décalages depuis le début). */
  startMove(canvas: Element): void
  moveBy(dx: number, dy: number): void
  /** Outil courant (tests). */
  setMode(mode: InkMode): void
}

export function installInkTool(doc: Document, options: InkToolOptions): InkTool {
  const SVG_NS = 'http://www.w3.org/2000/svg'
  const HELPER = 'data-injected-preview-helpers'
  const kit = options.kit
  const view = doc.defaultView
  const COLORS: Array<[string, string, string]> = [
    ['', '#e6e4df', 'Blanc'],
    ['blue', '#4fc1ff', 'Bleu'],
    ['green', '#57ab5a', 'Vert'],
    ['yellow', '#d4b13a', 'Jaune'],
    ['orange', '#e0823d', 'Orange'],
    ['red', '#ef4444', 'Rouge'],
    ['purple', '#a371f7', 'Violet']
  ]
  const WIDTHS: Array<[string, number, string]> = [
    ['iw2', 2, 'Fin'],
    ['', 3, 'Moyen'],
    ['iw6', 6, 'Épais']
  ]
  const REACH = 8

  let canvas: Element | null = null
  let canvasIndex = -1
  let mode: InkMode = 'pen'
  let color = 'blue'
  let width = ''
  let straight = false
  let big = false
  let overlay: HTMLElement | null = null
  let bar: HTMLElement | null = null
  let chosen: Element[] = []
  let chosenUi: SVGElement | null = null
  let chosenBar: HTMLElement | null = null
  let gesture:
    | null
    | { kind: 'draw'; canvas: Element; points: InkPoint[]; line: Element }
    | { kind: 'erase'; canvas: Element; removed: boolean; last: InkPoint }
    | { kind: 'move'; canvas: Element; from: InkPoint; moved: boolean } = null

  // ---------- Note ----------
  function inkSvg(target: Element, create: boolean): Element | null {
    const found = Array.from(target.children).find((c) => c.classList.contains('canvas-ink'))
    if (found || !create) return found || null
    const svg = doc.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('class', 'canvas-ink')
    // Avant l'interface ajoutée, après la dernière carte, sur sa propre ligne
    const own = Array.from(target.children).filter((c) => !c.hasAttribute(HELPER))
    const last = own[own.length - 1]
    if (last) {
      target.insertBefore(svg, last.nextSibling)
      target.insertBefore(doc.createTextNode('\n  '), svg)
    } else target.insertBefore(svg, target.firstChild)
    return svg
  }

  function strokesOf(target: Element): Element[] {
    const svg = inkSvg(target, false)
    return svg ? Array.from(svg.children).filter((c) => c.classList.contains('ink')) : []
  }

  const dOf = (stroke: Element): string => stroke.getAttribute('d') || ''

  function removeStroke(stroke: Element): void {
    const svg = stroke.parentElement
    const prev = stroke.previousSibling
    if (prev && prev.nodeType === 3 && !(prev.textContent || '').trim()) prev.remove()
    stroke.remove()
    // Plus aucun trait : rien ne reste dans la note
    if (svg && !svg.querySelector('.ink')) {
      const before = svg.previousSibling
      if (before && before.nodeType === 3 && !(before.textContent || '').trim()) before.remove()
      svg.remove()
    }
  }

  function strokeClass(): string {
    return ['ink', color, mode === 'hl' ? 'ihl' : width].filter((c) => c).join(' ')
  }

  function addStroke(target: Element, points: InkPoint[]): void {
    const svg = inkSvg(target, true)!
    const path = doc.createElementNS(SVG_NS, 'path')
    path.setAttribute('class', strokeClass())
    path.setAttribute('d', kit.toPath(kit.simplify(points, 0.8)))
    svg.appendChild(doc.createTextNode('\n    '))
    svg.appendChild(path)
  }

  // ---------- Mesures ----------
  function local(target: Element, e: { clientX: number; clientY: number }): InkPoint {
    const c = target as HTMLElement
    const r = target.getBoundingClientRect()
    const z = c.offsetWidth > 0 && r.width > 0 ? r.width / c.offsetWidth : 1
    return {
      x: (e.clientX - r.left) / z - (c.clientLeft || 0) + (c.scrollLeft || 0),
      y: (e.clientY - r.top) / z - (c.clientTop || 0) + (c.scrollTop || 0)
    }
  }

  /** Trait sous la souris : le dernier dessiné d'abord. */
  function strokeAt(target: Element, p: InkPoint, reach: number): Element | null {
    const list = strokesOf(target)
    for (let i = list.length - 1; i >= 0; i--) {
      const half = list[i].classList.contains('ihl') ? 8 : 2
      if (kit.distance(dOf(list[i]), p) <= reach + half) return list[i]
    }
    return null
  }

  function canvasOf(target: EventTarget | null): Element | null {
    const el = target as Element | null
    return el && el.closest ? el.closest('.canvas') : null
  }

  // ---------- Interface ----------
  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-ink-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-ink-style'
    style.setAttribute(HELPER, 'true')
    style.textContent = [
      '.nf-ink-layer{position:absolute;left:0;top:0;z-index:8;touch-action:none;}',
      '.nf-ink-layer svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;}',
      '.nf-ink-sel{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:4;}',
      '.nf-ink-sel path{fill:none;stroke:#38bdf8;stroke-opacity:.4;stroke-linecap:round;stroke-linejoin:round;}',
      '.nf-ink-bar{position:fixed;z-index:2147483000;display:flex;align-items:center;gap:2px;padding:5px;',
      'border-radius:9px;background:#202024;border:1px solid rgba(255,255,255,0.14);max-width:calc(100vw - 12px);',
      'box-shadow:0 10px 26px rgba(0,0,0,0.5);font:13px "Segoe UI",sans-serif;color:#d4d4d8;user-select:none;',
      'overflow-x:auto;scrollbar-width:none;}',
      '.nf-ink-bar button{all:unset;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;',
      'min-width:26px;height:26px;padding:0 5px;box-sizing:border-box;border-radius:5px;cursor:pointer;white-space:nowrap;}',
      '.nf-ink-bar button:hover{background:rgba(56,189,248,0.18);color:#fff;}',
      '.nf-ink-bar button.nf-on{background:rgba(56,189,248,0.26);color:#fff;}',
      '.nf-ink-bar button:focus-visible{outline:2px solid #38bdf8;}',
      '.nf-ink-bar i{width:1px;height:18px;margin:0 4px;background:rgba(255,255,255,.16);flex:none;}',
      '.nf-ink-bar button.nf-ink-dot{min-width:24px;width:24px;padding:0;}',
      '.nf-ink-dot span{width:15px;height:15px;border-radius:50%;}',
      '.nf-ink-dot.nf-on span{box-shadow:0 0 0 2px #202024,0 0 0 3.5px #38bdf8;}',
      '.nf-ink-bar svg{fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;}'
    ].join('')
    doc.head.appendChild(style)
  }

  const icon = (d: string): string =>
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' + d + '</svg>'

  function button(
    parent: Element,
    act: string,
    title: string,
    html: string,
    on?: boolean,
    cls?: string
  ): void {
    const b = doc.createElement('button')
    b.setAttribute('type', 'button')
    b.setAttribute('data-ink', act)
    b.setAttribute('aria-label', title)
    if (on !== undefined) b.setAttribute('aria-pressed', String(on))
    b.title = title
    b.className = (cls || '') + (on ? ' nf-on' : '')
    b.innerHTML = html
    parent.appendChild(b)
  }

  function rule(parent: Element): void {
    parent.appendChild(doc.createElement('i'))
  }

  function dots(parent: Element, current: string | null): void {
    COLORS.forEach((c) =>
      button(
        parent,
        'color:' + c[0],
        c[2],
        '<span style="background:' + c[1] + '"></span>',
        c[0] === current,
        'nf-ink-dot'
      )
    )
  }

  function newBar(): HTMLElement {
    const b = doc.createElement('div')
    b.className = 'nf-ink-bar'
    b.setAttribute(HELPER, 'true')
    b.setAttribute('contenteditable', 'false')
    return b
  }

  function drawBar(): void {
    if (bar) bar.remove()
    bar = null
    if (!canvas) return
    const b = newBar()
    b.setAttribute('role', 'toolbar')
    b.setAttribute('aria-label', 'Dessin')
    button(b, 'mode:select', 'Sélection', icon('<path d="M5 3l14 8-6 2-2 6z"/>'), mode === 'select')
    button(
      b,
      'mode:pen',
      'Crayon',
      icon('<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3"/>'),
      mode === 'pen'
    )
    button(
      b,
      'mode:hl',
      'Surligneur',
      icon('<path d="M9 15l-3-3 9-8 5 5-8 9zM6 12l-2 6 6-2M3 21h18"/>'),
      mode === 'hl'
    )
    button(
      b,
      'mode:erase',
      'Gomme : efface un trait entier',
      icon('<path d="M8 20l-4.5-4.5a1.5 1.5 0 0 1 0-2L13 4l7 7-9 9zM8 9l7 7M8 20h12"/>'),
      mode === 'erase'
    )
    button(
      b,
      'mode:cut',
      'Gomme précise : efface seulement ce qu’elle touche',
      icon(
        '<path d="M8 17l-3-3a1.4 1.4 0 0 1 0-2l7-7 6 6-7 6zM9 9l5.5 5.5M4 21h3M10 21h2M15 21h5"/>'
      ),
      mode === 'cut'
    )
    rule(b)
    dots(b, color)
    rule(b)
    WIDTHS.forEach((w) =>
      button(
        b,
        'width:' + w[0],
        w[2],
        '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="' +
          (w[1] * 0.8 + 1) +
          '" fill="currentColor" stroke="none"/></svg>',
        width === w[0]
      )
    )
    rule(b)
    button(
      b,
      'straight',
      'Change un rond, un rectangle, un triangle ou une ligne tracés à la main en forme nette',
      icon('<path d="M5 19L15 9M17 3v4M15 5h4M19 12v3M17.5 13.5h3M9 3v3M7.5 4.5h3"/>') +
        'Redresser',
      straight
    )
    button(b, 'undo', 'Annuler (Ctrl+Z)', icon('<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>'))
    button(
      b,
      'big',
      big ? 'Réduire' : 'Agrandir',
      icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
      big
    )
    button(b, 'done', 'Terminer le dessin (Échap)', 'Terminer')
    doc.documentElement.appendChild(b)
    bar = b
    place()
  }

  /** Barre en bas du canvas, toujours visible. */
  function place(): void {
    if (bar && canvas) {
      const r = canvas.getBoundingClientRect()
      const vw = view ? view.innerWidth : 1000
      const vh = view ? view.innerHeight : 800
      const w = bar.offsetWidth || 520
      const h = bar.offsetHeight || 38
      const left = r.left + r.width / 2 - w / 2
      bar.style.left = Math.round(Math.max(6, Math.min(left, vw - w - 6))) + 'px'
      bar.style.top = Math.round(Math.max(6, Math.min(r.bottom - h - 10, vh - h - 8))) + 'px'
    }
    if (overlay && canvas) {
      const c = canvas as HTMLElement
      // Mesuré sans la couche, qui sinon élargirait elle-même le canvas
      overlay.style.width = '0px'
      overlay.style.width = c.scrollWidth > c.clientWidth + 1 ? c.scrollWidth + 'px' : '100%'
      overlay.style.height = c.clientHeight + 'px'
      overlay.style.display = mode === 'select' ? 'none' : 'block'
      overlay.style.cursor = mode === 'erase' || mode === 'cut' ? 'cell' : 'crosshair'
    }
    drawChosen()
  }

  function attach(): void {
    if (!canvas) return
    if (!overlay) {
      overlay = doc.createElement('div')
      overlay.className = 'nf-ink-layer'
      overlay.setAttribute(HELPER, 'true')
      overlay.setAttribute('contenteditable', 'false')
      overlay.appendChild(doc.createElementNS(SVG_NS, 'svg'))
    }
    if (overlay.parentNode !== canvas) canvas.appendChild(overlay)
    drawBar()
  }

  // Plein écran sans toucher à la note : une feuille d'aide vise le canvas par sa place dans la page
  function setBig(on: boolean): void {
    big = on && !!canvas
    const old = doc.getElementById('nf-ink-big')
    if (old) old.remove()
    if (big && canvas && doc.head) {
      const parts: string[] = []
      for (let el: Element | null = canvas; el && el !== doc.body; el = el.parentElement) {
        const index = el.parentElement ? Array.from(el.parentElement.children).indexOf(el) + 1 : 1
        parts.unshift(el.nodeName.toLowerCase() + ':nth-child(' + index + ')')
      }
      const style = doc.createElement('style')
      style.id = 'nf-ink-big'
      style.setAttribute(HELPER, 'true')
      style.textContent =
        'body > ' +
        parts.join(' > ') +
        '{position:fixed !important;inset:0 !important;width:100% !important;height:100% !important;' +
        'max-width:none !important;margin:0 !important;z-index:2147482000 !important;background:#1e1e1e !important;}'
      doc.head.appendChild(style)
    }
  }

  function start(target: Element): void {
    ensureStyle()
    if (canvas && canvas !== target) stop()
    canvas = target
    canvasIndex = Array.from(doc.querySelectorAll('.canvas')).indexOf(target)
    if (mode !== 'hl') mode = 'pen'
    setChosen([], null)
    attach()
    report()
  }

  function report(): void {
    if (options.onState) options.onState(!!canvas || chosen.length > 0)
  }

  function stop(): void {
    setBig(false)
    const left = canvas
    canvas = null
    report()
    gesture = null
    if (overlay) overlay.remove()
    overlay = null
    if (bar) bar.remove()
    bar = null
    // Dessiné en grand au-delà du bas du canvas : il s'agrandit pour tout montrer
    if (!left || !left.isConnected) return
    const height = (left as HTMLElement).style.height
    options.grow(left)
    if ((left as HTMLElement).style.height !== height) options.onChange()
  }

  function refresh(): void {
    chosen = []
    chosenCanvas = null
    drawChosen()
    gesture = null
    if (!canvas) return
    const again = canvas.isConnected
      ? canvas
      : Array.from(doc.querySelectorAll('.canvas'))[canvasIndex] || null
    if (!again) {
      stop()
      return
    }
    canvas = again
    if (big) setBig(true)
    attach()
  }

  // ---------- Sélection de traits ----------
  let chosenCanvas: Element | null = null

  function setChosen(list: Element[], target: Element | null): void {
    chosen = list
    chosenCanvas = list.length ? target : null
    drawChosen()
    report()
  }

  function chosenBox(): InkBox {
    const boxes = chosen.map((s) => kit.box(dOf(s)))
    const left = Math.min.apply(
      null,
      boxes.map((b) => b.x)
    )
    const top = Math.min.apply(
      null,
      boxes.map((b) => b.y)
    )
    const right = Math.max.apply(
      null,
      boxes.map((b) => b.x + b.w)
    )
    const bottom = Math.max.apply(
      null,
      boxes.map((b) => b.y + b.h)
    )
    return { x: left, y: top, w: right - left, h: bottom - top }
  }

  function drawChosen(): void {
    if (chosenUi) chosenUi.remove()
    chosenUi = null
    if (chosenBar) chosenBar.remove()
    chosenBar = null
    chosen = chosen.filter((s) => s.isConnected)
    const target = chosenCanvas
    if (!chosen.length || !target) return
    ensureStyle()
    const svg = doc.createElementNS(SVG_NS, 'svg') as SVGElement
    svg.setAttribute('class', 'nf-ink-sel')
    svg.setAttribute(HELPER, 'true')
    chosen.forEach((s) => {
      const p = doc.createElementNS(SVG_NS, 'path')
      p.setAttribute('d', dOf(s))
      p.setAttribute('stroke-width', s.classList.contains('ihl') ? '22' : '10')
      svg.appendChild(p)
    })
    target.appendChild(svg)
    chosenUi = svg
    if (gesture) return
    const b = newBar()
    dots(b, null)
    rule(b)
    if (options.onSaveShape) {
      button(
        b,
        'save',
        'Ajouter à Mes formes',
        icon('<path d="M6 4h12v16l-6-4.5L6 20z"/>') + 'Mes formes'
      )
    }
    button(b, 'delete', 'Supprimer (Suppr)', icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'))
    doc.documentElement.appendChild(b)
    chosenBar = b
    const c = target as HTMLElement
    const r = target.getBoundingClientRect()
    const z = c.offsetWidth > 0 && r.width > 0 ? r.width / c.offsetWidth : 1
    const box = chosenBox()
    const w = b.offsetWidth || 260
    const h = b.offsetHeight || 38
    const x = r.left + (box.x + box.w / 2 - (c.scrollLeft || 0)) * z - w / 2
    const above = r.top + box.y * z - h - 12
    const y = above > 6 ? above : r.top + (box.y + box.h) * z + 12
    const vw = view ? view.innerWidth : 1000
    const vh = view ? view.innerHeight : 800
    b.style.left = Math.round(Math.max(6, Math.min(x, vw - w - 6))) + 'px'
    b.style.top = Math.round(Math.max(6, Math.min(y, vh - h - 6))) + 'px'
  }

  function selectIn(target: Element, area: InkBox, additive: boolean): void {
    const inside = strokesOf(target).filter((s) => {
      const b = kit.box(dOf(s))
      return (
        b.x < area.x + area.w && b.x + b.w > area.x && b.y < area.y + area.h && b.y + b.h > area.y
      )
    })
    const kept = additive ? chosen.filter((s) => inside.indexOf(s) === -1) : []
    setChosen(kept.concat(inside), target)
  }

  function setColor(value: string): void {
    options.beforeChange()
    chosen.forEach((s) => {
      COLORS.forEach((c) => {
        if (c[0]) s.classList.remove(c[0])
      })
      if (value) s.classList.add(value)
    })
    options.onChange()
  }

  // Déplacement des traits sélectionnés, par eux-mêmes ou avec des cartes
  let moveStart: string[] = []
  function startMove(target: Element): void {
    moveStart = chosenCanvas === target ? chosen.map(dOf) : []
  }
  function moveBy(dx: number, dy: number): void {
    if (!moveStart.length) return
    chosen.forEach((s, i) => {
      if (moveStart[i] !== undefined) s.setAttribute('d', kit.translate(moveStart[i], dx, dy))
    })
    drawChosen()
  }

  function describe(): Record<string, unknown> {
    const box = chosenBox()
    const pad = 4
    return {
      type: 'ink',
      name: '',
      w: Math.round(box.w + pad * 2),
      h: Math.round(box.h + pad * 2),
      color: '',
      mods: [],
      text: '',
      paths: chosen.map((s) => ({
        d: kit.translate(dOf(s), pad - box.x, pad - box.y),
        color: (COLORS.find((c) => c[0] && s.classList.contains(c[0])) || [''])[0],
        width: s.classList.contains('iw2') ? 'iw2' : s.classList.contains('iw6') ? 'iw6' : '',
        hl: s.classList.contains('ihl')
      }))
    }
  }

  function deleteChosen(): void {
    options.beforeChange()
    chosen.forEach(removeStroke)
    setChosen([], null)
    if (options.hasCards && options.hasCards() && options.deleteCards) options.deleteCards()
    options.onChange()
  }

  // ---------- Gestes ----------
  function stopEvent(e: Event): void {
    e.preventDefault()
    e.stopImmediatePropagation()
  }

  /** Garde la souris jusqu'à la fin du geste, même hors du canvas ou de l'aperçu. */
  function capture(target: Element, e: PointerEvent): void {
    if (!target.setPointerCapture || e.pointerId === undefined) return
    try {
      target.setPointerCapture(e.pointerId)
    } catch (err) {
      console.debug('[Dessin] capture', err)
    }
  }

  function eraseAt(target: Element, p: InkPoint): void {
    const g = gesture
    if (!g || g.kind !== 'erase') return
    if (mode === 'cut') {
      strokesOf(target).forEach((s) => {
        const half = s.classList.contains('ihl') ? 8 : 2
        if (kit.distance(dOf(s), p) > 7 + half + 20) return
        const left = kit.cut(dOf(s), p, 7 + half)
        if (!left) return
        if (!g.removed) options.beforeChange()
        g.removed = true
        if (!left.length) {
          removeStroke(s)
          return
        }
        s.setAttribute('d', left[0])
        let after: Element = s
        left.slice(1).forEach((d) => {
          const rest = s.cloneNode(false) as Element
          rest.setAttribute('d', d)
          const gap = doc.createTextNode('\n    ')
          after.parentNode!.insertBefore(gap, after.nextSibling)
          after.parentNode!.insertBefore(rest, gap.nextSibling)
          after = rest
        })
      })
      return
    }
    for (let hit = strokeAt(target, p, 6); hit; hit = strokeAt(target, p, 6)) {
      if (!g.removed) options.beforeChange()
      g.removed = true
      removeStroke(hit)
    }
  }

  function onBar(act: string): void {
    const i = act.indexOf(':')
    const name = i === -1 ? act : act.slice(0, i)
    const value = i === -1 ? '' : act.slice(i + 1)
    if (name === 'mode') {
      mode = value as InkMode
      setChosen([], null)
    } else if (name === 'color') {
      color = value
      if (mode !== 'hl') mode = 'pen'
    } else if (name === 'width') {
      width = value
      if (mode !== 'pen') mode = 'pen'
    } else if (name === 'straight') {
      straight = !straight
      if (straight) mode = 'pen'
    } else if (name === 'undo') {
      options.undo()
      return
    } else if (name === 'big') setBig(!big)
    else if (name === 'done') {
      stop()
      return
    }
    drawBar()
  }

  function onPointerDown(e: PointerEvent): void {
    if (!options.isEnabled()) {
      // Édition coupée pendant un dessin : la couche ne doit pas bloquer la lecture
      if (canvas) stop()
      return
    }
    const target = e.target as Element | null
    if (!target || !target.closest) return
    if (bar && bar.contains(target)) {
      stopEvent(e)
      const b = target.closest('[data-ink]')
      if (b) onBar(b.getAttribute('data-ink') || '')
      return
    }
    if (chosenBar && chosenBar.contains(target)) {
      stopEvent(e)
      const b = target.closest('[data-ink]')
      const act = b ? b.getAttribute('data-ink') || '' : ''
      if (act === 'delete') deleteChosen()
      else if (act === 'save' && options.onSaveShape) options.onSaveShape(describe())
      else if (act.indexOf('color:') === 0) setColor(act.slice(6))
      return
    }
    if (overlay && canvas && overlay.contains(target)) {
      stopEvent(e)
      if (e.button !== 0) return
      const p = local(canvas, e)
      capture(overlay, e)
      if (mode === 'erase' || mode === 'cut') {
        gesture = { kind: 'erase', canvas, removed: false, last: p }
        eraseAt(canvas, p)
        return
      }
      const line = doc.createElementNS(SVG_NS, 'path')
      line.setAttribute('class', strokeClass())
      overlay.firstElementChild!.appendChild(line)
      gesture = { kind: 'draw', canvas, points: [p], line }
      return
    }
    // Traits déjà dessinés : clic dessus (les cartes passent avant, sauf avec l'outil Sélection)
    const over = canvasOf(target)
    const picking = !!canvas && mode === 'select' && over === canvas
    const free = !!over && !target.closest('[' + HELPER + ']')
    if (over && free && e.button === 0 && (picking || !target.closest('.canvas > .node'))) {
      const p = local(over, e)
      const hit = strokeAt(over, p, REACH - 2)
      if (hit) {
        stopEvent(e)
        const add = e.ctrlKey || e.metaKey || e.shiftKey
        if (add) {
          const same = chosen.filter((s) => s !== hit && chosenCanvas === over)
          setChosen(chosen.indexOf(hit) !== -1 ? same : same.concat([hit]), over)
          return
        }
        if (chosen.indexOf(hit) === -1) {
          setChosen([hit], over)
          if (options.cards) options.cards.clear()
        }
        startMove(over)
        if (options.cards) options.cards.start(over)
        capture(over, e)
        gesture = { kind: 'move', canvas: over, from: p, moved: false }
        return
      }
    }
    const kept = options.inChosenCard && options.inChosenCard(target)
    if (chosen.length && !e.shiftKey && !kept) setChosen([], null)
  }

  function onPointerMove(e: PointerEvent): void {
    const g = gesture
    if (!g) {
      // Au-dessus de la couche de dessin, rien d'autre ne réagit (poignées, barres de cartes)
      if (overlay && overlay.contains(e.target as Node)) e.stopImmediatePropagation()
      return
    }
    stopEvent(e)
    if (g.kind === 'draw') {
      const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []
      ;(all.length ? all : [e]).forEach((ev) => {
        const p = local(g.canvas, ev)
        const last = g.points[g.points.length - 1]
        if (Math.hypot(p.x - last.x, p.y - last.y) >= 1.5) g.points.push(p)
      })
      g.line.setAttribute('d', kit.toPath(g.points))
    } else if (g.kind === 'erase') {
      // Geste rapide : rien n'est sauté entre deux mesures
      const p = local(g.canvas, e)
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - g.last.x, p.y - g.last.y) / 5))
      for (let k = 1; k <= steps; k++) {
        eraseAt(g.canvas, {
          x: g.last.x + ((p.x - g.last.x) * k) / steps,
          y: g.last.y + ((p.y - g.last.y) * k) / steps
        })
      }
      g.last = p
    } else {
      const p = local(g.canvas, e)
      const dx = p.x - g.from.x
      const dy = p.y - g.from.y
      if (!g.moved && Math.hypot(dx, dy) < 3) return
      if (!g.moved) options.beforeChange()
      g.moved = true
      moveBy(dx, dy)
      if (options.cards) options.cards.move(dx, dy)
    }
  }

  function onPointerUp(e: PointerEvent): void {
    const g = gesture
    if (!g) return
    stopEvent(e)
    gesture = null
    if (g.kind === 'erase') {
      if (g.removed) options.onChange()
      return
    }
    if (g.kind === 'move') {
      if (g.moved) {
        options.grow(g.canvas)
        options.onChange()
      }
      drawChosen()
      return
    }
    g.line.remove()
    if (e.type === 'pointercancel') return
    const neat = straight && mode === 'pen' ? kit.straighten(g.points) : null
    if (neat && neat.kind === 'shape') {
      const mods = ['shm-hollow']
      if (width === 'iw6') mods.push('shm-w5')
      else if (width === '') mods.push('shm-w3')
      options.addShape(g.canvas, {
        type: neat.type,
        x: neat.x,
        y: neat.y,
        w: neat.w,
        h: neat.h,
        color,
        mods
      })
      attach()
      return
    }
    options.beforeChange()
    addStroke(g.canvas, neat ? [neat.from, neat.to] : g.points)
    if (!big) options.grow(g.canvas)
    options.onChange()
  }

  function onOther(e: Event): void {
    if (overlay && overlay.contains(e.target as Node)) stopEvent(e)
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && (chosen.length || canvas)) {
      stopEvent(e)
      if (chosen.length) setChosen([], null)
      else if (big) {
        setBig(false)
        drawBar()
      } else stop()
      return
    }
    chosen = chosen.filter((s) => s.isConnected)
    if (!chosen.length) return
    const field = e.target as Element | null
    if (field && field.nodeName === 'INPUT') return
    const ARROWS: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    }
    const arrow = e.ctrlKey || e.metaKey || e.altKey ? undefined : ARROWS[e.key]
    // Avec des cartes, l'éditeur de canvas s'en charge et entraîne les traits
    if (arrow && options.hasCards && options.hasCards()) return
    if (arrow && chosenCanvas) {
      stopEvent(e)
      const step = e.shiftKey ? 10 : 1
      options.beforeChange()
      startMove(chosenCanvas)
      moveBy(arrow[0] * step, arrow[1] * step)
      options.grow(chosenCanvas)
      options.onChange()
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      stopEvent(e)
      deleteChosen()
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) setChosen([], null)
  }

  if (view) {
    view.addEventListener('pointerdown', onPointerDown as EventListener, true)
    view.addEventListener('pointermove', onPointerMove as EventListener, true)
    view.addEventListener('pointerup', onPointerUp as EventListener, true)
    view.addEventListener('pointercancel', onPointerUp as EventListener, true)
    ;['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'].forEach((t) =>
      view.addEventListener(t, onOther, true)
    )
    view.addEventListener('keydown', onKeyDown as EventListener, true)
    view.addEventListener('resize', place)
    view.addEventListener('scroll', place, true)
  }

  return {
    start,
    stop,
    isActive: () => !!canvas,
    refresh,
    selectIn,
    selected: () => chosen.slice(),
    startMove,
    moveBy,
    setMode: (value) => {
      mode = value
      if (canvas) drawBar()
    }
  }
}
