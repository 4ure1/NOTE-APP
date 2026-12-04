/**
 * Outils de l'aperçu pour les tableaux et les cartes :
 * - sélection de cases : glisser d'une case à une autre (rectangle), Ctrl+clic pour ajouter / retirer ;
 *   Suppr vide les cases sélectionnées ;
 * - clic droit sur une case : fond de la case (ou des cases sélectionnées), insérer / supprimer une
 *   ligne ou une colonne, diviser une case ou une colonne en deux, fusionner des cases, vider ;
 *   les colonnes tiennent compte des cases fusionnées (colspan / rowspan) ;
 * - clic droit sur une carte (.node, .step) : couleur de la carte ;
 * - clic droit sur une case, une carte, une liste ou une image : alignement et bordure (noteStyle.ts) ;
 * - Tab / Maj+Tab : case suivante / précédente, Tab dans la dernière case ajoute une ligne.
 *
 * Les fonds sont des classes du thème (bg-red…), les couleurs de carte aussi (.node.red, .step.purple).
 * L'interface (repères de sélection, menu) est marquée data-injected-preview-helpers.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

import type { NoteStyle } from './noteStyle'

export interface TableToolsOptions {
  onChange: () => void
  beforeChange?: () => void
  isEnabled: () => boolean
  /** Alignement et bordures du menu ; absent : pas affichés. */
  style?: NoteStyle
  /** Tailles et couleurs des icônes (clic droit) ; absent : pas de menu d'icône. */
  icons?: {
    sizes: Array<{ id: string; label: string }>
    colors: Array<{ id: string; label: string; hex: string }>
  }
  /** « Ajouter une icône… » d'une case ou d'une carte ; absent : pas affiché. */
  onAddIcon?: (target: Element, x: number, y: number) => void
  /** « Créer un graphique depuis ce tableau… » ; absent : pas affiché. */
  onCreateChart?: (table: Element) => void
}

export interface TableTools {
  /** Cases du rectangle entre deux cases d'un même tableau. */
  cellsBetween(a: Element, b: Element): Element[]
  setBackground(cells: Element[], color: string): void
  insertRow(cell: Element, where: 'above' | 'below'): Element | null
  insertColumn(cell: Element, where: 'left' | 'right'): void
  deleteRow(cell: Element): void
  deleteColumn(cell: Element): void
  /** Coupe la case en deux côte à côte ; les cases des autres lignes s'élargissent pour rester alignées. */
  splitCell(cell: Element): Element | null
  /** Coupe en deux toutes les cases de la colonne (une nouvelle colonne à droite de la case). */
  splitColumn(cell: Element): void
  /** Les cases forment-elles un rectangle (au moins deux cases) qu'on peut fusionner ? */
  canMerge(cells: Element[]): boolean
  /** Fusionne un rectangle de cases dans la première (colspan / rowspan), contenus mis à la suite. */
  mergeCells(cells: Element[]): Element | null
  /** Case atteinte par Tab (une ligne est ajoutée après la dernière case) ou Maj+Tab ; null : aucune. */
  cellAfterTab(cell: Element, backwards: boolean): Element | null
  /** Couleur d'une carte (.node : red…brown, '' = gris ; .step : purple, orange, green, red, '' = bleu). */
  setCardColor(card: Element, color: string): void
  /**
   * Forme des puces ou des numéros d'une liste (classe .ls-* du thème ; '' = forme par défaut). Une forme
   * numérotée change un <ul> en <ol> et inversement : renvoie la liste (nouvel élément si la balise change).
   */
  setListStyle(list: Element, style: string): Element
  /** Couleur des puces / numéros d'une liste (classe .mk-* du thème ; '' = couleur du texte). */
  setListMarkerColor(list: Element, color: string): void
  /** Cases actuellement sélectionnées. */
  selection(): Element[]
}

