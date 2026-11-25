/**
 * Glisser-déposer des blocs dans l'aperçu : tableaux, blocs de code, listes, citations, figures et blocs du
 * design system (.step, .note, .result, .duo, .nodes, .canvas, .quiz-item, <details>).
 *
 * Au survol d'un bloc, une poignée ⠿ apparaît à sa gauche ; on la tire : une copie du bloc suit le
 * pointeur avec un ressort, une ligne glisse vers l'endroit où le bloc sera
 * posé (avant ou après le bloc visé, à n'importe quel niveau de contenu), et le bloc est déplacé au
 * lâcher. Le code reste lisible : le bloc reprend l'indentation de sa nouvelle place.
 * Une carte lâchée sur le côté d'une autre carte se place à côté d'elle : la rangée est créée au besoin.
 *
 * L'interface (poignée, ligne) est marquée data-injected-preview-helpers (retirée par
 * cleanPreviewDocument). La note n'est modifiée qu'au lâcher (onChange).
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

import type { NoteStyle } from './noteStyle'
import type { Snapping } from './snapping'

export interface BlockDragOptions {
  onChange: () => void
  /** Appelé juste avant de modifier la note (instantané pour l'annulation). */
  beforeChange?: () => void
  isEnabled: () => boolean
  /** Alignement et bordures des blocs sélectionnés ; absent : leurs boutons ne sont pas affichés. */
  style?: NoteStyle
  /** Tailles qui s'accordent aux voisins ; absent : largeur libre, pas d'« Égaliser ». */
  snapping?: Snapping
}

export interface BlockDrag {
  /** Montre où un élément glissé depuis la barre d'insertion serait posé (null : nulle part). */
  previewDrop(
    clientX: number,
    clientY: number,
    block: Element
  ): { target: Element; where: 'before' | 'after' | 'inside' } | null
  clearDrop(): void
  /** Déplace block avant ou après ref, avec l'indentation de ref ; false si impossible. */
  moveBlock(block: Element, ref: Element, where: 'before' | 'after'): boolean
  /** Pose block à côté de target : rangée .duo créée autour, ou .nodes pour deux cartes .node. */
  placeBeside(block: Element, target: Element, where: 'before' | 'after'): boolean
  /** Ajoute block à la fin d'une case de tableau (dépôt sur une case). */
  moveIntoCell(block: Element, cell: Element): boolean
  /** Élément déplaçable qui contient el : une carte d'une grille (.duo, .nodes), sinon le bloc. */
  draggableOf(el: Element | null): Element | null
  /** Bloc qui contient la grille d'une carte (pour déplacer tout le groupe), ou null. */
  groupOf(item: Element): Element | null
  /** Sélection de blocs (clic sur la poignée, Ctrl/Maj+clic pour en ajouter). */
  select(blocks: Element[]): void
  selected(): Element[]
  /** Supprime / duplique les blocs sélectionnés (Suppr, Ctrl+D). */
  deleteSelected(): void
  duplicateSelected(): void
  /** Place les blocs sélectionnés dans leur conteneur ('left', 'center', 'right', '' = pleine largeur). */
  alignSelected(value: string): void
  borderSelected(token: string): void
  /** Donne aux blocs sélectionnés la taille du premier (cartes d'une rangée : la plus grande). */
  equalizeSelected(): void
  /** Largeur d'un bloc ou d'une image, en % de son conteneur ; 100 ou plus : pleine largeur. */
  setWidth(el: Element, percent: number): void
}

export function installBlockDrag(doc: Document, options: BlockDragOptions): BlockDrag {
  const DRAGGABLE =
    'table, pre, blockquote, ul, ol, figure, details, .step, .note, .result, .duo, .nodes, .canvas, ' +
    '.quiz-item'
  // Conteneurs dans lesquels on peut poser un bloc
  const FLOW_PARENT =
    'body, .container, section, article, main, .step, .note, .result, .duo > div, details, .quiz-item, ' +
    'blockquote, .node'
  const HELPER = 'data-injected-preview-helpers'
  const view = doc.defaultView

  function isHelper(el: Element | null): boolean {
    return !!el && !!el.closest && !!el.closest('[' + HELPER + ']')
  }

  // Cartes ou colonnes d'une grille : déplaçables une par une (le groupe garde sa propre poignée)
  const GRID = '.duo, .nodes'
  const ITEM = '.duo > *, .nodes > *'
  const CARD = '.step, .note, .result, .node'

  function itemOf(el: Element | null): Element | null {
    if (!el || !el.closest || isHelper(el)) return null
    const item = el.closest(ITEM)
    if (!item || isHelper(item) || item.closest('.canvas')) return null
    const grid = item.parentElement
    if (!grid || grid.closest('table') || grid.closest('pre')) return null
    return item
  }

  function isItem(el: Element): boolean {
    return !!el.parentElement && el.parentElement.matches(GRID) && !isHelper(el)
  }

  function groupOf(item: Element): Element | null {
    return item.parentElement ? blockOf(item.parentElement) : null
  }

  function draggableOf(el: Element | null): Element | null {
    return itemOf(el) || blockOf(el)
  }

  /** Paragraphe qui ne contient qu'une image ou des icônes : se déplace comme un bloc. */
  function mediaOf(el: Element): Element | null {
    const p = el.closest('p')
    if (!p || !p.parentElement || !p.parentElement.matches(FLOW_PARENT)) return null
    const text = (p.textContent || '').split(String.fromCharCode(8203)).join('')
    if (p.closest('table, pre, .canvas') || text.trim()) return null
    return p.querySelector('img, svg.ico') ? p : null
  }

  function blockOf(el: Element | null): Element | null {
    if (!el || !el.closest || isHelper(el)) return null
    const media = mediaOf(el)
    if (media) return media
    let block = el.closest(DRAGGABLE)
    // Listes dans un tableau, tableau dans une carte de canvas… : le bloc extérieur qui se déplace
    while (block) {
      const parent = block.parentElement
      if (!parent) return null
      if (block.closest('.canvas') && !block.classList.contains('canvas')) {
        block = block.closest('.canvas')
        continue
      }
      if (parent.closest('table') || parent.closest('pre')) {
        block = parent.closest(DRAGGABLE)
        continue
      }
      if (parent.matches(FLOW_PARENT)) return block
      block = parent.closest(DRAGGABLE)
    }
    return null
  }

  // ---------- Déplacement lisible ----------
  function isBlank(n: Node | null): boolean {
    return !!n && n.nodeType === 3 && (n.textContent || '').trim() === ''
  }

  function indentOf(el: Node): string | null {
    const prev = el.previousSibling
    if (!prev || prev.nodeType !== 3) return null
    const data = prev.textContent || ''
    const nl = data.lastIndexOf(String.fromCharCode(10))
    if (nl === -1) return null
    const tail = data.slice(nl + 1)
    return tail.trim() === '' ? tail : null
  }

  function moveBlock(block: Element, ref: Element, where: 'before' | 'after'): boolean {
    if (block === ref || block.contains(ref) || !ref.parentNode) return false
    const parent = ref.parentNode
    if (where === 'after' && ref.nextElementSibling === block) return false
    if (where === 'before' && ref.previousElementSibling === block) return false
    const NL = String.fromCharCode(10)
    // Retire le bloc avec le blanc de mise en page qui le précède
    const prevBlank = block.previousSibling
    if (isBlank(prevBlank) && block.parentNode) block.parentNode.removeChild(prevBlank!)
    block.parentNode && block.parentNode.removeChild(block)
    const indent = indentOf(ref)
    if (where === 'before') {
      parent.insertBefore(block, ref)
      if (indent !== null) parent.insertBefore(doc.createTextNode(NL + indent), ref)
    } else {
      let anchor: Node = ref
      if (indent !== null) {
        const ws = doc.createTextNode(NL + indent)
        parent.insertBefore(ws, ref.nextSibling)
        anchor = ws
      }
      parent.insertBefore(block, anchor.nextSibling)
    }
    return true
  }

  /** Ajoute block à la fin d'une case de tableau ; une case vide (ou un simple <br>) est d'abord vidée. */
  function moveIntoCell(block: Element, cell: Element): boolean {
    if (block === cell || block.contains(cell)) return false
    const prevBlank = block.previousSibling
    if (isBlank(prevBlank) && block.parentNode) block.parentNode.removeChild(prevBlank!)
    if (block.parentNode) block.parentNode.removeChild(block)
    const onlyBlank = Array.prototype.every.call(
      cell.childNodes,
      (n: Node) => isBlank(n) || (n.nodeType === 1 && n.nodeName === 'BR')
    )
    if (onlyBlank) {
      while (cell.firstChild) cell.removeChild(cell.firstChild)
    }
    cell.appendChild(block)
    return true
  }

  /** Pose block à côté de target dans une nouvelle rangée, lisible dans le code. */
  function placeBeside(block: Element, target: Element, where: 'before' | 'after'): boolean {
    if (block === target || block.contains(target) || target.contains(block)) return false
    const parent = target.parentNode
    if (!parent) return false
    const NL = String.fromCharCode(10)
    const indent = indentOf(target) || ''
    const prevBlank = block.previousSibling
    if (isBlank(prevBlank) && block.parentNode) block.parentNode.removeChild(prevBlank!)
    block.parentNode && block.parentNode.removeChild(block)
    const grid = doc.createElement('div')
    grid.className = block.matches('.node') && target.matches('.node') ? 'nodes' : 'duo'
    parent.insertBefore(grid, target)
    const first = where === 'before' ? block : target
    const second = where === 'before' ? target : block
    grid.appendChild(doc.createTextNode(NL + indent + '  '))
    grid.appendChild(first)
    grid.appendChild(doc.createTextNode(NL + indent + '  '))
    grid.appendChild(second)
    grid.appendChild(doc.createTextNode(NL + indent))
    return true
  }

  /** Une rangée .duo vidée de ses cartes disparaît ; sa dernière carte reprend toute la largeur. */
  function dissolveGrid(grid: Element | null): void {
    if (!grid || !grid.parentNode || !grid.matches('.duo')) return
    const items = Array.from(grid.children).filter((c) => !isHelper(c))
    if (items.length === 0) removeWithSpace(grid)
    else if (items.length === 1 && items[0].matches(CARD)) {
      grid.parentNode.replaceChild(items[0], grid)
    }
  }

  // ---------- Interface (jamais enregistrée) ----------
  let grip: HTMLElement | null = null
  let line: HTMLElement | null = null
  let source: HTMLElement | null = null
  let hovered: Element | null = null
  // Poignée du groupe (grille entière) quand on survole une carte de la grille
  let grip2: HTMLElement | null = null
  // Poignée de taille des cartes d'une rangée .nodes (coin bas-droit) et geste en cours
  let sizeGrip: HTMLElement | null = null
  let sizing: null | {
    el: HTMLElement
    // 'card' : largeur et hauteur d'une carte en rangée ; 'width' : largeur d'un bloc ou d'une image
    kind: 'card' | 'width'
    // Sens du geste : 1 bord droit, -1 bord gauche (bloc placé à la fin), 2 bloc centré
    factor: number
    parent: number
    startX: number
    startY: number
    w: number
    h: number
    zoom: number
    moved: boolean
  } = null
  let hoveredGroup: Element | null = null
  // Poignée de largeur d'un bloc (milieu de son bord) ou d'une image, et étiquette de la taille
  let widthGrip: HTMLElement | null = null
  let widthFor: HTMLElement | null = null
  let sizeLabel: HTMLElement | null = null
  let sizeGuide: HTMLElement | null = null
  const RESIZABLE =
    'table, pre, blockquote, figure, details, .step, .note, .result, .quiz-item, .figure'
  const SNAP = 6

  interface DragState {
    block: Element
    target: Element | null
    // 'inside' : dans une case de tableau (le bloc y est ajouté à la fin)
    where: 'before' | 'after' | 'inside'
    // Sens de la ligne de dépôt : entre deux cartes d'une grille (x) ou entre deux blocs (y)
    axis: 'x' | 'y'
    // Dépôt sur le côté d'une carte hors grille : une rangée sera créée autour des deux
    side: boolean
    started: boolean
    // Ctrl / Maj au moment de saisir la poignée : un simple clic ajoute le bloc à la sélection
    additive: boolean
    startX: number
    startY: number
    // Point de saisie dans le bloc, pour que le fantôme reste « attrapé » au même endroit
    grabX: number
    grabY: number
    clientX: number
    clientY: number
    // Position affichée du fantôme (suit la position voulue avec un ressort)
    x: number
    y: number
    ghost: HTMLElement | null
    raf: number
  }
  let drag: DragState | null = null

  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-block-drag-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-block-drag-style'
    style.setAttribute(HELPER, 'true')
    style.textContent = [
      '.nf-bd-grip{position:absolute;z-index:6;width:18px;height:24px;border-radius:5px;',
      'display:flex;align-items:center;justify-content:center;font:14px/1 "Segoe UI",sans-serif;',
      'color:#a1a1aa;background:#202024;border:1px solid rgba(255,255,255,0.12);cursor:grab;user-select:none;',
      'opacity:0;pointer-events:none;transform:scale(0.85);',
      'transition:opacity .12s ease, transform .12s ease, color .12s ease, border-color .12s ease;}',
      '.nf-bd-grip.nf-on{opacity:1;pointer-events:auto;transform:scale(1);}',
      '.nf-bd-grip:hover{color:#fff;border-color:#38bdf8;transform:scale(1.08);}',
      '.nf-bd-group{color:#71717a;}',
      '.nf-bd-size{position:absolute;z-index:6;width:14px;height:14px;border-radius:4px;box-sizing:border-box;',
      'background:#38bdf8;border:2px solid #1e1e1e;cursor:nwse-resize;opacity:0;pointer-events:none;',
      'transition:opacity .12s ease, transform .12s ease;}',
      '.nf-bd-size.nf-on{opacity:1;pointer-events:auto;}',
      '.nf-bd-size:hover{transform:scale(1.2);}',
      '.nf-bd-width{position:absolute;z-index:6;width:8px;height:34px;margin:-17px 0 0 -4px;border-radius:5px;',
      'box-sizing:border-box;background:#38bdf8;border:2px solid #1e1e1e;cursor:ew-resize;opacity:0;pointer-events:none;',
      'transition:opacity .12s ease;}',
      '.nf-bd-width.nf-on{opacity:.75;pointer-events:auto;}',
      '.nf-bd-width.nf-on:hover{opacity:1;}',
      '.nf-bd-width::before{content:"";position:absolute;inset:-6px -5px;}',
      '.nf-bd-label{position:absolute;z-index:7;padding:2px 7px;border-radius:6px;background:#202024;color:#e4e4e7;',
      'border:1px solid rgba(255,255,255,.14);font:11px/16px "Segoe UI",sans-serif;pointer-events:none;white-space:nowrap;}',
      '.nf-bd-label.nf-hit{border-color:#f472b6;color:#f9a8d4;}',
      '.nf-bd-guide{position:absolute;z-index:6;width:0;border-left:1.5px dashed #f472b6;pointer-events:none;}',
      '.nf-bd-line{position:absolute;z-index:6;height:3px;margin-top:-1.5px;border-radius:2px;',
      'background:#38bdf8;box-shadow:0 0 0 3px rgba(56,189,248,0.18),0 0 12px rgba(56,189,248,0.5);',
      'pointer-events:none;opacity:0;',
      'transition:top .14s cubic-bezier(.2,.8,.2,1), left .14s cubic-bezier(.2,.8,.2,1), ',
      'width .14s cubic-bezier(.2,.8,.2,1), opacity .1s ease;}',
      '.nf-bd-line.nf-on{opacity:1;}',
      '.nf-bd-line.nf-cell{margin-top:0;border-radius:4px;background:rgba(56,189,248,0.14);',
      'outline:2px solid #38bdf8;outline-offset:-2px;}',
      '.nf-bd-source{position:absolute;z-index:5;pointer-events:none;display:none;border-radius:8px;',
      'outline:2px dashed rgba(56,189,248,0.55);outline-offset:3px;background:rgba(24,24,27,0.55);}',
      '.nf-bd-ghost{position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0;',
      'box-sizing:border-box;border-radius:10px;background:#1e1e1e;opacity:0.94;overflow:hidden;',
      'max-height:280px;box-shadow:0 22px 50px rgba(0,0,0,0.55),0 0 0 1px rgba(56,189,248,0.45);',
      'will-change:transform;transform-origin:var(--grab-x,50%) var(--grab-y,20px);}',
      '.nf-bd-ghost > *{margin-top:0 !important;margin-bottom:0 !important;}',
      '.nf-bd-ghost::after{content:"";position:absolute;left:0;right:0;bottom:0;height:40px;',
      'background:linear-gradient(transparent,#1e1e1e);}',
      '.nf-bd-ghost.nf-short::after{display:none;}',
      '.nf-bd-sel-layer{position:absolute;left:0;top:0;width:0;height:0;z-index:5;}',
      '.nf-bd-picked{position:absolute;pointer-events:none;border-radius:8px;outline:2px solid #38bdf8;',
      'outline-offset:3px;background:rgba(56,189,248,0.07);}',
      '.nf-bd-bar{position:absolute;transform:translateX(-100%);display:flex;align-items:center;gap:2px;',
      'padding:3px;border-radius:8px;background:#202024;border:1px solid rgba(255,255,255,0.14);',
      'box-shadow:0 8px 22px rgba(0,0,0,0.45);font:12px "Segoe UI",sans-serif;white-space:nowrap;}',
      '.nf-bd-bar span{color:#a1a1aa;padding:3px 8px;}',
      '.nf-bd-bar button{all:unset;padding:3px 9px;border-radius:5px;cursor:pointer;color:#e4e4e7;}',
      '.nf-bd-bar button:hover{background:rgba(56,189,248,0.18);color:#fff;}',
      '.nf-bd-bar button.nf-danger:hover{background:rgba(239,68,68,0.22);}',
      '.nf-bd-bar .nf-ns-row{flex-wrap:nowrap;}',
      '.nf-bd-bar .nf-ns-gap{padding:0;}',
      '.nf-bd-bar .nf-ns-row button{box-sizing:border-box;width:26px;height:24px;padding:0;display:grid;',
      'place-items:center;}',
      '.nf-bd-bar .nf-ns-row button.nf-on{background:rgba(56,189,248,.18);color:#38bdf8;}',
      '.nf-bd-border{position:absolute;right:0;bottom:calc(100% + 4px);padding:4px;border-radius:8px;',
      'background:#202024;border:1px solid rgba(255,255,255,0.14);box-shadow:0 8px 22px rgba(0,0,0,0.45);}',
      '.nf-bd-border.nf-below{bottom:auto;top:calc(100% + 4px);}'
    ].join('')
    doc.head.appendChild(style)
  }

  function helperDiv(cls: string): HTMLElement {
    const el = doc.createElement('div')
    el.className = cls
    el.setAttribute(HELPER, 'true')
    el.setAttribute('contenteditable', 'false')
    return el
  }

  function ensureUi(): void {
    ensureStyle()
    if (!grip) {
      grip = helperDiv('nf-bd-grip')
      grip.title = 'Glisser pour déplacer · clic pour sélectionner (Ctrl+clic : plusieurs)'
      grip.textContent = '⠿'
      sizeGrip = helperDiv('nf-bd-size')
      sizeGrip.title = 'Taille de la carte (largeur et hauteur)'
      widthGrip = helperDiv('nf-bd-width')
      widthGrip.title = 'Largeur (Alt : sans accroche ; double-clic : pleine largeur)'
      grip2 = helperDiv('nf-bd-grip nf-bd-group')
      grip2.title = 'Glisser pour déplacer tout le groupe'
      grip2.textContent = '⠿'
      line = helperDiv('nf-bd-line')
      source = helperDiv('nf-bd-source')
    }
    // Remis en place si le contenu du <body> a été remplacé (annulation…)
    // Rattachés à <html> et non au <body> : l'aperçu zoome le <body> (zoom CSS), ce qui décalerait
    // tout élément placé en coordonnées d'écran
    const root = doc.documentElement
    if (root && grip.parentNode !== root) {
      root.appendChild(grip)
      root.appendChild(grip2!)
      root.appendChild(sizeGrip!)
      root.appendChild(widthGrip!)
      root.appendChild(line!)
      root.appendChild(source!)
    }
  }

  function pageRect(el: Element): { left: number; top: number; width: number; height: number } {
    const r = el.getBoundingClientRect()
    const sx = view ? view.scrollX : 0
    const sy = view ? view.scrollY : 0
    return { left: r.left + sx, top: r.top + sy, width: r.width, height: r.height }
  }

  function placeGrip(g: HTMLElement, el: Element, inside: boolean): void {
    const r = pageRect(el)
    const left = inside || r.left - 26 < 2 ? r.left + 4 : r.left - 26
    g.style.left = left + 'px'
    g.style.top = r.top + (inside ? 4 : 2) + 'px'
    g.classList.add('nf-on')
  }

  /** Bloc ou image dont on règle la largeur : pas une carte de grille, une case ou un bloc d'un canvas. */
  function canResize(el: Element): boolean {
    if (!options.snapping || isHelper(el) || el.closest('.canvas, svg')) return false
    if (el.nodeName === 'IMG') return !el.closest('a.nf-credit')
    return (
      el.matches(RESIZABLE) &&
      !isItem(el) &&
      !(el.parentElement && el.parentElement.closest('table, pre'))
    )
  }

  /** Conteneur qui donne la largeur de référence (100 %). */
  function frameOf(el: Element): HTMLElement | null {
    let p = el.parentElement
    if (el.nodeName === 'IMG') {
      while (
        p &&
        p !== doc.body &&
        view &&
        view.getComputedStyle(p).display.indexOf('inline') === 0
      ) {
        p = p.parentElement
      }
    }
    return p
  }

  /** Largeur intérieure du conteneur, en pixels CSS. */
  function innerWidth(frame: HTMLElement): number {
    const s = view ? view.getComputedStyle(frame) : null
    const pad = s ? (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0) : 0
    return Math.max(0, frame.clientWidth - pad)
  }

  function showWidthGrip(el: Element | null): void {
    if (!widthGrip) return
    if (!el || !canResize(el)) {
      widthGrip.classList.remove('nf-on')
      widthFor = null
      return
    }
    widthFor = el as HTMLElement
    const r = pageRect(el)
    // Bloc placé à la fin : c'est son bord gauche qui bouge
    widthGrip.style.left = (el.classList.contains('al-right') ? r.left : r.left + r.width) + 'px'
    widthGrip.style.top = r.top + r.height / 2 + 'px'
    widthGrip.classList.add('nf-on')
  }

  function setWidth(el: Element, percent: number): void {
    const h = el as HTMLElement
    if (percent >= 99) {
      h.style.removeProperty('width')
      if (h.nodeName === 'IMG') h.style.removeProperty('height')
      if (h.getAttribute('style') === '') h.removeAttribute('style')
      return
    }
    // Tiers et sixièmes : deux décimales, sinon un nombre rond
    const rounded = Math.round(percent)
    const exact = Math.abs(percent - rounded) < 0.02 ? rounded : Math.round(percent * 100) / 100
    h.style.width = exact + '%'
    // Une hauteur fixée déformerait l'image
    if (h.nodeName === 'IMG') h.style.height = 'auto'
  }

  /** Voisins dont la largeur peut servir de modèle (mêmes conteneur et sorte). */
  function peersOf(el: HTMLElement): HTMLElement[] {
    const frame = frameOf(el)
    if (!frame) return []
    const list =
      el.nodeName === 'IMG'
        ? Array.from((mainContainer() || doc.body).querySelectorAll('img'))
        : Array.from(frame.children)
    return (list as HTMLElement[]).filter((c) => c !== el && !isHelper(c) && c.offsetWidth > 0)
  }

  function showLabel(el: HTMLElement, text: string, hit: boolean, guideAt: number | null): void {
    const root = doc.documentElement
    if (!sizeLabel) sizeLabel = helperDiv('nf-bd-label')
    if (!sizeGuide) sizeGuide = helperDiv('nf-bd-guide')
    const r = pageRect(el)
    sizeLabel.textContent = text
    sizeLabel.classList.toggle('nf-hit', hit)
    sizeLabel.style.left = r.left + r.width / 2 - 24 + 'px'
    sizeLabel.style.top = r.top + r.height + 6 + 'px'
    if (sizeLabel.parentNode !== root) root.appendChild(sizeLabel)
    if (guideAt === null) {
      sizeGuide.remove()
      return
    }
    sizeGuide.style.left = guideAt + 'px'
    sizeGuide.style.top = r.top - 60 + 'px'
    sizeGuide.style.height = r.height + 120 + 'px'
    if (sizeGuide.parentNode !== root) root.appendChild(sizeGuide)
  }

  function hideLabel(): void {
    if (sizeLabel) sizeLabel.remove()
    if (sizeGuide) sizeGuide.remove()
  }

  /** Geste de largeur : % du conteneur, accroché aux fractions simples et aux voisins. */
  function resizeWidth(dx: number, free: boolean): void {
    const s = sizing!
    let px = Math.max(60, Math.min(s.parent, s.w + dx * s.factor))
    let hit = false
    let peer = false
    if (options.snapping && !free) {
      const peers = peersOf(s.el).map((p) => p.offsetWidth)
      const fractions = [25, 100 / 3, 50, 200 / 3, 75, 100].map((f) => (f * s.parent) / 100)
      const found = options.snapping.length(px, peers.concat(fractions), SNAP / s.zoom)
      hit = found.hit
      peer = peers.indexOf(found.value) !== -1
      px = found.value
    }
    // Sans accroche : un nombre rond ; accroché : la valeur exacte (un tiers, la largeur d'un voisin)
    const raw = (px / s.parent) * 100
    const percent = hit ? raw : Math.round(raw)
    setWidth(s.el, percent)
    const r = pageRect(s.el)
    const edge = s.factor < 0 ? r.left : r.left + r.width
    showLabel(
      s.el,
      percent >= 99 ? 'Pleine largeur' : Math.round(percent) + ' %',
      hit,
      peer ? edge : null
    )
    showWidthGrip(s.el)
  }

  /** Carte d'une rangée : accrochée aux tailles des autres cartes, ou à la place qui reste. */
  function cardSize(
    s: { el: HTMLElement; zoom: number },
    w: number,
    h: number
  ): {
    w: number
    h: number
    hit: boolean
  } {
    if (!options.snapping || !s.el.parentElement) return { w, h, hit: false }
    const row = s.el.parentElement
    const cards = Array.from(row.children).filter(
      (c) => c !== s.el && !isHelper(c)
    ) as HTMLElement[]
    const line = cards.filter((c) => Math.abs(c.offsetTop - s.el.offsetTop) < 4)
    const gap = view ? parseFloat(view.getComputedStyle(row).columnGap) || 0 : 0
    const rest = innerWidth(row) - line.reduce((sum, c) => sum + c.offsetWidth + gap, 0)
    const widths = cards.map((c) => c.offsetWidth).concat(rest > 140 ? [rest] : [])
    const fw = options.snapping.length(w, widths, SNAP / s.zoom)
    const fh = options.snapping.length(
      h,
      cards.map((c) => c.offsetHeight),
      SNAP / s.zoom
    )
    return { w: fw.value, h: fh.value, hit: fw.hit || fh.hit }
  }

  function equalizeSelected(): void {
    const list = inDocOrder(picked.filter((b) => b.isConnected)) as HTMLElement[]
    if (list.length < 2) return
    if (options.beforeChange) options.beforeChange()
    const cards = list.filter((b) => b.matches('.nodes > .node'))
    if (cards.length > 1) {
      const w = Math.max.apply(
        null,
        cards.map((c) => c.offsetWidth)
      )
      const h = Math.max.apply(
        null,
        cards.map((c) => c.offsetHeight)
      )
      cards.forEach((c) => {
        c.style.flex = '0 0 auto'
        c.style.width = Math.round(w) + 'px'
        c.style.minHeight = Math.round(h) + 'px'
      })
    }
    const blocks = list.filter((b) => canResize(b))
    if (blocks.length > 1) {
      const first = blocks[0]
      const frame = frameOf(first)
      const total = frame ? innerWidth(frame) : 0
      const percent = total ? (first.offsetWidth / total) * 100 : 100
      blocks.forEach((b) => setWidth(b, percent))
    }
    drawPicked()
    hideGrip()
    options.onChange()
  }

  function showGrip(block: Element): void {
    ensureUi()
    hovered = block
    showWidthGrip(block)
    const item = isItem(block)
    // Carte d'une grille : sa poignée dans son coin, atteignable sans quitter la carte (à gauche, on
    // survolerait la carte voisine ou le fond de la grille)
    placeGrip(grip!, block, item)
    hoveredGroup = item ? groupOf(block) : null
    if (hoveredGroup && grip2) placeGrip(grip2, hoveredGroup, false)
    else if (grip2) grip2.classList.remove('nf-on')
    // Carte d'une rangée .nodes : poignée de taille dans son coin bas-droit
    if (sizeGrip) {
      if (item && block.matches('.nodes > .node')) {
        const r = pageRect(block)
        sizeGrip.style.left = r.left + r.width - 9 + 'px'
        sizeGrip.style.top = r.top + r.height - 9 + 'px'
        sizeGrip.classList.add('nf-on')
      } else {
        sizeGrip.classList.remove('nf-on')
      }
    }
  }

  function hideGrip(): void {
    hovered = null
    hoveredGroup = null
    if (grip) grip.classList.remove('nf-on')
    if (grip2) grip2.classList.remove('nf-on')
    if (sizeGrip) sizeGrip.classList.remove('nf-on')
    showWidthGrip(null)
  }

  // Pendant le glisser : rien n'est posé sur la note elle-même (une sauvegarde à ce moment
  // l'enregistrerait), seulement des éléments d'interface
  function setLock(on: boolean): void {
    let lock = doc.getElementById('nf-bd-lock')
    if (on && !lock && doc.head) {
      lock = doc.createElement('style')
      lock.id = 'nf-bd-lock'
      lock.setAttribute(HELPER, 'true')
      lock.textContent = '*{user-select:none !important;cursor:grabbing !important;}'
      doc.head.appendChild(lock)
    } else if (!on && lock) {
      lock.remove()
    }
  }

  function showSource(block: Element | null): void {
    if (!source) return
    if (!block) {
      source.style.display = 'none'
      return
    }
    const r = pageRect(block)
    source.style.left = r.left + 'px'
    source.style.top = r.top + 'px'
    source.style.width = r.width + 'px'
    source.style.height = r.height + 'px'
    source.style.display = 'block'
  }

  function makeGhost(block: Element, d: DragState): HTMLElement {
    const r = block.getBoundingClientRect()
    const ghost = helperDiv('nf-bd-ghost')
    const clone = block.cloneNode(true) as Element
    // Copie d'affichage seulement : pas d'id en double, pas d'interface, rien d'éditable
    clone.removeAttribute('id')
    const inner = clone.querySelectorAll('[id], [' + HELPER + ']')
    for (let i = 0; i < inner.length; i++) {
      if (inner[i].hasAttribute(HELPER)) inner[i].remove()
      else inner[i].removeAttribute('id')
    }
    // Contenus lourds ou actifs (vidéo, page intégrée, script) : remplacés par un cadre vide, sinon la
    // copie les rechargerait pendant le geste
    const heavy = clone.querySelectorAll('iframe, video, audio, object, embed, script')
    for (let i = 0; i < heavy.length; i++) {
      const el = heavy[i]
      if (el.nodeName === 'SCRIPT') {
        el.remove()
        continue
      }
      const box = doc.createElement('div')
      box.style.cssText =
        'height:120px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px dashed rgba(255,255,255,0.2);'
      el.replaceWith(box)
    }
    ghost.appendChild(clone)
    ghost.style.width = r.width + 'px'
    if (r.height <= 280) ghost.classList.add('nf-short')
    ghost.style.setProperty('--grab-x', d.grabX + 'px')
    ghost.style.setProperty('--grab-y', Math.min(d.grabY, 280) + 'px')
    doc.documentElement.appendChild(ghost)
    return ghost
  }

  function placeGhost(d: DragState, rotate: number, scale: number): void {
    if (!d.ghost) return
    d.ghost.style.transform =
      'translate3d(' + d.x + 'px,' + d.y + 'px,0) rotate(' + rotate + 'deg) scale(' + scale + ')'
  }

  /** Conteneur principal de la note : sert à garder la cible dans le contenu (pas dans les marges). */
  function mainContainer(): Element | null {
    return doc.querySelector('.container') || doc.body
  }

  /** Bloc visé sous le pointeur et côté (avant / après selon la moitié survolée). */
  function dropTargetAt(
    clientX: number,
    clientY: number,
    block: Element
  ): {
    target: Element
    where: 'before' | 'after' | 'inside'
    axis: 'x' | 'y'
    side?: boolean
  } | null {
    // Bloc lâché sur une case de tableau : il entre dans la case (liste, paragraphe, carte…)
    const overCell = doc.elementFromPoint(clientX, clientY)
    const cell = overCell && overCell.closest ? overCell.closest('td, th') : null
    if (
      cell &&
      !isHelper(cell) &&
      !block.contains(cell) &&
      !block.matches('table, .canvas, .duo, .nodes') &&
      !block.querySelector('table') &&
      !cell.closest('pre')
    ) {
      return { target: cell, where: 'inside', axis: 'y' }
    }
    // Carte d'une grille : posée avant / après une autre carte, selon la moitié horizontale
    if (isItem(block)) {
      const under = doc.elementFromPoint(clientX, clientY)
      let other = itemOf(under)
      if (!other && under && under.matches(GRID) && !isHelper(under)) {
        // Dans l'espace entre deux cartes : la plus proche
        let bestDist = Infinity
        Array.from(under.children).forEach((c) => {
          if (c === block || isHelper(c)) return
          const r = c.getBoundingClientRect()
          const dx = clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0
          const dy = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0
          const dist = Math.hypot(dx, dy)
          if (dist < bestDist) {
            bestDist = dist
            other = c
          }
        })
      }
      if (other && other !== block && !block.contains(other)) {
        const r = other.getBoundingClientRect()
        const gridRect = other.parentElement!.getBoundingClientRect()
        // Grille d'une seule colonne (fenêtre étroite) : dessus / dessous
        const oneColumn = r.width > gridRect.width * 0.8
        if (oneColumn) {
          return {
            target: other,
            where: clientY < r.top + r.height / 2 ? 'before' : 'after',
            axis: 'y'
          }
        }
        return {
          target: other,
          where: clientX < r.left + r.width / 2 ? 'before' : 'after',
          axis: 'x'
        }
      }
    }
    // Carte lâchée sur le côté d'une carte : à côté d'elle. Le quart gauche ou droit, hors du haut et du
    // bas de la carte visée, qui gardent le dépôt avant / après
    if (block.matches(CARD)) {
      const under = doc.elementFromPoint(clientX, clientY)
      const card = under ? draggableOf(under) : null
      if (card && card !== block && !block.contains(card) && card.matches(CARD)) {
        const r = card.getBoundingClientRect()
        if (isItem(card)) {
          return {
            target: card,
            where: clientX < r.left + r.width / 2 ? 'before' : 'after',
            axis: 'x'
          }
        }
        const middle = clientY > r.top + r.height * 0.2 && clientY < r.bottom - r.height * 0.2
        if (middle && clientX < r.left + r.width * 0.25) {
          return { target: card, where: 'before', axis: 'x', side: true }
        }
        if (middle && clientX > r.right - r.width * 0.25) {
          return { target: card, where: 'after', axis: 'x', side: true }
        }
      }
    }
    // Dans les marges : on vise comme si le pointeur était dans le contenu (largeur de dépôt)
    const main = mainContainer()
    let x = clientX
    if (main && main !== doc.body) {
      const mr = main.getBoundingClientRect()
      x = Math.max(mr.left + 12, Math.min(mr.right - 12, clientX))
    }
    const vh = view ? view.innerHeight : 0
    const y = vh ? Math.max(1, Math.min(vh - 2, clientY)) : clientY
    const el = doc.elementFromPoint(x, y)
    if (!el || isHelper(el)) return null
    if (block.contains(el)) return null
    // Remonte jusqu'à un enfant direct d'un conteneur de contenu
    let target: Element | null = el
    while (target && target.parentElement) {
      const parent: Element = target.parentElement
      if (parent.matches(FLOW_PARENT) && !parent.closest('table') && !parent.closest('pre')) break
      target = parent
    }
    if (!target || !target.parentElement || target === doc.body || target === main) {
      // Dans le vide d'un conteneur : enfant le plus proche verticalement
      const container = el.matches(FLOW_PARENT) ? el : main
      if (!container) return null
      let best: Element | null = null
      let bestDist = Infinity
      Array.from(container.children).forEach((c) => {
        if (isHelper(c) || c === block) return
        const r = c.getBoundingClientRect()
        if (!r.height) return
        const dist = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
        if (dist < bestDist) {
          bestDist = dist
          best = c
        }
      })
      if (!best) return null
      target = best
    }
    if (!target || target === block || block.contains(target)) return null
    const r = target.getBoundingClientRect()
    return { target, where: y < r.top + r.height / 2 ? 'before' : 'after', axis: 'y' }
  }

  function showLine(
    target: Element | null,
    where: 'before' | 'after' | 'inside',
    axis: 'x' | 'y'
  ): void {
    if (!line) return
    line.classList.remove('nf-cell')
    if (!target) {
      line.classList.remove('nf-on')
      return
    }
    const r = pageRect(target)
    if (where === 'inside') {
      // Case de tableau visée : encadrée
      line.style.left = r.left + 'px'
      line.style.top = r.top + 'px'
      line.style.width = r.width + 'px'
      line.style.height = r.height + 'px'
      line.classList.add('nf-cell', 'nf-on')
      return
    }
    if (axis === 'x') {
      // Ligne verticale entre deux cartes
      line.style.top = r.top + 'px'
      line.style.height = r.height + 'px'
      line.style.width = '3px'
      line.style.left = (where === 'before' ? r.left - 9 : r.left + r.width + 6) + 'px'
    } else {
      line.style.height = '3px'
      line.style.left = r.left + 'px'
      line.style.width = Math.max(40, r.width) + 'px'
      line.style.top = (where === 'before' ? r.top - 7 : r.top + r.height + 7) + 'px'
    }
    line.classList.add('nf-on')
  }

  function updateTarget(d: DragState): void {
    const found = dropTargetAt(d.clientX, d.clientY, d.block)
    // Poser le bloc à sa propre place ne change rien : pas de ligne
    const same =
      found &&
      !found.side &&
      ((found.where === 'after' && found.target.nextElementSibling === d.block) ||
        (found.where === 'before' && found.target.previousElementSibling === d.block))
    d.target = found && !same ? found.target : null
    d.where = found ? found.where : 'after'
    d.axis = found ? found.axis : 'y'
    d.side = !!(found && found.side)
    showLine(d.target, d.where, d.axis)
  }

  // Boucle d'animation : ressort du fantôme et défilement automatique près des bords
  function tick(): void {
    const d = drag
    if (!d || !d.started) return
    const tx = d.clientX - d.grabX
    const ty = d.clientY - d.grabY
    const dx = tx - d.x
    d.x += dx * 0.3
    d.y += (ty - d.y) * 0.3
    const rotate = Math.max(-4, Math.min(4, dx * 0.08))
    placeGhost(d, rotate, 1.02)
    if (view) {
      const edge = 70
      const vh = view.innerHeight
      let speed = 0
      if (d.clientY < edge) speed = -Math.ceil((edge - d.clientY) / 4)
      else if (d.clientY > vh - edge) speed = Math.ceil((d.clientY - (vh - edge)) / 4)
      if (speed) {
        view.scrollBy(0, Math.max(-22, Math.min(22, speed)))
        updateTarget(d)
        showSource(d.block)
      }
    }
    d.raf = view ? view.requestAnimationFrame(tick) : 0
  }

  function startVisual(d: DragState): void {
    d.started = true
    if (grip) grip.classList.remove('nf-on')
    if (grip2) grip2.classList.remove('nf-on')
    setLock(true)
    showSource(d.block)
    d.ghost = makeGhost(d.block, d)
    d.x = d.clientX - d.grabX
    d.y = d.clientY - d.grabY
    placeGhost(d, 0, 1)
    if (view) d.raf = view.requestAnimationFrame(tick)
  }

  function onPointerMove(e: PointerEvent): void {
    if (sizing) {
      e.preventDefault()
      const s = sizing
      const dx = (e.clientX - s.startX) / s.zoom
      const dy = (e.clientY - s.startY) / s.zoom
      if (Math.abs(dx) + Math.abs(dy) > 2) s.moved = true
      if (!s.moved) return
      if (s.kind === 'width') {
        resizeWidth(dx, e.altKey)
        return
      }
      // Taille propre à la carte : la rangée (flex) la respecte
      s.el.style.flex = '0 0 auto'
      const size = e.altKey
        ? { w: s.w + dx, h: s.h + dy, hit: false }
        : cardSize(s, s.w + dx, s.h + dy)
      s.el.style.width = Math.max(140, Math.round(size.w)) + 'px'
      s.el.style.minHeight = Math.max(60, Math.round(size.h)) + 'px'
      showGrip(s.el)
      showLabel(s.el, Math.round(size.w) + ' × ' + Math.round(size.h), size.hit, null)
      return
    }
    if (drag) {
      e.preventDefault()
      const d = drag
      d.clientX = e.clientX
      d.clientY = e.clientY
      if (!d.started) {
        if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) < 4) return
        startVisual(d)
      }
      updateTarget(d)
      return
    }
    if (!options.isEnabled()) return
    const target = e.target as Element | null
    if (!target || !target.closest) return
    if (
      (grip && target === grip) ||
      (grip2 && target === grip2) ||
      (sizeGrip && target === sizeGrip) ||
      (widthGrip && target === widthGrip)
    )
      return
    // Image : poignée de largeur (elle se déplace avec son paragraphe)
    if (target.nodeName === 'IMG' && canResize(target)) {
      ensureUi()
      if (widthFor !== target) {
        hideGrip()
        const own = blockOf(target)
        if (own && own.nodeName === 'P') showGrip(own)
        showWidthGrip(target)
      }
      return
    }
    const block = draggableOf(target)
    if (block) {
      // Fond de la grille entre une carte et les poignées : la carte reste la cible
      if (hovered && block === hoveredGroup) return
      if (block !== hovered) showGrip(block)
      return
    }
    if (hovered) {
      const r = (hoveredGroup || hovered).getBoundingClientRect()
      const inside =
        e.clientX >= r.left - 34 &&
        e.clientX <= r.right + 12 &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom
      if (!inside || !hovered.isConnected) hideGrip()
    } else if (widthFor) {
      const r = widthFor.getBoundingClientRect()
      const near =
        widthFor.isConnected &&
        e.clientX >= r.left - 12 &&
        e.clientX <= r.right + 12 &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom
      if (!near) showWidthGrip(null)
    }
  }

  // ---------- Sélection de blocs (clic sur la poignée ; Ctrl/Maj+clic pour en ajouter) ----------
  let picked: Element[] = []
  let selLayer: HTMLElement | null = null
  // Réglages de bordure ouverts sous la barre d'actions
  let borderOpen = false

  function inDocOrder(list: Element[]): Element[] {
    return list.slice().sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))
  }

  function drawPicked(): void {
    picked = picked.filter((b) => b.isConnected)
    ensureUi()
    if (!selLayer) {
      selLayer = helperDiv('nf-bd-sel-layer')
    }
    if (selLayer.parentNode !== doc.documentElement) doc.documentElement.appendChild(selLayer)
    while (selLayer.firstChild) selLayer.removeChild(selLayer.firstChild)
    if (!picked.length) {
      borderOpen = false
      return
    }
    picked.forEach((b) => {
      const r = pageRect(b)
      const box = doc.createElement('div')
      box.className = 'nf-bd-picked'
      box.style.left = r.left + 'px'
      box.style.top = r.top + 'px'
      box.style.width = r.width + 'px'
      box.style.height = r.height + 'px'
      selLayer!.appendChild(box)
    })
    // Barre d'actions au-dessus du premier bloc sélectionné
    const first = pageRect(inDocOrder(picked)[0])
    const bar = doc.createElement('div')
    bar.className = 'nf-bd-bar'
    const count = doc.createElement('span')
    count.textContent = picked.length > 1 ? picked.length + ' blocs' : '1 bloc'
    bar.appendChild(count)
    if (options.style) {
      const style = options.style
      bar.appendChild(style.alignRow('block', () => style.blockAlignOf(picked), alignSelected))
    }
    const actions: Array<[string, string, string]> = [
      ...(options.snapping && picked.length > 1
        ? ([['equalize', 'Égaliser', 'même taille']] as Array<[string, string, string]>)
        : []),
      ['duplicate', 'Dupliquer', 'Ctrl+D'],
      ['delete', 'Supprimer', 'Suppr']
    ]
    actions.forEach(([act, label, key]) => {
      const b = doc.createElement('button')
      b.setAttribute('type', 'button')
      b.setAttribute('data-act', act)
      b.textContent = label
      b.title = label + ' (' + key + ')'
      if (act === 'delete') b.className = 'nf-danger'
      bar.appendChild(b)
    })
    if (options.style) {
      const style = options.style
      const b = doc.createElement('button')
      b.setAttribute('type', 'button')
      b.setAttribute('data-act', 'border')
      b.textContent = 'Bordure'
      b.title = 'Bordure des blocs sélectionnés'
      bar.insertBefore(b, bar.querySelector('[data-act="duplicate"]'))
      if (borderOpen) {
        const p = doc.createElement('div')
        // Au-dessus de la barre, pour voir le bloc changer ; dessous s'il n'y a pas la place
        const top = inDocOrder(picked)[0].getBoundingClientRect().top
        p.className = 'nf-bd-border' + (top < 150 ? ' nf-below' : '')
        p.appendChild(style.borderPanel(() => style.borderOf(picked[0] || null), borderSelected))
        bar.appendChild(p)
      }
    }
    // Bloc étroit (aligné) : la barre reste dans la page, à gauche comme à droite
    bar.style.left = Math.max(first.left + first.width - 4, 420) + 'px'
    bar.style.top = Math.max(0, first.top - 34) + 'px'
    selLayer.appendChild(bar)
  }

  function setPicked(list: Element[]): void {
    picked = list
    drawPicked()
  }

  function pick(block: Element, additive: boolean): void {
    if (!additive) {
      setPicked(picked.length === 1 && picked[0] === block ? [] : [block])
      return
    }
    // Un bloc et ce qu'il contient ne sont jamais sélectionnés ensemble
    const has = picked.indexOf(block) !== -1
    const rest = picked.filter((b) => b !== block && !b.contains(block) && !block.contains(b))
    setPicked(has ? rest : rest.concat([block]))
  }

  function removeWithSpace(el: Element): void {
    const prev = el.previousSibling
    if (isBlank(prev) && prev!.parentNode) prev!.parentNode.removeChild(prev!)
    el.remove()
  }

  function deletePicked(): void {
    if (!picked.length) return
    if (options.beforeChange) options.beforeChange()
    inDocOrder(picked).forEach(removeWithSpace)
    setPicked([])
    hideGrip()
    options.onChange()
  }

  function duplicatePicked(): void {
    if (!picked.length) return
    if (options.beforeChange) options.beforeChange()
    const copies: Element[] = []
    inDocOrder(picked).forEach((b) => {
      const copy = b.cloneNode(true) as Element
      copy.removeAttribute('id')
      moveBlock(copy, b, 'after')
      copies.push(copy)
    })
    setPicked(copies)
    options.onChange()
  }

  /** Canvas sans largeur : il prendrait toute la page, la place ne se verrait pas. */
  function fitCanvas(canvas: HTMLElement): void {
    if (canvas.style.width) return
    let right = 0
    Array.from(canvas.children).forEach((c) => {
      const n = c as HTMLElement
      if (n.classList.contains('node')) right = Math.max(right, n.offsetLeft + n.offsetWidth)
    })
    if (right) canvas.style.width = Math.max(280, Math.round(right + 24)) + 'px'
  }

  function alignSelected(value: string): void {
    if (!options.style || !picked.length) return
    if (options.beforeChange) options.beforeChange()
    const changed = options.style.setBlockAlign(picked, value)
    changed.forEach((el) => {
      if (el.matches('.canvas.al-left, .canvas.al-center, .canvas.al-right')) {
        fitCanvas(el as HTMLElement)
      }
    })
    drawPicked()
    hideGrip()
    if (changed.length) options.onChange()
  }

  function borderSelected(token: string): void {
    if (!options.style || !picked.length) return
    if (options.beforeChange) options.beforeChange()
    const changed = options.style.setBorder(picked, token)
    drawPicked()
    if (changed.length) options.onChange()
  }

  function onPointerDown(e: PointerEvent): void {
    if (!grip || !options.isEnabled()) return
    const target = e.target as Element | null
    // Barre d'actions de la sélection
    const action = target && target.closest ? target.closest('.nf-bd-bar [data-act]') : null
    if (action) {
      const act = action.getAttribute('data-act')
      e.preventDefault()
      e.stopPropagation()
      if (act === 'delete') deletePicked()
      else if (act === 'equalize') equalizeSelected()
      else if (act === 'border') {
        borderOpen = !borderOpen
        drawPicked()
      } else duplicatePicked()
      return
    }
    if (widthGrip && e.target === widthGrip && widthFor && widthFor.isConnected) {
      e.preventDefault()
      e.stopPropagation()
      const el = widthFor
      const frame = frameOf(el)
      const total = frame ? innerWidth(frame) : 0
      if (!frame || total <= 0) return
      const r = el.getBoundingClientRect()
      if (options.beforeChange) options.beforeChange()
      sizing = {
        el,
        kind: 'width',
        factor: el.classList.contains('al-center') ? 2 : el.classList.contains('al-right') ? -1 : 1,
        parent: total,
        startX: e.clientX,
        startY: e.clientY,
        w: el.offsetWidth,
        h: el.offsetHeight,
        zoom: el.offsetWidth > 0 && r.width > 0 ? r.width / el.offsetWidth : 1,
        moved: false
      }
      setLock(true)
      return
    }
    if (sizeGrip && e.target === sizeGrip && hovered && hovered.isConnected) {
      e.preventDefault()
      e.stopPropagation()
      const el = hovered as HTMLElement
      const r = el.getBoundingClientRect()
      if (options.beforeChange) options.beforeChange()
      sizing = {
        el,
        kind: 'card',
        factor: 1,
        parent: 0,
        startX: e.clientX,
        startY: e.clientY,
        w: el.offsetWidth,
        h: el.offsetHeight,
        zoom: el.offsetWidth > 0 && r.width > 0 ? r.width / el.offsetWidth : 1,
        moved: false
      }
      setLock(true)
      return
    }
    const block = e.target === grip ? hovered : grip2 && e.target === grip2 ? hoveredGroup : null
    if (!block) {
      // Clic ailleurs : la sélection de blocs disparaît
      if (picked.length && !(target && selLayer && selLayer.contains(target))) setPicked([])
      return
    }
    if (!block.isConnected) {
      hideGrip()
      return
    }
    e.preventDefault()
    e.stopPropagation()
    const r = block.getBoundingClientRect()
    drag = {
      block,
      target: null,
      where: 'after',
      axis: 'y',
      side: false,
      started: false,
      additive: e.ctrlKey || e.metaKey || e.shiftKey,
      startX: e.clientX,
      startY: e.clientY,
      grabX: Math.max(8, Math.min(r.width - 8, e.clientX - r.left)),
      grabY: Math.max(8, e.clientY - r.top),
      clientX: e.clientX,
      clientY: e.clientY,
      x: 0,
      y: 0,
      ghost: null,
      raf: 0
    }
  }

  /** Le fantôme rejoint la place finale du bloc (ou sa place d'origine), puis disparaît. */
  function land(d: DragState): void {
    const ghost = d.ghost
    if (!ghost) return
    const r = d.block.getBoundingClientRect()
    ghost.style.transition =
      'transform .2s cubic-bezier(.2,.8,.2,1), opacity .2s ease, box-shadow .2s ease'
    ghost.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0) rotate(0deg) scale(1)'
    ghost.style.opacity = '0'
    ghost.style.boxShadow = 'none'
    setTimeout(() => ghost.remove(), 220)
  }

  /** Blocs déplacés par le geste : toute la sélection si le bloc tiré en fait partie. */
  function movingBlocks(d: DragState): Element[] {
    return picked.length > 1 && picked.indexOf(d.block) !== -1 ? inDocOrder(picked) : [d.block]
  }

  function endDrag(apply: boolean): void {
    if (!drag) return
    const d = drag
    drag = null
    if (view && d.raf) view.cancelAnimationFrame(d.raf)
    setLock(false)
    showSource(null)
    showLine(null, 'after', 'y')
    hideGrip()
    if (!d.started) {
      // Simple clic sur la poignée : sélection
      if (apply) pick(d.block, d.additive)
      return
    }
    const blocks = movingBlocks(d)
    const target = d.target
    const valid =
      apply &&
      !!target &&
      target.isConnected &&
      blocks.every((b) => b.isConnected && b !== target && !b.contains(target))
    if (valid) {
      if (options.beforeChange) options.beforeChange()
      let ref: Element = target!
      let where = d.where
      let moved = false
      let beside = d.side
      if (where === 'inside') {
        blocks.forEach((b) => {
          if (moveIntoCell(b, target!)) moved = true
        })
        if (moved) options.onChange()
        land(d)
        if (picked.length) drawPicked()
        return
      }
      blocks.forEach((b) => {
        const oldGrid = isItem(b) ? b.parentElement : null
        const at = where === 'before' ? 'before' : 'after'
        if (beside ? placeBeside(b, ref, at) : moveBlock(b, ref, at)) moved = true
        beside = false
        if (oldGrid !== b.parentElement) dissolveGrid(oldGrid)
        ref = b
        where = 'after'
      })
      if (moved) options.onChange()
    }
    land(d)
    if (picked.length) drawPicked()
  }

  if (view) {
    view.addEventListener('pointermove', onPointerMove as EventListener, true)
    view.addEventListener('pointerdown', onPointerDown as EventListener, true)
    const endSizing = (): void => {
      if (!sizing) return
      const s = sizing
      sizing = null
      setLock(false)
      hideLabel()
      if (picked.length) drawPicked()
      if (s.moved) options.onChange()
    }
    view.addEventListener(
      'dblclick',
      (e) => {
        if (!widthGrip || e.target !== widthGrip || !widthFor || !options.isEnabled()) return
        e.preventDefault()
        e.stopPropagation()
        if (options.beforeChange) options.beforeChange()
        setWidth(widthFor, 100)
        showWidthGrip(widthFor)
        options.onChange()
      },
      true
    )
    view.addEventListener(
      'pointerup',
      () => {
        endSizing()
        endDrag(true)
      },
      true
    )
    view.addEventListener(
      'pointercancel',
      () => {
        endSizing()
        endDrag(false)
      },
      true
    )
    view.addEventListener('blur', () => endDrag(false))
    view.addEventListener(
      'keydown',
      (e: Event) => {
        const k = e as KeyboardEvent
        if (drag && k.key === 'Escape') {
          e.preventDefault()
          e.stopImmediatePropagation()
          endDrag(false)
          return
        }
        // Blocs disparus entre-temps (annulation…) : oubliés, la touche reste au texte
        picked = picked.filter((b) => b.isConnected)
        if (!picked.length || drag) return
        if (k.key === 'Delete' || k.key === 'Backspace') {
          e.preventDefault()
          e.stopImmediatePropagation()
          deletePicked()
        } else if ((k.ctrlKey || k.metaKey) && (k.key === 'd' || k.key === 'D')) {
          e.preventDefault()
          e.stopImmediatePropagation()
          duplicatePicked()
        } else if (k.key === 'Escape') {
          e.preventDefault()
          e.stopImmediatePropagation()
          setPicked([])
        } else if (k.key.length === 1 && !k.ctrlKey && !k.metaKey) {
          // Une frappe de texte reprend la main normalement
          setPicked([])
        }
      },
      true
    )
    view.addEventListener('scroll', () => {
      if (drag) return
      if (hovered && hovered.isConnected) showGrip(hovered)
      else hideGrip()
    })
    view.addEventListener('resize', () => {
      if (picked.length) drawPicked()
    })
    doc.addEventListener('input', () => {
      if (picked.length) drawPicked()
    })
  }

  function previewDrop(
    clientX: number,
    clientY: number,
    block: Element
  ): { target: Element; where: 'before' | 'after' | 'inside' } | null {
    ensureUi()
    const found = dropTargetAt(clientX, clientY, block)
    if (!found) {
      showLine(null, 'after', 'y')
      return null
    }
    // À côté d'une carte : un élément neuf se pose avant ou après, sans créer de rangée
    const axis = found.side ? 'y' : found.axis
    showLine(found.target, found.where, axis)
    return { target: found.target, where: found.where }
  }

  return {
    previewDrop,
    clearDrop: () => showLine(null, 'after', 'y'),
    moveBlock,
    placeBeside,
    moveIntoCell,
    draggableOf,
    groupOf,
    select: (blocks: Element[]) => setPicked(blocks.slice()),
    selected: () => picked.slice(),
    deleteSelected: deletePicked,
    duplicateSelected: duplicatePicked,
    alignSelected,
    borderSelected,
    equalizeSelected,
    setWidth
  }
}