export function installTableTools(doc: Document, options: TableToolsOptions): TableTools {
  const HELPER = 'data-injected-preview-helpers'
  const BG = ['red', 'orange', 'yellow', 'green', 'purple', 'teal', 'blue', 'brown', 'gray']
  const SWATCH: Record<string, string> = {
    red: '#ef4444',
    orange: '#e0823d',
    yellow: '#d4b13a',
    green: '#57ab5a',
    purple: '#a371f7',
    teal: '#3fb9a8',
    blue: '#4a8fe7',
    brown: '#a08065',
    gray: '#8b949e'
  }
  const NODE_COLORS = ['red', 'orange', 'yellow', 'green', 'purple', 'teal', 'blue', 'brown']
  const STEP_COLORS = ['purple', 'orange', 'green', 'red']
  // Formes de liste : [classe, libellé, numérotée ?]
  const LIST_STYLES: Array<[string, string, boolean]> = [
    ['disc', '•  Puce pleine', false],
    ['circle', '◦  Puce creuse', false],
    ['square', '▪  Carré', false],
    ['none', '    Sans puce', false],
    ['decimal', '1.  Chiffres', true],
    ['lower-alpha', 'a.  Lettres minuscules', true],
    ['upper-alpha', 'A.  Lettres majuscules', true],
    ['lower-roman', 'i.  Chiffres romains', true],
    ['upper-roman', 'I.  Romains majuscules', true]
  ]
  const view = doc.defaultView
  const NL = String.fromCharCode(10)

  // Distance (px) jusqu'aux boutons + / − où le tableau reste considéré comme survolé
  const EDGE_REACH = 44

  /** Point dans le tableau élargi vers la droite et le bas (là où sont ses boutons + / −). */
  function nearTableEdge(
    x: number,
    y: number,
    r: { left: number; top: number; right: number; bottom: number },
    reach: number
  ): boolean {
    return x >= r.left && x <= r.right + reach && y >= r.top && y <= r.bottom + reach
  }

  const before = (): void => {
    if (options.beforeChange) options.beforeChange()
  }

  // ---------- Modèle ----------
  function rowsOf(table: Element): Element[] {
    return Array.from(table.querySelectorAll('tr')).filter((tr) => tr.closest('table') === table)
  }

  function cellsOf(tr: Element): Element[] {
    return Array.from(tr.children).filter((c) => c.nodeName === 'TD' || c.nodeName === 'TH')
  }

  function spanOf(c: Element, name: string): number {
    const n = parseInt(c.getAttribute(name) || '1', 10)
    return n > 1 ? n : 1
  }

  function setSpan(c: Element, name: string, n: number): void {
    if (n > 1) c.setAttribute(name, String(n))
    else c.removeAttribute(name)
  }

  /** Lignes fusionnées verticalement : insérer / supprimer une ligne n'est pas proposé. */
  function hasRowSpans(table: Element): boolean {
    return rowsOf(table).some((tr) => cellsOf(tr).some((c) => spanOf(c, 'rowspan') > 1))
  }

  /** Grille du tableau : grid[ligne][colonne] = case qui occupe cet emplacement (fusions comprises). */
  interface Grid {
    rows: Element[]
    grid: Element[][]
    at: Map<Element, { row: number; col: number }>
  }

  function gridOf(table: Element): Grid {
    const rows = rowsOf(table)
    const grid: Element[][] = rows.map(() => [])
    const at = new Map<Element, { row: number; col: number }>()
    rows.forEach((tr, r) => {
      let c = 0
      cellsOf(tr).forEach((cell) => {
        while (grid[r][c]) c++
        at.set(cell, { row: r, col: c })
        const cs = spanOf(cell, 'colspan')
        const rs = spanOf(cell, 'rowspan')
        for (let i = 0; i < rs && r + i < rows.length; i++) {
          for (let j = 0; j < cs; j++) grid[r + i][c + j] = cell
        }
        c += cs
      })
    })
    return { rows, grid, at }
  }

  function byPosition(g: Grid): (x: Element, y: Element) => number {
    return (x, y) => {
      const px = g.at.get(x)!
      const py = g.at.get(y)!
      return px.row - py.row || px.col - py.col
    }
  }

  function position(cell: Element): { table: Element; row: number; col: number } | null {
    const table = cell.closest('table')
    if (!table) return null
    const p = gridOf(table).at.get(cell)
    return p ? { table, row: p.row, col: p.col } : null
  }

  function cellsBetween(a: Element, b: Element): Element[] {
    const table = a.closest('table')
    if (!table || b.closest('table') !== table) return [a]
    const g = gridOf(table)
    const pa = g.at.get(a)
    const pb = g.at.get(b)
    if (!pa || !pb) return [a]
    const r0 = Math.min(pa.row, pb.row)
    const r1 = Math.max(pa.row + spanOf(a, 'rowspan'), pb.row + spanOf(b, 'rowspan')) - 1
    const c0 = Math.min(pa.col, pb.col)
    const c1 = Math.max(pa.col + spanOf(a, 'colspan'), pb.col + spanOf(b, 'colspan')) - 1
    const out: Element[] = []
    for (let r = r0; r <= r1 && r < g.grid.length; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = g.grid[r][c]
        if (cell && out.indexOf(cell) === -1) out.push(cell)
      }
    }
    return out.sort(byPosition(g))
  }

  function cleanClass(el: Element): void {
    if (el.getAttribute('class') === '') el.removeAttribute('class')
  }

  function setBackground(cells: Element[], color: string): void {
    cells.forEach((c) => {
      BG.forEach((b) => c.classList.remove('bg-' + b))
      if (color && BG.indexOf(color) !== -1) c.classList.add('bg-' + color)
      cleanClass(c)
    })
  }

  function setListStyle(list: Element, style: string): Element {
    const entry = LIST_STYLES.find((s) => s[0] === style)
    let target = list
    if (entry) {
      // Forme numérotée sur une liste à puces (ou l'inverse) : la balise suit
      const wanted = entry[2] ? 'OL' : 'UL'
      if (list.nodeName !== wanted && list.parentNode) {
        const replacement = doc.createElement(wanted.toLowerCase())
        Array.from(list.attributes).forEach((a) => replacement.setAttribute(a.name, a.value))
        while (list.firstChild) replacement.appendChild(list.firstChild)
        list.parentNode.replaceChild(replacement, list)
        target = replacement
      }
    }
    LIST_STYLES.forEach((s) => target.classList.remove('ls-' + s[0]))
    // La forme par défaut de la balise n'a pas besoin de classe
    const isDefault = !entry || (target.nodeName === 'UL' ? style === 'disc' : style === 'decimal')
    if (entry && !isDefault) target.classList.add('ls-' + style)
    cleanClass(target)
    return target
  }

  function setListMarkerColor(list: Element, color: string): void {
    BG.forEach((b) => list.classList.remove('mk-' + b))
    if (color && BG.indexOf(color) !== -1) list.classList.add('mk-' + color)
    cleanClass(list)
  }

  function currentListStyle(list: Element): string {
    const found = LIST_STYLES.find((s) => list.classList.contains('ls-' + s[0]))
    if (found) return found[0]
    return list.nodeName === 'OL' ? 'decimal' : 'disc'
  }

  function setCardColor(card: Element, color: string): void {
    const list = card.classList.contains('node') ? NODE_COLORS : STEP_COLORS
    list.forEach((c) => card.classList.remove(c))
    if (color && list.indexOf(color) !== -1) card.classList.add(color)
  }

  function indentOf(el: Node): string | null {
    const prev = el.previousSibling
    if (!prev || prev.nodeType !== 3) return null
    const data = prev.textContent || ''
    const nl = data.lastIndexOf(NL)
    if (nl === -1) return null
    const tail = data.slice(nl + 1)
    return tail.trim() === '' ? tail : null
  }

  function insertRow(cell: Element, where: 'above' | 'below'): Element | null {
    const tr = cell.parentElement
    if (!tr || !tr.parentNode) return null
    const tr2 = doc.createElement('tr')
    // Une nouvelle ligne de corps : <td>, sauf si toute la ligne de référence est en <th> et sous <thead>
    const inHead = tr.parentElement && tr.parentElement.nodeName === 'THEAD'
    cellsOf(tr).forEach((c) => {
      const tag = inHead ? 'th' : c.nodeName === 'TH' && where === 'above' ? 'th' : 'td'
      const n = doc.createElement(tag)
      const colspan = c.getAttribute('colspan')
      if (colspan) n.setAttribute('colspan', colspan)
      tr2.appendChild(n)
    })
    const parent = tr.parentNode
    const indent = indentOf(tr)
    if (where === 'above') {
      parent.insertBefore(tr2, tr)
      if (indent !== null) parent.insertBefore(doc.createTextNode(NL + indent), tr)
    } else {
      let anchor: Node = tr
      if (indent !== null) {
        const ws = doc.createTextNode(NL + indent)
        parent.insertBefore(ws, tr.nextSibling)
        anchor = ws
      }
      parent.insertBefore(tr2, anchor.nextSibling)
    }
    return tr2
  }

  function newCellLike(ref: Element | undefined): Element {
    return doc.createElement(ref && ref.nodeName === 'TH' ? 'th' : 'td')
  }

  /** Nouvelle colonne à l'indice k de la grille ; une case fusionnée qui la traverse s'élargit. */
  function insertColumnAt(table: Element, k: number): void {
    const g = gridOf(table)
    const done: Element[] = []
    g.rows.forEach((tr, r) => {
      const x = g.grid[r][k]
      const prev = k > 0 ? g.grid[r][k - 1] : undefined
      if (x && x === prev) {
        // Case fusionnée de part et d'autre : elle couvre aussi la nouvelle colonne
        if (done.indexOf(x) === -1) {
          done.push(x)
          setSpan(x, 'colspan', spanOf(x, 'colspan') + 1)
        }
        return
      }
      if (x) {
        if (done.indexOf(x) !== -1) return
        done.push(x)
        const n = newCellLike(x)
        setSpan(n, 'rowspan', spanOf(x, 'rowspan'))
        x.parentNode!.insertBefore(n, x)
        return
      }
      // Bout de ligne : la nouvelle case va après la dernière (une seule fois pour une fusion verticale)
      if (prev && (done.indexOf(prev) !== -1 || g.at.get(prev)!.row !== r)) return
      const n = newCellLike(prev || cellsOf(tr)[0])
      if (prev) {
        done.push(prev)
        setSpan(n, 'rowspan', spanOf(prev, 'rowspan'))
        tr.insertBefore(n, prev.nextSibling)
      } else {
        tr.appendChild(n)
      }
    })
  }

  function insertColumn(cell: Element, where: 'left' | 'right'): void {
    const p = position(cell)
    if (!p) return
    insertColumnAt(p.table, where === 'left' ? p.col : p.col + spanOf(cell, 'colspan'))
  }

  function splitColumn(cell: Element): void {
    insertColumn(cell, 'right')
  }

  function splitCell(cell: Element): Element | null {
    const p = position(cell)
    if (!p) return null
    const cs = spanOf(cell, 'colspan')
    const n = newCellLike(cell)
    setSpan(n, 'rowspan', spanOf(cell, 'rowspan'))
    if (cs > 1) {
      // Case déjà fusionnée : elle rend une de ses colonnes
      setSpan(cell, 'colspan', cs - 1)
    } else {
      // Les cases des autres lignes dans la même colonne s'élargissent pour garder l'alignement
      const g = gridOf(p.table)
      const done: Element[] = [cell]
      g.grid.forEach((row) => {
        const x = row[p.col]
        if (!x || done.indexOf(x) !== -1) return
        done.push(x)
        setSpan(x, 'colspan', spanOf(x, 'colspan') + 1)
      })
    }
    cell.parentNode!.insertBefore(n, cell.nextSibling)
    return n
  }

  /** Rectangle de la grille couvert par les cases ; null si elles ne sont pas dans un même tableau. */
  function boundsOf(
    g: Grid,
    cells: Element[]
  ): { r0: number; c0: number; r1: number; c1: number } | null {
    let r0 = Infinity
    let c0 = Infinity
    let r1 = -1
    let c1 = -1
    for (const c of cells) {
      const p = g.at.get(c)
      if (!p) return null
      r0 = Math.min(r0, p.row)
      c0 = Math.min(c0, p.col)
      r1 = Math.max(r1, p.row + spanOf(c, 'rowspan') - 1)
      c1 = Math.max(c1, p.col + spanOf(c, 'colspan') - 1)
    }
    return { r0, c0, r1, c1 }
  }

  function canMerge(cells: Element[]): boolean {
    if (cells.length < 2) return false
    const table = cells[0].closest('table')
    if (!table) return false
    const g = gridOf(table)
    const b = boundsOf(g, cells)
    if (!b) return false
    // Chaque emplacement du rectangle appartient à une case choisie : pas de trou, rien qui dépasse
    for (let r = b.r0; r <= b.r1; r++) {
      for (let c = b.c0; c <= b.c1; c++) {
        const x = g.grid[r] ? g.grid[r][c] : undefined
        if (!x || cells.indexOf(x) === -1) return false
      }
    }
    return true
  }

  function isBlankCell(c: Element): boolean {
    return (c.textContent || '').trim() === '' && !c.querySelector('img, svg, table, input')
  }

  function mergeCells(cells: Element[]): Element | null {
    if (!canMerge(cells)) return null
    const g = gridOf(cells[0].closest('table')!)
    const b = boundsOf(g, cells)!
    const ordered = cells.slice().sort(byPosition(g))
    const first = ordered[0]
    const emptyRows: Element[] = []
    ordered.slice(1).forEach((c) => {
      if (!isBlankCell(c)) {
        if (isBlankCell(first)) {
          while (first.firstChild) first.removeChild(first.firstChild)
        } else {
          first.appendChild(doc.createElement('br'))
        }
        while (c.firstChild) first.appendChild(c.firstChild)
      }
      const tr = c.parentElement
      removeWithSpace(c)
      if (tr && tr !== first.parentElement && !cellsOf(tr).length && emptyRows.indexOf(tr) === -1) {
        emptyRows.push(tr)
      }
    })
    setSpan(first, 'colspan', b.c1 - b.c0 + 1)
    // Lignes vidées par la fusion : retirées, la hauteur fusionnée diminue d'autant
    setSpan(first, 'rowspan', b.r1 - b.r0 + 1 - emptyRows.length)
    emptyRows.forEach((tr) => removeWithSpace(tr))
    return first
  }

  function removeWithSpace(el: Element): void {
    const prev = el.previousSibling
    if (prev && prev.nodeType === 3 && (prev.textContent || '').trim() === '') prev.remove()
    el.remove()
  }

  function deleteRow(cell: Element): void {
    const p = position(cell)
    const tr = cell.parentElement
    if (!p || !tr) return
    if (rowsOf(p.table).length <= 1) {
      removeWithSpace(p.table)
      return
    }
    const group = tr.parentElement
    removeWithSpace(tr)
    if (group && group !== p.table && !group.querySelector('tr')) removeWithSpace(group)
  }

  function deleteColumn(cell: Element): void {
    const p = position(cell)
    if (!p) return
    const g = gridOf(p.table)
    const width = g.grid.reduce((w, row) => Math.max(w, row.length), 0)
    if (width <= 1) {
      removeWithSpace(p.table)
      return
    }
    const done: Element[] = []
    g.grid.forEach((row) => {
      const x = row[p.col]
      if (!x || done.indexOf(x) !== -1) return
      done.push(x)
      // Case fusionnée : elle perd une colonne au lieu de disparaître
      const cs = spanOf(x, 'colspan')
      if (cs > 1) setSpan(x, 'colspan', cs - 1)
      else removeWithSpace(x)
    })
  }

  // ---------- Sélection de cases (repères d'interface) ----------
  let selected: Element[] = []
  let anchor: Element | null = null
  let selecting = false
  let layer: HTMLElement | null = null
  let menu: HTMLElement | null = null
  let hoveredTable: Element | null = null
  let resizeState: {
    mode: 'col' | 'row'
    table: HTMLElement
    colIndex: number
    rowEl: HTMLElement | null
    startX: number
    startY: number
    startColWidths: number[]
    startTableWidth: number
    startRowHeight: number
    changed: boolean
  } | null = null

  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-table-tools-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-table-tools-style'
    style.setAttribute(HELPER, 'true')
    style.textContent = [
      '.nf-tt-layer{position:absolute;left:0;top:0;width:0;height:0;z-index:4;pointer-events:none;}',
      '.nf-tt-sel{position:absolute;background:rgba(56,189,248,0.16);',
      'box-shadow:inset 0 0 0 1.5px rgba(56,189,248,0.8);border-radius:3px;}',
      '.nf-tt-edge{position:absolute;display:flex;gap:2px;pointer-events:auto;z-index:5;}',
      '.nf-tt-edge-btn{width:18px;height:18px;border:1px solid rgba(255,255,255,0.18);border-radius:4px;',
      'background:rgba(24,24,27,0.92);color:#e4e4e7;font:600 12px/1 "Segoe UI",system-ui,sans-serif;',
      'cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;opacity:.82;}',
      '.nf-tt-edge-btn:hover{opacity:1;border-color:#38bdf8;color:#38bdf8;}',
      '.nf-tt-edge-btn:disabled{opacity:.3;cursor:default;}',
      '.nf-ctx{position:fixed;z-index:2147483600;min-width:230px;padding:5px;border-radius:10px;',
      'background:rgba(24,24,27,0.98);border:1px solid rgba(255,255,255,0.1);',
      'box-shadow:0 18px 44px rgba(0,0,0,0.55);font:13px "Segoe UI",system-ui,sans-serif;color:#e4e4e7;',
      'user-select:none;animation:nfCtxIn .08s ease-out;}',
      '@keyframes nfCtxIn{from{opacity:0;transform:translateY(-3px);}to{opacity:1;transform:none;}}',
      '.nf-ctx-title{padding:6px 9px 4px;font-size:11px;color:#a1a1aa;text-transform:uppercase;letter-spacing:.4px;}',
      '.nf-ctx-swatches{display:flex;flex-wrap:wrap;gap:6px;padding:4px 9px 8px;}',
      '.nf-ctx-swatch{width:20px;height:20px;border-radius:6px;cursor:pointer;box-sizing:border-box;',
      'border:2px solid transparent;transition:transform .1s ease;}',
      '.nf-ctx-swatch:hover{transform:scale(1.15);border-color:#fff;}',
      '.nf-ctx-swatch.nf-none{background:linear-gradient(135deg,transparent 45%,#ef4444 45%,#ef4444 55%,transparent 55%),#2a2a2e;',
      'border-color:rgba(255,255,255,0.2);}',
      '.nf-ctx-swatch.nf-current{border-color:#38bdf8;}',
      '.nf-ctx-item{padding:6px 9px;border-radius:6px;cursor:pointer;}',
      '.nf-ctx-item:hover{background:rgba(56,189,248,0.14);}',
      '.nf-ctx-item.nf-danger:hover{background:rgba(239,68,68,0.18);}',
      '.nf-ctx-item.nf-off{opacity:.4;pointer-events:none;}',
      '.nf-ctx-item.nf-on{color:#38bdf8;}',
      '.nf-ctx-style{padding:0 5px 4px;}',
      '.nf-ctx{max-height:calc(100vh - 12px);overflow:auto;box-sizing:border-box;}',
      '.nf-ctx-sep{height:1px;margin:4px 6px;background:rgba(255,255,255,0.08);}'
    ].join('')
    doc.head.appendChild(style)
  }

  function ensureLayer(): HTMLElement {
    ensureStyle()
    if (!layer) {
      layer = doc.createElement('div')
      layer.className = 'nf-tt-layer'
      layer.setAttribute(HELPER, 'true')
      layer.setAttribute('contenteditable', 'false')
    }
    // Sur <html> : le <body> de l'aperçu est zoomé (zoom CSS), les repères y seraient décalés
    if (layer.parentNode !== doc.documentElement) doc.documentElement.appendChild(layer)
    return layer
  }

  function drawEdgeControls(l: HTMLElement, sx: number, sy: number): void {
    if (!hoveredTable || !hoveredTable.isConnected || !options.isEnabled()) return
    const tr = hoveredTable.getBoundingClientRect()
    if (tr.width <= 0 || tr.height <= 0) return
    const g = gridOf(hoveredTable)
    const colCount = g.grid.reduce((m, r) => Math.max(m, r.length), 0)
    const lastRow = g.rows[g.rows.length - 1]
    const lastRowCells = lastRow ? cellsOf(lastRow) : []
    const lastCell = lastRowCells[lastRowCells.length - 1] || null

    const mkBtn = (label: string, title: string, disabled: boolean, onClick: () => void): HTMLButtonElement => {
      const b = doc.createElement('button')
      b.type = 'button'
      b.className = 'nf-tt-edge-btn'
      b.textContent = label
      b.title = title
      b.disabled = disabled
      b.setAttribute(HELPER, 'true')
      // Action à l'appui (comme le menu) : un clic pouvait se perdre si les repères étaient redessinés
      // entre l'appui et le relâchement ; annulable et enregistrée comme toute modification du tableau
      b.addEventListener('pointerdown', (ev) => {
        ev.preventDefault()
        ev.stopPropagation()
        if (b.disabled || ev.button !== 0) return
        before()
        onClick()
        drawSelection()
        options.onChange()
      })
      b.addEventListener('click', (ev) => {
        ev.preventDefault()
        ev.stopPropagation()
      })
      return b
    }

    // Boutons colonne (+ / − à droite du tableau)
    const colBar = doc.createElement('div')
    colBar.className = 'nf-tt-edge'
    colBar.setAttribute(HELPER, 'true')
    colBar.style.left = tr.right + sx + 4 + 'px'
    colBar.style.top = tr.top + sy + 'px'
    colBar.style.flexDirection = 'column'
    colBar.appendChild(
      mkBtn('+', 'Ajouter une colonne à droite', false, () => {
        if (lastCell) insertColumn(lastCell, 'right')
      })
    )
    colBar.appendChild(
      mkBtn('−', 'Supprimer la dernière colonne', colCount <= 1, () => {
        if (lastCell && colCount > 1) deleteColumn(lastCell)
      })
    )
    l.appendChild(colBar)

    // Boutons ligne (+ / − en bas du tableau)
    const rowBar = doc.createElement('div')
    rowBar.className = 'nf-tt-edge'
    rowBar.setAttribute(HELPER, 'true')
    rowBar.style.left = tr.left + sx + 'px'
    rowBar.style.top = tr.bottom + sy + 4 + 'px'
    rowBar.appendChild(
      mkBtn('+', 'Ajouter une ligne en dessous', false, () => {
        if (lastCell) insertRow(lastCell, 'below')
      })
    )
    rowBar.appendChild(
      mkBtn('−', 'Supprimer la dernière ligne', g.rows.length <= 1, () => {
        if (lastCell && g.rows.length > 1) deleteRow(lastCell)
      })
    )
    l.appendChild(rowBar)
  }

  function drawSelection(): void {
    selected = selected.filter((c) => c.isConnected)
    const l = ensureLayer()
    while (l.firstChild) l.removeChild(l.firstChild)
    const sx = view ? view.scrollX : 0
    const sy = view ? view.scrollY : 0
    if (selected.length >= 2 || (selected.length === 1 && selecting)) {
      selected.forEach((c) => {
        const r = c.getBoundingClientRect()
        const box = doc.createElement('div')
        box.className = 'nf-tt-sel'
        box.style.left = r.left + sx + 'px'
        box.style.top = r.top + sy + 'px'
        box.style.width = r.width + 'px'
        box.style.height = r.height + 'px'
        l.appendChild(box)
      })
    }
    drawEdgeControls(l, sx, sy)
  }

  function setSelection(cells: Element[]): void {
    selected = cells
    drawSelection()
  }

  function cellOf(target: EventTarget | null): Element | null {
    const el = target as Element | null
    if (!el || !el.closest || el.closest('[' + HELPER + ']')) return null
    const cell = el.closest('td, th')
    return cell && doc.body && doc.body.contains(cell) ? cell : null
  }

  /** Cases couvertes par la sélection de texte du navigateur (glisser sur plusieurs cases). */
  function cellsInTextSelection(table: Element): Element[] {
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount || sel.isCollapsed) return []
    const r = sel.getRangeAt(0)
    return Array.from(table.querySelectorAll('td, th')).filter((c) => r.intersectsNode(c))
  }

  // ---------- Menu contextuel ----------
  function closeMenu(): void {
    if (menu) menu.remove()
    menu = null
  }

  function swatches(
    container: HTMLElement,
    colors: string[],
    current: string,
    noneLabel: string,
    apply: (c: string) => void
  ): void {
    const row = doc.createElement('div')
    row.className = 'nf-ctx-swatches'
    const all = [''].concat(colors)
    all.forEach((c) => {
      const s = doc.createElement('div')
      s.className = 'nf-ctx-swatch' + (c ? '' : ' nf-none') + (c === current ? ' nf-current' : '')
      if (c) s.style.background = SWATCH[c] || c
      s.title = c ? c : noneLabel
      s.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        before()
        apply(c)
        closeMenu()
        drawSelection()
        options.onChange()
      })
      row.appendChild(s)
    })
    container.appendChild(row)
  }

  function title(container: HTMLElement, text: string): void {
    const t = doc.createElement('div')
    t.className = 'nf-ctx-title'
    t.textContent = text
    container.appendChild(t)
  }

  function item(
    container: HTMLElement,
    text: string,
    action: () => void,
    extra?: string,
    /** Ouvre une autre fenêtre : la note ne change pas encore. */
    open?: () => void
  ): void {
    const it = doc.createElement('div')
    it.className = 'nf-ctx-item' + (extra ? ' ' + extra : '')
    it.textContent = text
    it.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (open) {
        closeMenu()
        setSelection([])
        open()
        return
      }
      before()
      action()
      closeMenu()
      setSelection([])
      options.onChange()
    })
    container.appendChild(it)
  }

  function separator(container: HTMLElement): void {
    const s = doc.createElement('div')
    s.className = 'nf-ctx-sep'
    container.appendChild(s)
  }

  function currentBg(cells: Element[]): string {
    for (const b of BG) if (cells.every((c) => c.classList.contains('bg-' + b))) return b
    return cells.every((c) => !BG.some((b) => c.classList.contains('bg-' + b))) ? '' : '?'
  }

  /** Rangées d'alignement et de bordure ; le menu reste ouvert pour enchaîner les réglages. */
  function styleRows(
    container: HTMLElement,
    els: Element[],
    parts: { text?: string; block?: string; border?: string },
    blocks: Element[] = els
  ): void {
    const style = options.style
    if (!style || !els.length) return
    const run = (change: () => Element[]): void => {
      before()
      const changed = change()
      drawSelection()
      if (changed.length) options.onChange()
    }
    const add = (label: string, content: HTMLElement): void => {
      title(container, label)
      const holder = doc.createElement('div')
      holder.className = 'nf-ctx-style'
      holder.appendChild(content)
      container.appendChild(holder)
    }
    if (parts.text) {
      add(
        parts.text,
        style.alignRow(
          'text',
          () => style.textAlignOf(els),
          (v) => run(() => style.setTextAlign(els, v))
        )
      )
    }
    if (parts.block) {
      add(
        parts.block,
        style.alignRow(
          'block',
          () => style.blockAlignOf(blocks),
          (v) => run(() => style.setBlockAlign(blocks, v))
        )
      )
    }
    if (parts.border) {
      add(
        parts.border,
        style.borderPanel(
          () => style.borderOf(els[0]),
          (t) => run(() => style.setBorder(els, t))
        )
      )
    }
  }

  /** Couleur et taille d'une icône ; dans un canvas, la couleur est celle de sa carte. */
  function iconRows(
    container: HTMLElement,
    ico: Element,
    icons: NonNullable<TableToolsOptions['icons']>
  ): void {
    const inCanvas = !!ico.closest('.node.icon')
    if (!inCanvas) {
      title(container, "Couleur de l'icône")
      const ids = icons.colors.map((c) => c.id).filter((c) => c)
      const row = doc.createElement('div')
      row.className = 'nf-ctx-swatches'
      icons.colors.forEach((c) => {
        const s = doc.createElement('div')
        const current = c.id
          ? ico.classList.contains(c.id)
          : !ids.some((i) => ico.classList.contains(i))
        s.className = 'nf-ctx-swatch' + (current ? ' nf-current' : '')
        s.style.background = c.hex
        s.title = c.label
        s.addEventListener('mousedown', (e) => {
          e.preventDefault()
          e.stopPropagation()
          before()
          ids.forEach((i) => ico.classList.remove(i))
          if (c.id) ico.classList.add(c.id)
          closeMenu()
          options.onChange()
        })
        row.appendChild(s)
      })
      container.appendChild(row)
      title(container, "Taille de l'icône")
      icons.sizes.forEach((size) => {
        const on = size.id
          ? ico.classList.contains('ico-' + size.id)
          : !icons.sizes.some((s) => s.id && ico.classList.contains('ico-' + s.id))
        item(
          container,
          size.label,
          () => {
            icons.sizes.forEach((s) => {
              if (s.id) ico.classList.remove('ico-' + s.id)
            })
            if (size.id) ico.classList.add('ico-' + size.id)
          },
          on ? 'nf-on' : ''
        )
      })
      separator(container)
    }
    item(container, "Supprimer l'icône", () => ico.remove(), 'nf-danger')
  }

  function openMenu(
    x: number,
    y: number,
    cells: Element[],
    card: Element | null,
    list: Element | null = null,
    image: Element | null = null,
    ico: Element | null = null
  ): void {
    closeMenu()
    ensureStyle()
    const m = doc.createElement('div')
    m.className = 'nf-ctx'
    m.setAttribute(HELPER, 'true')
    m.setAttribute('contenteditable', 'false')
    if (cells.length) {
      const table = cells[0].closest('table')!
      const spans = hasRowSpans(table)
      title(m, cells.length > 1 ? 'Fond des ' + cells.length + ' cases' : 'Fond de la case')
      swatches(m, BG, currentBg(cells), 'Aucun fond', (c) => setBackground(cells, c))
      separator(m)
      styleRows(
        m,
        cells,
        {
          text: cells.length > 1 ? 'Texte des cases' : 'Texte de la case',
          block: 'Place du tableau'
        },
        [table]
      )
      separator(m)
      const first = cells[0]
      const last = cells[cells.length - 1]
      const off = spans ? 'nf-off' : ''
      item(m, 'Insérer une ligne au-dessus', () => insertRow(first, 'above'), off)
      item(m, 'Insérer une ligne en dessous', () => insertRow(last, 'below'), off)
      item(m, 'Insérer une colonne à gauche', () => insertColumn(first, 'left'))
      item(m, 'Insérer une colonne à droite', () => insertColumn(last, 'right'))
      separator(m)
      if (cells.length === 1) {
        item(m, 'Diviser la case en deux', () => splitCell(first))
        item(m, 'Diviser la colonne en deux', () => splitColumn(first))
      } else {
        const mergeable = canMerge(cells)
        item(
          m,
          'Fusionner les ' + cells.length + ' cases',
          () => mergeCells(cells),
          mergeable ? '' : 'nf-off'
        )
      }
      separator(m)
      item(m, cells.length > 1 ? 'Vider les cases' : 'Vider la case', () =>
        cells.forEach((c) => {
          while (c.firstChild) c.removeChild(c.firstChild)
        })
      )
      item(m, 'Supprimer la ligne', () => deleteRow(first), 'nf-danger ' + off)
      item(m, 'Supprimer la colonne', () => deleteColumn(first), 'nf-danger')
      if (options.onCreateChart) {
        const tbl = first.closest('table')
        if (tbl) {
          separator(m)
          item(m, 'Créer un graphique…', () => {}, '', () => options.onCreateChart!(tbl))
        }
      }
    }
    if (list) {
      const current = currentListStyle(list)
      title(m, 'Forme de la liste')
      LIST_STYLES.forEach((s) =>
        item(m, s[1], () => setListStyle(list, s[0]), s[0] === current ? 'nf-on' : '')
      )
      separator(m)
      const marker = BG.find((c) => list.classList.contains('mk-' + c)) || ''
      title(m, 'Couleur des puces')
      swatches(m, BG, marker, 'Couleur du texte', (c) => setListMarkerColor(list, c))
      styleRows(m, [list], { block: 'Place de la liste', border: 'Bordure de la liste' })
    }
    if (card) {
      if (cells.length || list) separator(m)
      const isNode = card.classList.contains('node')
      const cardColors = isNode ? NODE_COLORS : STEP_COLORS
      const current = cardColors.find((c) => card.classList.contains(c)) || ''
      title(m, 'Couleur de la carte')
      swatches(m, cardColors, current, isNode ? 'Gris' : 'Bleu', (c) => setCardColor(card, c))
      // Carte d'un canvas : sa place se règle en la déplaçant
      const free = !card.closest('.canvas')
      if (!cells.length && !list) {
        styleRows(m, [card], {
          block: free ? 'Place de la carte' : '',
          border: isNode ? '' : 'Bordure de la carte'
        })
      }
    }
    const holder = cells.length === 1 ? cells[0] : card
    if (holder && !ico && options.onAddIcon) {
      separator(m)
      item(
        m,
        'Ajouter une icône…',
        () => {},
        '',
        () => options.onAddIcon!(holder, x, y)
      )
    }
    if (ico && options.icons) {
      if (cells.length || list || card) separator(m)
      iconRows(m, ico, options.icons)
    }
    if (image) {
      if (cells.length || list || card) separator(m)
      styleRows(m, [image], { block: "Place de l'image", border: "Bordure de l'image" })
    }
    doc.documentElement.appendChild(m)
    // Reste dans la fenêtre
    const vw = view ? view.innerWidth : 1000
    const vh = view ? view.innerHeight : 800
    const w = m.offsetWidth || 240
    const h = m.offsetHeight || 300
    m.style.left = Math.max(6, Math.min(x, vw - w - 6)) + 'px'
    m.style.top = Math.max(6, Math.min(y, vh - h - 6)) + 'px'
    menu = m
  }

  // ---------- Redimensionnement (étirer / raccourcir) ----------
  function hitResizeEdge(
    e: PointerEvent,
    cell: Element | null
  ): { mode: 'col' | 'row'; table: HTMLElement; colIndex: number; rowEl: HTMLElement | null } | null {
    if (!cell) return null
    const table = cell.closest('table') as HTMLElement | null
    if (!table || !doc.body || !doc.body.contains(table)) return null
    const rect = cell.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    if (Math.abs(e.clientX - rect.right) <= 6) {
      const p = position(cell)
      if (!p) return null
      return {
        mode: 'col',
        table,
        colIndex: p.col + spanOf(cell, 'colspan') - 1,
        rowEl: null
      }
    }
    if (Math.abs(e.clientY - rect.bottom) <= 5) {
      const rowEl = cell.parentElement as HTMLElement | null
      return rowEl ? { mode: 'row', table, colIndex: 0, rowEl } : null
    }
    return null
  }

  function snapshotColumnWidths(table: HTMLElement): number[] {
    const g = gridOf(table)
    const colCount = g.grid.reduce((m, r) => Math.max(m, r.length), 0)
    const widths: number[] = []
    for (let c = 0; c < colCount; c++) {
      let w = 0
      for (let r = 0; r < g.grid.length; r++) {
        const cell = g.grid[r][c]
        if (cell && spanOf(cell, 'colspan') === 1) {
          w = cell.getBoundingClientRect().width
          if (w > 0) break
        }
      }
      widths.push(Math.max(36, w || 80))
    }
    return widths
  }

  // ---------- Événements ----------
  function onPointerDown(e: PointerEvent): void {
    if (!options.isEnabled()) return
    const target = e.target as Element | null
    if (menu && target && menu.contains(target)) return
    // Boutons + / − du tableau : ils agissent eux-mêmes (les redessiner ici leur ferait perdre l'appui)
    if (target && target.closest && target.closest('.nf-tt-edge')) return
    closeMenu()
    if (e.button !== 0) return
    const cell = cellOf(target)
    const edge = hitResizeEdge(e, cell)
    if (edge) {
      e.preventDefault()
      const startColWidths = snapshotColumnWidths(edge.table)
      const startTableWidth = edge.table.getBoundingClientRect().width || startColWidths.reduce((a, b) => a + b, 0)
      const startRowHeight = edge.rowEl ? edge.rowEl.getBoundingClientRect().height || 32 : 32
      resizeState = {
        mode: edge.mode,
        table: edge.table,
        colIndex: edge.colIndex,
        rowEl: edge.rowEl,
        startX: e.clientX,
        startY: e.clientY,
        startColWidths,
        startTableWidth,
        startRowHeight,
        changed: false
      }
      before()
      return
    }
    if (cell && (e.ctrlKey || e.metaKey)) {
      // Ctrl+clic : ajoute ou retire la case de la sélection
      e.preventDefault()
      const base = selected.length ? selected : anchor && anchor !== cell ? [anchor] : []
      const has = base.indexOf(cell) !== -1
      setSelection(has ? base.filter((c) => c !== cell) : base.concat([cell]))
      anchor = cell
      return
    }
    setSelection([])
    anchor = cell
    selecting = !!cell
  }

  function onPointerMove(e: PointerEvent): void {
    const rs = resizeState
    if (rs) {
      e.preventDefault()
      if (rs.mode === 'col') {
        const dx = e.clientX - rs.startX
        const idx = rs.colIndex
        const nextW = Math.max(36, rs.startColWidths[idx] + dx)
        const delta = nextW - rs.startColWidths[idx]
        const totalW = Math.max(80, rs.startTableWidth + delta)
        rs.table.style.tableLayout = 'fixed'
        rs.table.style.width = Math.round(totalW) + 'px'
        const g = gridOf(rs.table)
        g.grid.forEach((row) => {
          row.forEach((cEl, cIdx) => {
            if (!cEl || spanOf(cEl, 'colspan') !== 1) return
            const w = cIdx === idx ? nextW : rs.startColWidths[cIdx]
            if (w) (cEl as HTMLElement).style.width = Math.round(w) + 'px'
          })
        })
        rs.changed = true
      } else if (rs.rowEl) {
        const dy = e.clientY - rs.startY
        const nextH = Math.max(24, rs.startRowHeight + dy)
        rs.rowEl.style.height = Math.round(nextH) + 'px'
        rs.changed = true
      }
      drawSelection()
      return
    }

    const target = e.target as Element | null
    const overHelper = !!(target && target.closest && target.closest('[' + HELPER + ']'))
    if (!overHelper && !(e.buttons & 1)) {
      const hoverCell = cellOf(target)
      const hoverTbl = hoverCell ? hoverCell.closest('table') : target && target.closest ? target.closest('table') : null
      let nextTbl: Element | null = hoverTbl && doc.body && doc.body.contains(hoverTbl) ? hoverTbl : null
      // Entre le tableau et ses boutons + / − (à droite et en dessous) : le tableau reste survolé
      if (!nextTbl && hoveredTable && hoveredTable.isConnected) {
        const r = hoveredTable.getBoundingClientRect()
        if (nearTableEdge(e.clientX, e.clientY, r, EDGE_REACH)) nextTbl = hoveredTable
      }
      if (nextTbl !== hoveredTable) {
        hoveredTable = nextTbl
        drawSelection()
      }
      const edge = hitResizeEdge(e, hoverCell)
      doc.documentElement.style.cursor = edge ? (edge.mode === 'col' ? 'col-resize' : 'row-resize') : ''
    }

    if (!selecting || !anchor || !(e.buttons & 1)) return
    const el = doc.elementFromPoint(e.clientX, e.clientY)
    const cell = cellOf(el)
    if (!cell || cell.closest('table') !== anchor.closest('table')) return
    if (cell === anchor && selected.length <= 1) return
    // Plusieurs cases : sélection de cases à la place de la sélection de texte
    const sel = doc.getSelection()
    if (sel) sel.removeAllRanges()
    e.preventDefault()
    setSelection(cellsBetween(anchor, cell))
  }

  function onPointerUp(): void {
    if (resizeState) {
      const didChange = resizeState.changed
      resizeState = null
      doc.documentElement.style.cursor = ''
      if (didChange) options.onChange()
      drawSelection()
      return
    }
    selecting = false
    if (selected.length === 1) setSelection([])
  }

  function onContextMenu(e: MouseEvent): void {
    if (!options.isEnabled()) return
    const target = e.target as Element | null
    if (!target || !target.closest || target.closest('[' + HELPER + ']')) return
    const cell = cellOf(target)
    const card = target.closest('.node, .step')
    // Liste : seulement hors tableau (dans une case, le menu des cases reste prioritaire)
    const listEl = cell ? null : target.closest('ul, ol')
    const list = listEl && doc.body && doc.body.contains(listEl) ? listEl : null
    const image = options.style && target.nodeName === 'IMG' ? target : null
    const ico = options.icons ? target.closest('svg.ico') : null
    if (!cell && !card && !list && !image && !ico) return
    e.preventDefault()
    let cells: Element[] = []
    if (cell) {
      if (selected.indexOf(cell) !== -1) cells = selected.slice()
      else {
        const fromText = cellsInTextSelection(cell.closest('table')!)
        cells = fromText.length > 1 && fromText.indexOf(cell) !== -1 ? fromText : [cell]
      }
    }
    openMenu(e.clientX, e.clientY, cells, card, list, image, ico)
  }

  function cellAfterTab(cell: Element, backwards: boolean): Element | null {
    const table = cell.closest('table')
    if (!table) return null
    if (selected.length) setSelection([])
    const all: Element[] = []
    rowsOf(table).forEach((tr) => cellsOf(tr).forEach((c) => all.push(c)))
    const index = all.indexOf(cell)
    if (index === -1) return null
    if (backwards) return index > 0 ? all[index - 1] : null
    if (index < all.length - 1) return all[index + 1]
    before()
    const tr = insertRow(cell, 'below')
    if (!tr) return null
    options.onChange()
    return cellsOf(tr)[0] || null
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (menu && e.key === 'Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      closeMenu()
      return
    }
    if (selected.length < 2) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      setSelection([])
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      e.stopImmediatePropagation()
      before()
      selected.forEach((c) => {
        while (c.firstChild) c.removeChild(c.firstChild)
      })
      drawSelection()
      options.onChange()
    } else if (e.key.length === 1 || e.key === 'Enter') {
      // Une saisie reprend la main normalement : la sélection de cases disparaît
      setSelection([])
    }
  }

  if (view) {
    view.addEventListener('pointerdown', onPointerDown as EventListener, true)
    view.addEventListener('pointermove', onPointerMove as EventListener, true)
    view.addEventListener('pointerup', onPointerUp, true)
    view.addEventListener('contextmenu', onContextMenu as EventListener, true)
    view.addEventListener('keydown', onKeyDown as EventListener, true)
    view.addEventListener('resize', drawSelection)
    view.addEventListener('blur', closeMenu)
    doc.addEventListener('input', () => {
      if (selected.length) drawSelection()
    })
  }

  return {
    cellsBetween,
    setBackground,
    insertRow,
    insertColumn,
    deleteRow,
    deleteColumn,
    splitCell,
    splitColumn,
    canMerge,
    mergeCells,
    cellAfterTab,
    setCardColor,
    setListStyle,
    setListMarkerColor,
    selection: () => selected.slice()
  }
}
