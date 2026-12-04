/**
 * Éditeur visuel interactif de formules mathématiques & statistiques dans l'aperçu éditable,
 * accompagné de sa palette de recherche dédiée (Ctrl+G).
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

import type { MathAstApi, MathNode, MathSlot } from './mathAst'
import type { MathCatalogItem } from './mathCatalog'

export interface MathEditorOptions {
  ast: MathAstApi
  catalog: MathCatalogItem[]
  search: (items: MathCatalogItem[], query: string, category?: string) => MathCatalogItem[]
  isEnabled: () => boolean
  beforeChange: () => void
  onChange: () => void
  renderMath: (tex: string, display: boolean, container: Element) => void
  onState?: (busy: boolean) => void
}

export interface MathEditor {
  openPalette(anchor?: { left: number; top: number } | null): void
  closePalette(): void
  isPaletteOpen(): boolean
  isEditing(): boolean
  openItem(item: MathCatalogItem, selectedText?: string): void
  openFromContainer(container: Element): void
  wrapSelection(kind: 'sup' | 'sub' | 'bar' | 'frac', selectedText: string): void
  insertSymbol(tex: string, label?: string): void
  copySelection(e: ClipboardEvent, isCut: boolean): boolean
  pasteContent(html: string, plain: string): boolean
  commit(): void
}

export function createMathEditor(doc: Document, options: MathEditorOptions): MathEditor {
  const HELPER = 'data-injected-preview-helpers'
  const view = doc.defaultView
  let activeEd: HTMLElement | null = null
  let activeDisplay = false
  let activeSlot: HTMLElement | null = null
  let paletteEl: HTMLElement | null = null
  let paletteQuery = ''
  let paletteCat = 'Tout'
  let paletteIdx = 0
  let paletteItems: MathCatalogItem[] = []
  let savedRange: Range | null = null
  let savedSelectedText = ''
  let caretHint: { slot: HTMLElement; side: 'before' | 'after' } | null = null
  let downPt: { x: number; y: number } | null = null
  interface MathUndoEntry {
    tex: string
    slotIdx: number
  }
  let undoStack: MathUndoEntry[] = []
  let redoStack: MathUndoEntry[] = []
  let lastSnapshotTex = ''

  function currentSlotIndex(): number {
    const slots = slotsInEditor()
    return activeSlot ? Math.max(0, slots.indexOf(activeSlot)) : 0
  }

  function captureHistory(): void {
    if (!activeEd) return
    const tex = currentTex()
    if (tex === lastSnapshotTex) return
    undoStack.push({ tex: lastSnapshotTex, slotIdx: currentSlotIndex() })
    if (undoStack.length > 50) undoStack.shift()
    redoStack = []
    lastSnapshotTex = tex
  }

  function applyHistoryEntry(entry: MathUndoEntry): void {
    if (!activeEd) return
    const raw = activeEd.querySelector('.nf-m-raw') as HTMLElement | null
    const parsedEntry = raw ? null : options.ast.parse(entry.tex)
    if (raw) {
      raw.textContent = entry.tex
    } else if (!parsedEntry) {
      // Version illisible en cases (accolade non fermée…) : la montrer en TeX brut plutôt que vider la
      // formule (sinon, à la validation, la formule disparaissait de la note)
      while (activeEd.firstChild) activeEd.removeChild(activeEd.firstChild)
      activeEd.appendChild(makeRawSlot(entry.tex))
    } else {
      while (activeEd.firstChild) activeEd.removeChild(activeEd.firstChild)
      const nodes = parsedEntry
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]
        if (n.kind === 'text') activeEd.appendChild(makeSlot([n], 'x'))
        else activeEd.appendChild(buildNodeEl(n))
      }
      if (!activeEd.firstChild) activeEd.appendChild(makeSlot([], 'x'))
      if (
        activeEd.firstElementChild &&
        !activeEd.firstElementChild.classList.contains('nf-m-slot')
      ) {
        activeEd.insertBefore(makeSlot([], '', 'nf-m-trail nf-m-lead'), activeEd.firstElementChild)
      }
      if (
        activeEd.lastElementChild &&
        !activeEd.lastElementChild.classList.contains('nf-m-slot')
      ) {
        activeEd.appendChild(makeSlot([], '', 'nf-m-trail'))
      }
    }
    syncTexAttr()
    lastSnapshotTex = entry.tex
    const slots = slotsInEditor()
    focusSlot(slots[Math.min(entry.slotIdx, Math.max(0, slots.length - 1))] || null)
  }

  function reportBusy(): void {
    if (options.onState) options.onState(!!(activeEd || paletteEl))
  }

  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-math-editor-style')) return
    const st = doc.createElement('style')
    st.id = 'nf-math-editor-style'
    st.setAttribute(HELPER, 'true')
    st.textContent = [
      '.nf-m-ed{display:inline-flex;flex-wrap:wrap;align-items:center;gap:3px;padding:4px 8px;',
      'border-radius:7px;background:rgba(24,24,27,.95);border:1.5px solid rgba(56,189,248,.75);',
      'box-shadow:0 4px 16px rgba(0,0,0,.35);color:#f4f4f5;font-family:Georgia,serif;font-size:1em;',
      'vertical-align:middle;line-height:1.25;user-select:text;}',
      '.nf-m-ed.nf-m-disp{display:flex;width:fit-content;margin:10px auto;padding:8px 14px;font-size:1.15em;}',
      '.nf-m-slot{display:inline-block;text-align:center;min-width:18px;min-height:20px;',
      'padding:1px 4px;border-radius:4px;outline:1px dashed rgba(255,255,255,.26);',
      'background:rgba(255,255,255,.04);color:#f4f4f5;cursor:text;user-select:text;white-space:pre;vertical-align:middle;line-height:1.25;}',
      // Un peu de place de part et d'autre d'un nœud : de quoi cliquer pour écrire juste à côté
      '.nf-m-slot>.nf-m-node{vertical-align:middle;margin:0 2px;}',
      '.nf-m-slot>.nf-m-node:last-child{margin-right:6px;}',
      '.nf-m-slot:focus,.nf-m-slot.nf-m-active{outline:1.5px solid #38bdf8;background:rgba(56,189,248,.14);}',
      '.nf-m-slot:empty::before{content:attr(data-ph);opacity:.42;font-size:.82em;font-style:italic;}',
      '.nf-m-frac>.nf-m-slot{min-width:24px;padding:2px 7px;gap:2px;}',
      '.nf-m-slot .nf-m-frac>.nf-m-slot{min-width:16px;padding:1px 4px;}',
      '.nf-m-trail{min-width:8px;outline:none;background:transparent;padding:1px 3px;}',
      '.nf-m-trail:hover{outline:1px dashed rgba(255,255,255,.22);}',
      '.nf-m-trail:focus,.nf-m-trail.nf-m-active{outline:1.5px solid #38bdf8;background:rgba(56,189,248,.14);}',
      '.nf-m-trail:empty::before{content:"";}',
      '.nf-m-frac{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;gap:2px;margin:0 2px;}',
      '.nf-m-bar{width:100%;min-width:24px;height:1.5px;background:currentColor;border-radius:1px;}',
      '.nf-m-bigop{display:inline-flex;align-items:center;gap:4px;vertical-align:middle;}',
      '.nf-m-stack{display:inline-flex;flex-direction:column;align-items:center;gap:2px;}',
      '.nf-m-stack>.nf-m-slot{font-size:.74em;min-width:16px;min-height:15px;}',
      '.nf-m-op{font-size:1.5em;line-height:1;}',
      '.nf-m-lim{display:inline-flex;align-items:center;gap:4px;vertical-align:middle;}',
      '.nf-m-lim .nf-m-op{font-size:1em;font-style:normal;}',
      '.nf-m-script{display:inline-flex;align-items:center;vertical-align:middle;}',
      '.nf-m-scripts{display:inline-flex;flex-direction:column;justify-content:space-between;gap:2px;margin-left:1px;}',
      '.nf-m-scripts>.nf-m-slot{font-size:.74em;min-width:14px;min-height:14px;padding:0 3px;}',
      '.nf-m-scripts>.nf-m-sup{align-self:flex-start;margin-bottom:4px;}',
      '.nf-m-scripts>.nf-m-sub{align-self:flex-start;margin-top:4px;}',
      '.nf-m-accent{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;gap:1px;}',
      '.nf-m-acc-mark{width:100%;text-align:center;font-size:.85em;line-height:.7;pointer-events:none;}',
      '.nf-m-acc-bar{width:100%;height:1.5px;background:currentColor;margin-bottom:1px;}',
      '.nf-m-sqrt{display:inline-flex;align-items:stretch;vertical-align:middle;gap:1px;}',
      '.nf-m-sqrt-idx{font-size:.7em;align-self:flex-start;margin-right:1px;}',
      '.nf-m-sqrt-rad{font-size:1.3em;line-height:1;padding-top:1px;}',
      '.nf-m-sqrt-body{border-top:1.5px solid currentColor;padding-top:2px;display:inline-flex;align-items:center;}',
      '.nf-m-delim{display:inline-flex;align-items:stretch;gap:2px;vertical-align:middle;}',
      '.nf-m-delim>.nf-m-slot,.nf-m-delim>.nf-m-mat,.nf-m-delim>.nf-m-stack{align-self:center;}',
      '.nf-m-delim-ch{position:relative;display:inline-block;align-self:stretch;flex:none;width:.5em;min-height:1.25em;opacity:.92;user-select:none;pointer-events:none;}',
      '.nf-m-delim-ch>svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible;}',
      '.nf-m-mat{display:inline-grid;gap:3px;padding:2px 4px;}',
      '.nf-m-sym{display:inline-block;padding:0 2px;color:#7dd3fc;font-style:normal;}',
      '.nf-m-raw{min-width:120px;font-family:Consolas,monospace;font-size:.9em;}',
      /* Palette flottante Maths & Stats */
      '.nf-math-menu{position:fixed;z-index:2147483200;width:430px;max-width:calc(100vw - 16px);',
      'background:#18181b;border:1px solid rgba(255,255,255,.14);border-radius:10px;',
      'box-shadow:0 18px 44px rgba(0,0,0,.62);font:13px "Segoe UI",system-ui,sans-serif;',
      'color:#e4e4e7;display:flex;flex-direction:column;overflow:hidden;user-select:none;}',
      '.nf-mm-head{padding:8px;border-bottom:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;gap:6px;}',
      '.nf-mm-head input{all:unset;box-sizing:border-box;width:100%;height:30px;padding:0 10px;border-radius:6px;',
      'background:#27272a;color:#f4f4f5;font:13px "Segoe UI",sans-serif;cursor:text;user-select:text;}',
      '.nf-mm-head input:focus{box-shadow:0 0 0 1.5px #38bdf8;}',
      '.nf-mm-cats{display:flex;flex-wrap:wrap;gap:4px;}',
      '.nf-mm-cat{all:unset;padding:2px 8px;border-radius:999px;font-size:11px;color:#a1a1aa;cursor:pointer;background:rgba(255,255,255,.05);}',
      '.nf-mm-cat:hover{color:#fff;background:rgba(255,255,255,.12);}',
      '.nf-mm-cat.on{background:rgba(56,189,248,.22);color:#7dd3fc;font-weight:600;}',
      '.nf-mm-list{max-height:280px;overflow-y:auto;padding:4px;}',
      '.nf-mm-item{display:grid;grid-template-columns:48px 1fr;column-gap:10px;align-items:center;',
      'padding:6px 8px;border-radius:6px;cursor:pointer;}',
      '.nf-mm-item.active{background:rgba(56,189,248,.16);box-shadow:inset 2px 0 0 #38bdf8;}',
      '.nf-mm-prev{display:grid;place-items:center;height:30px;border-radius:5px;background:rgba(255,255,255,.05);',
      'color:#7dd3fc;font-family:Georgia,serif;font-size:15px;}',
      '.nf-mm-name{font-size:12.5px;font-weight:600;color:#f4f4f5;}',
      '.nf-mm-desc{font-size:11px;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.nf-mm-none{padding:16px;text-align:center;color:#71717a;font-size:12px;}',
      '.nf-mm-foot{display:flex;gap:12px;padding:5px 10px;border-top:1px solid rgba(255,255,255,.08);font-size:11px;color:#71717a;}',
      '.nf-mm-foot kbd{font:10.5px Consolas,monospace;color:#d4d4d8;background:rgba(255,255,255,.08);border-radius:3px;padding:0 4px;margin-right:3px;}',
      'mjx-container[data-nf-tex]{display:inline-block;vertical-align:middle;direction:ltr;cursor:pointer;margin:0 1px;user-select:text;-webkit-user-select:text;}',
      'mjx-container[data-nf-tex]>svg{overflow:visible;min-height:1px;min-width:1px;vertical-align:middle;pointer-events:none;}',
      'mjx-container[data-nf-tex]::selection,mjx-container[data-nf-tex] *::selection{background:rgba(56,189,248,.38);}',
      'mjx-container[data-nf-tex].nf-mjx-sel{background:rgba(56,189,248,.30)!important;outline:1.5px solid rgba(56,189,248,.8);border-radius:3px;}',
      'mjx-container[data-nf-tex][display="true"]{display:block;text-align:center;margin:1em 0;max-width:100%;overflow-x:auto;overflow-y:hidden;}'
    ].join('')
    doc.head.appendChild(st)
  }

  function makeSlot(nodes: MathSlot, placeholder: string, cls?: string): HTMLElement {
    const slot = doc.createElement('span')
    slot.className = 'nf-m-slot' + (cls ? ' ' + cls : '')
    slot.setAttribute('contenteditable', 'true')
    slot.setAttribute('data-ph', placeholder)
    slot.setAttribute('spellcheck', 'false')
    renderSlotInto(slot, nodes)
    return slot
  }

  /** Case de TeX brut (formule que l'éditeur en cases ne sait pas relire). */
  function makeRawSlot(tex: string): HTMLElement {
    const rawSlot = doc.createElement('span')
    rawSlot.className = 'nf-m-slot nf-m-raw'
    rawSlot.setAttribute('contenteditable', 'true')
    rawSlot.setAttribute('data-ph', 'LaTeX')
    rawSlot.textContent = tex
    return rawSlot
  }

  function renderSlotInto(slot: HTMLElement, nodes: MathSlot): void {
    slot.innerHTML = ''
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      if (n.kind === 'text') {
        slot.appendChild(doc.createTextNode(n.value))
      } else {
        if (i === 0) slot.appendChild(doc.createTextNode('\u200B'))
        slot.appendChild(buildNodeEl(n))
        const nextIsText = i + 1 < nodes.length && nodes[i + 1].kind === 'text'
        if (!nextIsText) slot.appendChild(doc.createTextNode('\u200B'))
      }
    }
  }

  function buildDelimCharEl(ch: string): HTMLElement {
    const el = doc.createElement('span')
    el.className = 'nf-m-delim-ch'
    el.setAttribute('contenteditable', 'false')
    el.setAttribute('aria-hidden', 'true')
    const svgPaths: Record<string, string> = {
      '(': '<path d="M 9,2 C 2,24 2,76 9,98" />',
      ')': '<path d="M 3,2 C 10,24 10,76 3,98" />',
      '[': '<path d="M 9,3 L 3,3 L 3,97 L 9,97" />',
      ']': '<path d="M 3,3 L 9,3 L 9,97 L 3,97" />',
      '{': '<path d="M 9,3 C 5,3 5,16 5,36 C 5,45 2,48 1,50 C 2,52 5,55 5,64 C 5,84 5,97 9,97" />',
      '}': '<path d="M 3,3 C 7,3 7,16 7,36 C 7,45 10,48 11,50 C 10,52 7,55 7,64 C 7,84 7,97 3,97" />',
      '|': '<path d="M 6,2 L 6,98" />',
      '‖': '<path d="M 4,2 L 4,98 M 8,2 L 8,98" />'
    }
    const p = svgPaths[ch]
    if (p) {
      el.innerHTML =
        '<svg viewBox="0 0 12 100" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke">' +
        p +
        '</svg>'
    } else {
      el.textContent = ch
    }
    return el
  }

  /**
   * Élément d'un nœud. Le nœud lui-même n'est pas modifiable, seules ses cases le sont : sinon le curseur
   * tombait entre deux cases (entre x et son exposant) et le texte tapé là, hors de toute case, était perdu.
   */
  function buildNodeEl(n: MathNode): HTMLElement {
    const el = buildNodeElInner(n)
    if (el.classList.contains('nf-m-node')) el.setAttribute('contenteditable', 'false')
    return el
  }

  function buildNodeElInner(n: MathNode): HTMLElement {
    if (n.kind === 'symbol') {
      const s = doc.createElement('span')
      s.className = 'nf-m-node nf-m-sym'
      s.setAttribute('contenteditable', 'false')
      s.setAttribute('data-tex', n.tex)
      s.textContent = n.label || n.tex
      return s
    }
    if (n.kind === 'frac') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-frac'
      w.setAttribute('data-kind', n.inline ? 'tfrac' : 'frac')
      w.appendChild(makeSlot(n.num, 'haut', 'nf-m-num'))
      const bar = doc.createElement('span')
      bar.className = 'nf-m-bar'
      bar.setAttribute('contenteditable', 'false')
      w.appendChild(bar)
      w.appendChild(makeSlot(n.den, 'bas', 'nf-m-den'))
      return w
    }
    if (n.kind === 'bigop') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-bigop'
      w.setAttribute('data-kind', 'bigop')
      w.setAttribute('data-op', n.op)
      const stack = doc.createElement('span')
      stack.className = 'nf-m-stack'
      stack.appendChild(makeSlot(n.upper, 'haut', 'nf-m-up'))
      const sym = doc.createElement('span')
      sym.className = 'nf-m-op'
      sym.setAttribute('contenteditable', 'false')
      sym.textContent =
        n.op === '\\sum'
          ? '∑'
          : n.op === '\\prod'
            ? '∏'
            : n.op === '\\int'
              ? '∫'
              : n.op === '\\bigcup'
                ? '⋃'
                : '⋂'
      stack.appendChild(sym)
      stack.appendChild(makeSlot(n.lower, 'bas', 'nf-m-low'))
      w.appendChild(stack)
      if (n.body.length) w.appendChild(makeSlot(n.body, 'expr', 'nf-m-body'))
      return w
    }
    if (n.kind === 'lim') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-lim'
      w.setAttribute('data-kind', 'lim')
      const stack = doc.createElement('span')
      stack.className = 'nf-m-stack'
      const sym = doc.createElement('span')
      sym.className = 'nf-m-op'
      sym.setAttribute('contenteditable', 'false')
      sym.textContent = 'lim'
      stack.appendChild(sym)
      stack.appendChild(makeSlot(n.sub, 'x→∞', 'nf-m-low'))
      w.appendChild(stack)
      if (n.body.length) w.appendChild(makeSlot(n.body, 'f(x)', 'nf-m-body'))
      return w
    }
    if (n.kind === 'script') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-script'
      w.setAttribute('data-kind', 'script')
      w.appendChild(makeSlot(n.base, 'x', 'nf-m-base'))
      const sc = doc.createElement('span')
      sc.className = 'nf-m-scripts'
      if (n.sup !== null) sc.appendChild(makeSlot(n.sup, 'exp', 'nf-m-sup'))
      if (n.sub !== null) sc.appendChild(makeSlot(n.sub, 'ind', 'nf-m-sub'))
      w.appendChild(sc)
      return w
    }
    if (n.kind === 'accent') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-accent'
      w.setAttribute('data-kind', 'accent')
      w.setAttribute('data-style', n.style)
      if (n.style === 'bar') {
        const bar = doc.createElement('span')
        bar.className = 'nf-m-acc-bar'
        bar.setAttribute('contenteditable', 'false')
        w.appendChild(bar)
      } else {
        const mark = doc.createElement('span')
        mark.className = 'nf-m-acc-mark'
        mark.setAttribute('contenteditable', 'false')
        mark.textContent = n.style === 'hat' ? '^' : n.style === 'vec' ? '→' : '~'
        w.appendChild(mark)
      }
      w.appendChild(makeSlot(n.body, 'x', 'nf-m-body'))
      return w
    }
    if (n.kind === 'sqrt') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-sqrt'
      w.setAttribute('data-kind', 'sqrt')
      if (n.index !== null) w.appendChild(makeSlot(n.index, 'n', 'nf-m-sqrt-idx'))
      const rad = doc.createElement('span')
      rad.className = 'nf-m-sqrt-rad'
      rad.setAttribute('contenteditable', 'false')
      rad.textContent = '√'
      w.appendChild(rad)
      const bd = doc.createElement('span')
      bd.className = 'nf-m-sqrt-body'
      bd.appendChild(makeSlot(n.body, 'x', 'nf-m-body'))
      w.appendChild(bd)
      return w
    }
    if (n.kind === 'delim') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-delim'
      w.setAttribute('data-kind', 'delim')
      w.setAttribute('data-left', n.left)
      w.setAttribute('data-right', n.right)
      w.appendChild(buildDelimCharEl(n.left))
      w.appendChild(makeSlot(n.body, 'x', 'nf-m-body'))
      w.appendChild(buildDelimCharEl(n.right))
      return w
    }
    if (n.kind === 'binom') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-delim'
      w.setAttribute('data-kind', 'binom')
      const stack = doc.createElement('span')
      stack.className = 'nf-m-stack'
      stack.appendChild(makeSlot(n.top, 'n', 'nf-m-top'))
      stack.appendChild(makeSlot(n.bottom, 'k', 'nf-m-bot'))
      w.appendChild(buildDelimCharEl('('))
      w.appendChild(stack)
      w.appendChild(buildDelimCharEl(')'))
      return w
    }
    if (n.kind === 'matrix') {
      const w = doc.createElement('span')
      w.className = 'nf-m-node nf-m-delim'
      w.setAttribute('data-kind', 'matrix')
      w.setAttribute('data-env', n.env)
      const grid = doc.createElement('span')
      grid.className = 'nf-m-mat'
      const cols = n.rows[0] ? n.rows[0].length : 1
      grid.style.gridTemplateColumns = 'repeat(' + cols + ', auto)'
      for (let r = 0; r < n.rows.length; r++) {
        for (let c = 0; c < n.rows[r].length; c++) {
          const cell = makeSlot(n.rows[r][c], '…', 'nf-m-cell')
          cell.setAttribute('data-row', String(r))
          cell.setAttribute('data-col', String(c))
          grid.appendChild(cell)
        }
      }
      w.appendChild(buildDelimCharEl(n.env === 'cases' ? '{' : n.env === 'bmatrix' ? '[' : '('))
      w.appendChild(grid)
      if (n.env !== 'cases') {
        w.appendChild(buildDelimCharEl(n.env === 'bmatrix' ? ']' : ')'))
      }
      return w
    }
    const fallback = doc.createElement('span')
    fallback.textContent = (n as { value?: string }).value || ''
    return fallback
  }

  function directSlot(parent: Element, selector: string): HTMLElement | null {
    const all = parent.querySelectorAll(selector)
    for (let i = 0; i < all.length; i++) {
      if (all[i].closest('.nf-m-node') === parent) return all[i] as HTMLElement
    }
    return null
  }

  function readSlotFromDom(slotEl: HTMLElement): MathSlot {
    const out: MathSlot = []
    for (let c = slotEl.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        const v = (c.nodeValue || '').replace(/\u200B/g, '')
        if (v) out.push({ kind: 'text', value: v })
      } else if (c.nodeType === 1) {
        const el = c as HTMLElement
        if (el.classList.contains('nf-m-sym')) {
          out.push({
            kind: 'symbol',
            tex: el.getAttribute('data-tex') || '',
            label: el.textContent || ''
          })
        } else if (el.classList.contains('nf-m-node')) {
          const k = el.getAttribute('data-kind')
          if (k === 'frac' || k === 'tfrac') {
            const num = directSlot(el, '.nf-m-num')
            const den = directSlot(el, '.nf-m-den')
            out.push({
              kind: 'frac',
              num: num ? readSlotFromDom(num) : [],
              den: den ? readSlotFromDom(den) : [],
              inline: k === 'tfrac'
            })
          } else if (k === 'bigop') {
            const up = directSlot(el, '.nf-m-up')
            const low = directSlot(el, '.nf-m-low')
            const body = directSlot(el, '.nf-m-body')
            out.push({
              kind: 'bigop',
              op: (el.getAttribute('data-op') || '\\sum') as '\\sum',
              upper: up ? readSlotFromDom(up) : [],
              lower: low ? readSlotFromDom(low) : [],
              body: body ? readSlotFromDom(body) : []
            })
          } else if (k === 'lim') {
            const low = directSlot(el, '.nf-m-low')
            const body = directSlot(el, '.nf-m-body')
            out.push({
              kind: 'lim',
              sub: low ? readSlotFromDom(low) : [],
              body: body ? readSlotFromDom(body) : []
            })
          } else if (k === 'script') {
            const base = directSlot(el, '.nf-m-base')
            const sup = directSlot(el, '.nf-m-sup')
            const sub = directSlot(el, '.nf-m-sub')
            out.push({
              kind: 'script',
              base: base ? readSlotFromDom(base) : [],
              sup: sup ? readSlotFromDom(sup) : null,
              sub: sub ? readSlotFromDom(sub) : null
            })
          } else if (k === 'accent') {
            const body = directSlot(el, '.nf-m-body')
            out.push({
              kind: 'accent',
              style: (el.getAttribute('data-style') || 'bar') as 'bar',
              body: body ? readSlotFromDom(body) : []
            })
          } else if (k === 'sqrt') {
            const idx = directSlot(el, '.nf-m-sqrt-idx')
            const body = directSlot(el, '.nf-m-body')
            out.push({
              kind: 'sqrt',
              index: idx ? readSlotFromDom(idx) : null,
              body: body ? readSlotFromDom(body) : []
            })
          } else if (k === 'delim') {
            const body = directSlot(el, '.nf-m-body')
            out.push({
              kind: 'delim',
              left: el.getAttribute('data-left') || '(',
              right: el.getAttribute('data-right') || ')',
              body: body ? readSlotFromDom(body) : []
            })
          } else if (k === 'binom') {
            const top = directSlot(el, '.nf-m-top')
            const bot = directSlot(el, '.nf-m-bot')
            out.push({
              kind: 'binom',
              top: top ? readSlotFromDom(top) : [],
              bottom: bot ? readSlotFromDom(bot) : []
            })
          } else if (k === 'matrix') {
            const env = (el.getAttribute('data-env') || 'pmatrix') as 'pmatrix'
            const cells = Array.from(el.querySelectorAll('.nf-m-cell')).filter(
              (cell) => cell.closest('.nf-m-node') === el
            ) as HTMLElement[]
            const rows: MathSlot[][] = []
            cells.forEach((cell) => {
              const r = parseInt(cell.getAttribute('data-row') || '0', 10)
              if (!rows[r]) rows[r] = []
              rows[r].push(readSlotFromDom(cell))
            })
            out.push({ kind: 'matrix', env, rows })
          }
        }
      }
    }
    return out
  }

  function currentTex(): string {
    if (!activeEd) return ''
    const raw = activeEd.querySelector('.nf-m-raw') as HTMLElement | null
    if (raw) return (raw.textContent || '').trim()
    const rootNodes: MathSlot = []
    for (let c = activeEd.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && (c as HTMLElement).classList.contains('nf-m-node')) {
        const fakeSlot = doc.createElement('span')
        fakeSlot.appendChild(c.cloneNode(true))
        const parsed = readSlotFromDom(fakeSlot)
        for (let i = 0; i < parsed.length; i++) rootNodes.push(parsed[i])
      } else if (c.nodeType === 1 && (c as HTMLElement).classList.contains('nf-m-slot')) {
        const parsed = readSlotFromDom(c as HTMLElement)
        for (let i = 0; i < parsed.length; i++) rootNodes.push(parsed[i])
      }
    }
    return options.ast.serialize(rootNodes).trim()
  }

  function syncTexAttr(): void {
    if (!activeEd) return
    const tex = currentTex()
    if (!tex) activeEd.removeAttribute('data-nf-tex')
    else activeEd.setAttribute('data-nf-tex', activeDisplay ? '$$' + tex + '$$' : '$' + tex + '$')
  }

  function slotsInEditor(): HTMLElement[] {
    if (!activeEd) return []
    return Array.from(activeEd.querySelectorAll('.nf-m-slot')) as HTMLElement[]
  }

  function focusSlot(slot: HTMLElement | null, edge: 'all' | 'start' | 'end' = 'all'): void {
    if (!slot) return
    caretHint = null
    const all = slotsInEditor()
    all.forEach((s) => s.classList.remove('nf-m-active'))
    slot.classList.add('nf-m-active')
    activeSlot = slot
    slot.focus()
    const sel = doc.getSelection()
    if (sel) {
      const r = doc.createRange()
      if (edge === 'start') {
        const first = slot.firstChild
        if (first && first.nodeType === 3) {
          const tv = first.nodeValue || ''
          r.setStart(first, tv.charAt(0) === '\u200B' ? 1 : 0)
        } else {
          r.setStart(slot, 0)
        }
        r.collapse(true)
      } else if (edge === 'end') {
        const last = slot.lastChild
        if (last && last.nodeType === 3) {
          r.setStart(last, (last.nodeValue || '').length)
        } else {
          r.setStart(slot, slot.childNodes.length)
        }
        r.collapse(true)
      } else {
        r.selectNodeContents(slot)
        if (!slot.textContent && !slot.querySelector('*')) r.collapse(false)
      }
      sel.removeAllRanges()
      sel.addRange(r)
    }
  }

  function isCaretAtSlotEdge(slot: HTMLElement, r: Range, edge: 'start' | 'end'): boolean {
    if (!slot.contains(r.startContainer)) return false
    let cur: Node | null = r.startContainer
    if (cur === slot) {
      const start = edge === 'start' ? 0 : r.endOffset
      const end = edge === 'start' ? r.startOffset : slot.childNodes.length
      for (let i = start; i < end; i++) {
        const ch = slot.childNodes[i]
        if (ch.nodeType === 3) {
          if ((ch.nodeValue || '').replace(/\u200B/g, '').length > 0) return false
        } else if (ch.nodeType === 1 && (ch as Element).classList.contains('nf-m-node')) {
          return false
        }
      }
      return true
    }
    if (cur.nodeType === 3) {
      const val = cur.nodeValue || ''
      const rem = edge === 'start' ? val.slice(0, r.startOffset) : val.slice(r.endOffset)
      if (rem.replace(/\u200B/g, '').length > 0) return false
    }
    while (cur && cur.parentNode !== slot) cur = cur.parentNode
    if (!cur) return false
    let sib = edge === 'start' ? cur.previousSibling : cur.nextSibling
    while (sib) {
      if (sib.nodeType === 3) {
        if ((sib.nodeValue || '').replace(/\u200B/g, '').length > 0) return false
      } else if (sib.nodeType === 1 && (sib as Element).classList.contains('nf-m-node')) {
        return false
      }
      sib = edge === 'start' ? sib.previousSibling : sib.nextSibling
    }
    return true
  }

  function getAdjacentChildNode(
    slot: HTMLElement,
    r: Range,
    dir: 'prev' | 'next'
  ): HTMLElement | null {
    if (!slot.contains(r.startContainer)) return null
    let childIdx = -1
    if (r.startContainer === slot) {
      childIdx = dir === 'next' ? r.startOffset : r.startOffset - 1
    } else {
      let cur: Node | null = r.startContainer
      while (cur && cur.parentNode !== slot) cur = cur.parentNode
      if (!cur) return null
      if (cur.nodeType === 3 && r.startContainer === cur) {
        const val = cur.nodeValue || ''
        if (dir === 'next') {
          if (val.slice(r.startOffset).replace(/\u200B/g, '').length > 0) return null
          childIdx = Array.prototype.indexOf.call(slot.childNodes, cur) + 1
        } else {
          if (val.slice(0, r.startOffset).replace(/\u200B/g, '').length > 0) return null
          childIdx = Array.prototype.indexOf.call(slot.childNodes, cur) - 1
        }
      } else {
        return null
      }
    }
    const step = dir === 'next' ? 1 : -1
    while (childIdx >= 0 && childIdx < slot.childNodes.length) {
      const node = slot.childNodes[childIdx]
      if (node.nodeType === 3) {
        if ((node.nodeValue || '').replace(/\u200B/g, '').length > 0) return null
        childIdx += step
        continue
      }
      if (node.nodeType === 1 && (node as Element).classList.contains('nf-m-node')) {
        return node as HTMLElement
      }
      return null
    }
    return null
  }

  function placeCaretAdjacentToNode(
    parentSlot: HTMLElement,
    refNode: Node,
    side: 'before' | 'after'
  ): void {
    let textNode = side === 'after' ? refNode.nextSibling : refNode.previousSibling
    if (!textNode || textNode.nodeType !== 3) {
      textNode = doc.createTextNode('\u200B')
      refNode.parentNode?.insertBefore(
        textNode,
        side === 'after' ? refNode.nextSibling : refNode
      )
    }
    slotsInEditor().forEach((s) => s.classList.remove('nf-m-active'))
    parentSlot.classList.add('nf-m-active')
    activeSlot = parentSlot
    caretHint = { slot: parentSlot, side }
    parentSlot.focus()
    const sel = doc.getSelection()
    if (!sel) return
    const nr = doc.createRange()
    const tv = textNode.nodeValue || ''
    if (side === 'after') {
      nr.setStart(textNode, tv.charAt(0) === '\u200B' ? 1 : 0)
    } else {
      nr.setStart(textNode, tv.length)
    }
    nr.collapse(true)
    sel.removeAllRanges()
    sel.addRange(nr)
  }

  function directNodeSlots(node: Element): HTMLElement[] {
    return (Array.from(node.querySelectorAll('.nf-m-slot')) as HTMLElement[]).filter(
      (s) => s.closest('.nf-m-node') === node
    )
  }

  function caretSideRelativeToChildNodes(slot: HTMLElement): 'before' | 'after' | 'none' {
    const childNodes = Array.from(slot.children).filter((ch) =>
      ch.classList.contains('nf-m-node')
    )
    if (!childNodes.length) return 'none'
    if (caretHint && caretHint.slot === slot) return caretHint.side
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount) return 'before'
    const r = sel.getRangeAt(0)
    if (!slot.contains(r.startContainer) || !r.collapsed) return 'before'
    const lastChild = childNodes[childNodes.length - 1]
    const lastNodeIdx = Array.prototype.indexOf.call(slot.childNodes, lastChild)
    let idxInSlot = -1
    if (r.startContainer === slot) {
      idxInSlot = r.startOffset
    } else {
      let cur: Node | null = r.startContainer
      while (cur && cur.parentNode !== slot) cur = cur.parentNode
      if (cur) idxInSlot = Array.prototype.indexOf.call(slot.childNodes, cur)
    }
    return idxInSlot > lastNodeIdx ? 'after' : 'before'
  }

  function stepOutToParentSlot(side: 'before' | 'after', onlyIfAtEdge = false): boolean {
    if (!activeEd || !activeSlot) return false
    const ownerNode = activeSlot.closest('.nf-m-node')
    const parentSlot =
      ownerNode && ownerNode.parentElement
        ? (ownerNode.parentElement.closest('.nf-m-slot') as HTMLElement | null)
        : null
    if (!ownerNode || !parentSlot || !activeEd.contains(parentSlot)) return false
    const nodeSlots = directNodeSlots(ownerNode)
    const edge = side === 'after' ? nodeSlots[nodeSlots.length - 1] : nodeSlots[0]
    if (edge !== activeSlot) return false
    if (onlyIfAtEdge && caretSideRelativeToChildNodes(activeSlot) === (side === 'after' ? 'before' : 'after')) {
      return false
    }
    placeCaretAdjacentToNode(parentSlot, ownerNode, side)
    return true
  }

  function moveSlot(step: number): void {
    const all = slotsInEditor()
    if (!all.length) return
    if (step > 0 && stepOutToParentSlot('after', true)) return
    if (step < 0 && stepOutToParentSlot('before', true)) return
    const idx = activeSlot ? all.indexOf(activeSlot) : 0
    let next = idx + step
    if (step > 0 && activeSlot && activeSlot.querySelector('.nf-m-slot')) {
      if (caretSideRelativeToChildNodes(activeSlot) === 'after') {
        // Curseur après les sous-éléments de la case parente : passer au bloc suivant (ex: dénominateur)
        let jump = idx + 1
        while (jump < all.length && activeSlot.contains(all[jump])) jump++
        next = jump
      }
    }
    if (next < 0) {
      focusSlot(all[0])
      return
    }
    if (next >= all.length) {
      commit()
      return
    }
    if (
      step < 0 &&
      next === 0 &&
      all[0].classList.contains('nf-m-lead') &&
      !(all[0].textContent || '').replace(/\u200B/g, '').trim() &&
      !all[0].querySelector('.nf-m-node')
    ) {
      focusSlot(all[1] || all[0])
      return
    }
    if (
      step > 0 &&
      next === all.length - 1 &&
      all[next].classList.contains('nf-m-trail') &&
      !(all[next].textContent || '').replace(/\u200B/g, '').trim() &&
      !all[next].querySelector('.nf-m-node')
    ) {
      commit()
      return
    }
    focusSlot(all[next])
  }

  function placeCaretAfter(el: Node): void {
    const parent = el.parentNode
    if (!parent) return
    const host =
      (el instanceof Element ? el.closest('[contenteditable="true"]') : null) ||
      (parent instanceof Element ? parent.closest('[contenteditable="true"]') : null) ||
      doc.body
    if (host && (host as HTMLElement).focus) {
      ;(host as HTMLElement).focus({ preventScroll: true })
    }
    const prev = el.previousSibling
    if (!prev || prev.nodeType !== 3) {
      const zwBefore = doc.createTextNode('\u200B')
      parent.insertBefore(zwBefore, el)
    }
    let next = el.nextSibling
    if (!next || next.nodeType !== 3) {
      const zw = doc.createTextNode('\u200B')
      parent.insertBefore(zw, next)
      next = zw
    }
    const sel = doc.getSelection()
    if (!sel) return
    const r = doc.createRange()
    const val = next.nodeValue || ''
    r.setStart(next, val.charAt(0) === '\u200B' ? 1 : 0)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
  }

  function commit(): void {
    if (!activeEd) return
    const ed = activeEd
    const disp = activeDisplay
    const tex = currentTex()
    activeEd = null
    activeSlot = null
    reportBusy()
    // Éditeur retiré de la page (contenu remplacé depuis le code) : rien à enregistrer
    if (!ed.isConnected) return
    if (!tex) {
      const parent = ed.parentNode
      ed.remove()
      if (
        parent &&
        parent.nodeType === 1 &&
        !(parent as Element).textContent &&
        !parent.firstChild
      ) {
        parent.appendChild(doc.createElement('br'))
      }
      options.onChange()
      return
    }
    options.beforeChange()
    const box = doc.createElement('mjx-container')
    box.setAttribute('contenteditable', 'false')
    box.setAttribute('jax', 'SVG')
    if (disp) box.setAttribute('display', 'true')
    box.setAttribute('data-nf-tex', disp ? '$$' + tex + '$$' : '$' + tex + '$')
    box.textContent = disp ? '$$' + tex + '$$' : '$' + tex + '$'
    ed.replaceWith(box)
    placeCaretAfter(box)
    options.renderMath(tex, disp, box)
    options.onChange()
  }

  function openAst(
    nodes: MathSlot,
    display: boolean,
    initialSlotIndex = 0,
    replaceEl?: Element
  ): void {
    if (!options.isEnabled()) return
    ensureStyle()
    if (activeEd) commit()
    options.beforeChange()

    const ed = doc.createElement('span')
    ed.className = 'nf-m-ed' + (display ? ' nf-m-disp' : '')
    ed.setAttribute(HELPER, 'true')
    ed.setAttribute('contenteditable', 'false')
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      if (n.kind === 'text') ed.appendChild(makeSlot([n], 'x'))
      else ed.appendChild(buildNodeEl(n))
    }
    if (ed.firstElementChild && !ed.firstElementChild.classList.contains('nf-m-slot')) {
      ed.insertBefore(makeSlot([], '', 'nf-m-trail nf-m-lead'), ed.firstElementChild)
    }
    if (ed.lastElementChild && !ed.lastElementChild.classList.contains('nf-m-slot')) {
      ed.appendChild(makeSlot([], '', 'nf-m-trail'))
    }

    if (replaceEl && replaceEl.parentNode) {
      replaceEl.replaceWith(ed)
    } else {
      const sel = doc.getSelection()
      const range = savedRange || (sel && sel.rangeCount ? sel.getRangeAt(0) : null)
      if (range && doc.body && doc.body.contains(range.startContainer)) {
        range.deleteContents()
        range.insertNode(ed)
      } else if (doc.body) {
        const p = doc.createElement('p')
        p.appendChild(ed)
        doc.body.appendChild(p)
      }
    }
    savedRange = null
    activeEd = ed
    activeDisplay = display
    syncTexAttr()
    undoStack = []
    redoStack = []
    lastSnapshotTex = currentTex()
    reportBusy()
    const slots = Array.from(
      ed.querySelectorAll('.nf-m-slot:not(.nf-m-lead):not(.nf-m-trail)')
    ) as HTMLElement[]
    const fallbackSlots = slots.length ? slots : slotsInEditor()
    focusSlot(fallbackSlots[Math.min(initialSlotIndex, Math.max(0, fallbackSlots.length - 1))] || null)
  }

  function openItem(item: MathCatalogItem, selectedText = ''): void {
    closePalette()
    // Si une case de l'éditeur visuel est déjà active, on insère au curseur (ou on enveloppe la sélection)
    if (activeEd && activeSlot && activeEd.contains(activeSlot)) {
      const slot = activeSlot
      const sel = doc.getSelection()
      const liveRange =
        sel && sel.rangeCount > 0 && slot.contains(sel.anchorNode) ? sel.getRangeAt(0) : null
      const rangeInSlot =
        savedRange && slot.contains(savedRange.startContainer) && slot.contains(savedRange.endContainer)
          ? savedRange
          : liveRange
      savedRange = null
      savedSelectedText = ''
      // Formule ouverte en TeX brut : on y écrit le TeX de l'élément (des cases visuelles au milieu du
      // texte faussaient le TeX enregistré)
      if (slot.classList.contains('nf-m-raw')) {
        if (rangeInSlot && sel) {
          slot.focus()
          sel.removeAllRanges()
          sel.addRange(rangeInSlot)
        }
        pasteContent('', item.tex + ' ')
        return
      }
      const hasSelInSlot =
        !!rangeInSlot &&
        !rangeInSlot.collapsed &&
        slot.contains(rangeInSlot.startContainer) &&
        slot.contains(rangeInSlot.endContainer)
      const isAccentWrapper =
        item.id === 'bar' ||
        item.id === 'overline' ||
        item.id === 'hat' ||
        item.id === 'vec' ||
        item.id === 'tilde'
      const isStructWrapper =
        isAccentWrapper ||
        item.id === 'sup' ||
        item.id === 'sub' ||
        item.id === 'subsup' ||
        item.id === 'frac' ||
        item.id === 'tfrac' ||
        item.id === 'sqrt' ||
        item.id === 'nthroot' ||
        item.id === 'abs' ||
        item.id === 'norm' ||
        item.id === 'parens' ||
        item.id === 'brackets' ||
        item.id === 'braces'

      let wrapInner: MathSlot | null = null
      let replaceWholeSlot = false
      if (isStructWrapper) {
        if (hasSelInSlot && rangeInSlot) {
          const extracted = rangeInSlot.extractContents()
          const tmp = doc.createElement('span')
          tmp.appendChild(extracted)
          wrapInner = readSlotFromDom(tmp)
        } else if (selectedText) {
          const parsedSel = options.ast.parse(
            selectedText.trim().replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '')
          )
          wrapInner = parsedSel && parsedSel.length ? parsedSel : [{ kind: 'text', value: selectedText }]
        } else if (isAccentWrapper) {
          const existing = readSlotFromDom(slot)
          if (existing.length) {
            wrapInner = existing
            replaceWholeSlot = true
          }
        }
      }

      const insertElInSlot = (el: HTMLElement): void => {
        if (replaceWholeSlot) {
          while (slot.firstChild) slot.removeChild(slot.firstChild)
          slot.appendChild(el)
        } else if (rangeInSlot && slot.contains(rangeInSlot.startContainer)) {
          if (!rangeInSlot.collapsed) rangeInSlot.deleteContents()
          rangeInSlot.insertNode(el)
        } else {
          slot.appendChild(el)
        }
        if (!el.previousSibling || el.previousSibling.nodeType !== 3) {
          slot.insertBefore(doc.createTextNode('\u200B'), el)
        }
        if (!el.nextSibling || el.nextSibling.nodeType !== 3) {
          slot.insertBefore(doc.createTextNode('\u200B'), el.nextSibling)
        }
      }

      if (isStructWrapper) {
        const inner = wrapInner || []
        let node: MathNode
        if (item.id === 'frac' || item.id === 'tfrac') {
          node = { kind: 'frac', num: inner, den: [], inline: item.id === 'tfrac' }
        } else if (item.id === 'sup') {
          node = { kind: 'script', base: inner, sup: [], sub: null }
        } else if (item.id === 'sub') {
          node = { kind: 'script', base: inner, sup: null, sub: [] }
        } else if (item.id === 'subsup') {
          node = { kind: 'script', base: inner, sup: [], sub: [] }
        } else if (item.id === 'sqrt') {
          node = { kind: 'sqrt', index: null, body: inner }
        } else if (item.id === 'nthroot') {
          node = { kind: 'sqrt', index: [], body: inner }
        } else if (item.id === 'abs') {
          node = { kind: 'delim', left: '|', right: '|', body: inner }
        } else if (item.id === 'norm') {
          node = { kind: 'delim', left: '‖', right: '‖', body: inner }
        } else if (item.id === 'parens') {
          node = { kind: 'delim', left: '(', right: ')', body: inner }
        } else if (item.id === 'brackets') {
          node = { kind: 'delim', left: '[', right: ']', body: inner }
        } else if (item.id === 'braces') {
          node = { kind: 'delim', left: '{', right: '}', body: inner }
        } else {
          const style = item.id === 'overline' ? 'bar' : (item.id as 'bar' | 'hat' | 'vec' | 'tilde')
          node = { kind: 'accent', style, body: inner }
        }
        const el = buildNodeEl(node)
        insertElInSlot(el)
        caretHint = null
        syncTexAttr()
        captureHistory()
        const targetSlots = Array.from(el.querySelectorAll('.nf-m-slot')) as HTMLElement[]
        const nextEmpty = targetSlots.find((s) => !(s.textContent || '').replace(/\u200B/g, '').trim())
        focusSlot(nextEmpty || targetSlots[0] || slot)
        return
      }

      if (item.id === 'sum' || item.id === 'prod' || item.id === 'int' || item.id === 'lim') {
        const node: MathNode =
          item.id === 'lim'
            ? { kind: 'lim', sub: [], body: [] }
            : {
                kind: 'bigop',
                op: item.id === 'sum' ? '\\sum' : item.id === 'prod' ? '\\prod' : '\\int',
                upper: [],
                lower: [],
                body: []
              }
        const el = buildNodeEl(node)
        insertElInSlot(el)
        caretHint = null
        syncTexAttr()
        captureHistory()
        const firstNewSlot = el.querySelector('.nf-m-slot') as HTMLElement | null
        focusSlot(firstNewSlot || slot)
        return
      }

      if (
        !item.structured &&
        item.category !== 'Formules Stats' &&
        activeEd.querySelectorAll('.nf-m-sym').length === 1 &&
        !activeEd.querySelector('.nf-m-node:not(.nf-m-sym)') &&
        !slotsInEditor().some((s) => (s.textContent || '').replace(/\u200B/g, '').trim())
      ) {
        // Éditeur ouvert sur un symbole simple (ex: ≥) : remplacer directement par le nouveau symbole
        const symEl = activeEd.querySelector('.nf-m-sym') as HTMLElement
        symEl.setAttribute('data-tex', item.tex)
        symEl.textContent = item.preview || item.tex
        syncTexAttr()
        captureHistory()
        commit()
        return
      }

      const parsed = options.ast.parse(item.tex)
      if (parsed && parsed.length) {
        let firstNewSlot: HTMLElement | null = null
        let lastEl: HTMLElement | null = null
        for (let i = 0; i < parsed.length; i++) {
          const el = buildNodeEl(parsed[i])
          if (!firstNewSlot) firstNewSlot = el.querySelector('.nf-m-slot') as HTMLElement | null
          if (!lastEl) {
            insertElInSlot(el)
          } else {
            lastEl.parentNode?.insertBefore(el, lastEl.nextSibling)
            if (!el.nextSibling || el.nextSibling.nodeType !== 3) {
              el.parentNode?.insertBefore(doc.createTextNode('\u200B'), el.nextSibling)
            }
          }
          lastEl = el
        }
        caretHint = null
        syncTexAttr()
        captureHistory()
        if (firstNewSlot) focusSlot(firstNewSlot)
        else if (lastEl) placeCaretAdjacentToNode(slot, lastEl, 'after')
        return
      }
      // TeX que les cases ne savent pas relire : inséré tel quel comme un seul symbole. Jamais de
      // retombée dans l'insertion hors éditeur (elle posait une formule dans la case ouverte)
      if (item.tex.trim()) {
        const el = buildNodeEl({
          kind: 'symbol',
          tex: item.tex.trim(),
          label: item.preview || item.tex
        })
        insertElInSlot(el)
        caretHint = null
        syncTexAttr()
        captureHistory()
        placeCaretAdjacentToNode(slot, el, 'after')
      }
      return
    }

    // Symbole simple (ex. π, ρ, σ, ℱ) hors éditeur -> inséré et rendu aussitôt
    if (!item.structured && item.category !== 'Formules Stats') {
      const sel = doc.getSelection()
      const range = savedRange || (sel && sel.rangeCount ? sel.getRangeAt(0) : null)
      if (!range || !doc.body || !doc.body.contains(range.startContainer)) return
      options.beforeChange()
      const box = doc.createElement('mjx-container')
      box.setAttribute('contenteditable', 'false')
      box.setAttribute('jax', 'SVG')
      box.setAttribute('data-nf-tex', '$' + item.tex + '$')
      box.textContent = '$' + item.tex + '$'
      range.deleteContents()
      range.insertNode(box)
      savedRange = null
      placeCaretAfter(box)
      options.renderMath(item.tex, false, box)
      options.onChange()
      return
    }

    // Structure multi-zones : on remplace les exemples génériques par des cases vides prêtes à taper
    let ast: MathSlot | null = null
    let initialSlot = 0
    let baseTxt: MathSlot = []
    if (selectedText) {
      const trimmedSel = selectedText.trim()
      const isTexWrapped =
        (trimmedSel.startsWith('$$') && trimmedSel.endsWith('$$')) ||
        (trimmedSel.startsWith('$') && trimmedSel.endsWith('$'))
      if (isTexWrapped) {
        const innerTex = trimmedSel.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '')
        const parsedSel = options.ast.parse(innerTex)
        baseTxt = parsedSel && parsedSel.length ? parsedSel : [{ kind: 'text', value: selectedText }]
      } else {
        baseTxt = [{ kind: 'text', value: selectedText }]
      }
    }
    if (item.id === 'frac' || item.id === 'tfrac') {
      ast = [{ kind: 'frac', num: baseTxt, den: [], inline: item.id === 'tfrac' }]
      initialSlot = selectedText ? 1 : 0
    } else if (item.id === 'sum' || item.id === 'prod' || item.id === 'int') {
      const op = item.id === 'sum' ? '\\sum' : item.id === 'prod' ? '\\prod' : '\\int'
      ast = [{ kind: 'bigop', op, upper: [], lower: [], body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'lim') {
      ast = [{ kind: 'lim', sub: [], body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'sup') {
      ast = [{ kind: 'script', base: baseTxt, sup: [], sub: null }]
      initialSlot = selectedText ? 1 : 0
    } else if (item.id === 'sub') {
      ast = [{ kind: 'script', base: baseTxt, sup: null, sub: [] }]
      initialSlot = selectedText ? 1 : 0
    } else if (item.id === 'subsup') {
      ast = [{ kind: 'script', base: baseTxt, sup: [], sub: [] }]
      initialSlot = selectedText ? 1 : 0
    } else if (
      item.id === 'bar' ||
      item.id === 'overline' ||
      item.id === 'hat' ||
      item.id === 'vec' ||
      item.id === 'tilde'
    ) {
      const style = item.id === 'overline' ? 'bar' : (item.id as 'bar' | 'hat' | 'vec' | 'tilde')
      ast = [{ kind: 'accent', style, body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'sqrt') {
      ast = [{ kind: 'sqrt', index: null, body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'nthroot') {
      ast = [{ kind: 'sqrt', index: [], body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'abs') {
      ast = [{ kind: 'delim', left: '|', right: '|', body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'norm') {
      ast = [{ kind: 'delim', left: '‖', right: '‖', body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'parens') {
      ast = [{ kind: 'delim', left: '(', right: ')', body: baseTxt }]
      initialSlot = 0
    } else if (item.id === 'binom') {
      ast = [{ kind: 'binom', top: baseTxt, bottom: [] }]
      initialSlot = selectedText ? 1 : 0
    } else {
      ast = options.ast.parse(item.tex)
    }

    if (ast) {
      openAst(ast, !!item.display, initialSlot)
    }
  }

  function wrapSelection(kind: 'sup' | 'sub' | 'bar' | 'frac', selectedText: string): void {
    const item = options.catalog.find((i) => i.id === kind)
    if (item) openItem(item, selectedText)
  }

  function openFromContainer(container: Element): void {
    if (!options.isEnabled()) return
    const raw = (container.getAttribute('data-nf-tex') || '').trim()
    if (!raw) return
    const isDisp = raw.indexOf('$$') === 0 || raw.indexOf('\\[') === 0
    const inner = raw
      .replace(/^\$\$|\$\$$/g, '')
      .replace(/^\\\[|\\\]$/g, '')
      .replace(/^\\\(|\\\)$/g, '')
      .replace(/^\$|\$$/g, '')
    const parsed = options.ast.parse(inner)
    if (parsed && parsed.length) {
      openAst(parsed, isDisp, 0, container)
      return
    }
    // Fallback champ TeX brut si macro exotique
    ensureStyle()
    if (activeEd) commit()
    options.beforeChange()
    const ed = doc.createElement('span')
    ed.className = 'nf-m-ed' + (isDisp ? ' nf-m-disp' : '')
    ed.setAttribute(HELPER, 'true')
    ed.setAttribute('contenteditable', 'false')
    const rawSlot = makeRawSlot(inner)
    ed.appendChild(rawSlot)
    container.replaceWith(ed)
    activeEd = ed
    activeDisplay = isDisp
    syncTexAttr()
    reportBusy()
    focusSlot(rawSlot)
  }

  // ---------- Palette flottante ----------
  function closePalette(): void {
    if (paletteEl) paletteEl.remove()
    paletteEl = null
    reportBusy()
  }

  /** Palette fermée sans choix (Échap, clic ailleurs) : oublier la position mémorisée à son ouverture,
   * sinon un symbole inséré plus tard (bouton ×) partait à cet ancien endroit. */
  function dismissPalette(): void {
    closePalette()
    savedRange = null
    savedSelectedText = ''
  }

  function renderPaletteList(): void {
    if (!paletteEl) return
    const list = paletteEl.querySelector('.nf-mm-list') as HTMLElement | null
    if (!list) return
    paletteItems = options.search(options.catalog, paletteQuery, paletteCat)
    if (!paletteItems.length) {
      list.innerHTML = '<div class="nf-mm-none">Aucun élément trouvé</div>'
      return
    }
    if (paletteIdx >= paletteItems.length) paletteIdx = 0
    list.innerHTML = ''
    paletteItems.forEach((it, idx) => {
      const row = doc.createElement('div')
      row.className = 'nf-mm-item' + (idx === paletteIdx ? ' active' : '')
      row.setAttribute('data-math-id', it.id)
      row.setAttribute('data-idx', String(idx))
      row.innerHTML =
        '<span class="nf-mm-prev"></span><div><div class="nf-mm-name"></div><div class="nf-mm-desc"></div></div>'
      row.querySelector('.nf-mm-prev')!.textContent = it.preview
      row.querySelector('.nf-mm-name')!.textContent = it.name
      row.querySelector('.nf-mm-desc')!.textContent = it.description
      list.appendChild(row)
    })
  }

  function setPaletteActive(nextIdx: number): void {
    if (!paletteItems.length || !paletteEl) return
    paletteIdx = ((nextIdx % paletteItems.length) + paletteItems.length) % paletteItems.length
    const rows = paletteEl.querySelectorAll('.nf-mm-item')
    for (let i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('active', i === paletteIdx)
    }
    const activeRow = rows[paletteIdx] as HTMLElement | undefined
    if (activeRow && activeRow.scrollIntoView) activeRow.scrollIntoView({ block: 'nearest' })
  }

  function openPalette(anchor?: { left: number; top: number } | null): void {
    if (!options.isEnabled()) return
    ensureStyle()
    closePalette()
    const sel = doc.getSelection()
    if (activeEd && activeSlot && sel && sel.rangeCount && activeSlot.contains(sel.anchorNode)) {
      savedRange = sel.getRangeAt(0).cloneRange()
      savedSelectedText = sel.toString()
    } else if (!activeEd && sel && sel.rangeCount && doc.body && doc.body.contains(sel.anchorNode)) {
      savedRange = sel.getRangeAt(0).cloneRange()
      savedSelectedText = sel.toString()
    } else {
      savedRange = null
      savedSelectedText = ''
    }

    let rect = anchor || null
    if (!rect && savedRange) {
      const r = savedRange.getBoundingClientRect()
      if (r && (r.left || r.top)) rect = { left: r.left, top: r.bottom + 6 }
    }
    if (!rect && activeSlot) {
      const r = activeSlot.getBoundingClientRect()
      rect = { left: r.left, top: r.bottom + 6 }
    }

    paletteQuery = ''
    paletteCat = 'Tout'
    paletteIdx = 0

    const p = doc.createElement('div')
    p.className = 'nf-math-menu'
    p.setAttribute(HELPER, 'true')
    p.setAttribute('contenteditable', 'false')

    const head = doc.createElement('div')
    head.className = 'nf-mm-head'
    const input = doc.createElement('input')
    input.type = 'text'
    input.placeholder = 'Chercher : indice, puissance, haut et bas, ro, ecart type, f fantaisie…'
    input.setAttribute('aria-label', 'Chercher un élément mathématique')
    input.setAttribute('spellcheck', 'false')
    head.appendChild(input)

    const cats = doc.createElement('div')
    cats.className = 'nf-mm-cats'
    const catNames = [
      'Tout',
      'Structures',
      'Stats & Probabilités',
      'Lettres grecques',
      'Fantaisie & Ensembles',
      'Opérateurs & Logique',
      'Formules Stats'
    ]
    catNames.forEach((c) => {
      const b = doc.createElement('button')
      b.type = 'button'
      b.className = 'nf-mm-cat' + (c === paletteCat ? ' on' : '')
      b.setAttribute('data-cat', c)
      b.textContent = c
      cats.appendChild(b)
    })
    head.appendChild(cats)
    p.appendChild(head)

    const list = doc.createElement('div')
    list.className = 'nf-mm-list'
    p.appendChild(list)

    const foot = doc.createElement('div')
    foot.className = 'nf-mm-foot'
    foot.innerHTML =
      '<span><kbd>↑</kbd><kbd>↓</kbd>choisir</span>' +
      '<span><kbd>Entrée</kbd>insérer</span>' +
      '<span><kbd>Tab</kbd>haut → bas</span>' +
      '<span><kbd>Échap</kbd>fermer</span>'
    p.appendChild(foot)

    doc.documentElement.appendChild(p)
    paletteEl = p
    renderPaletteList()

    const vw = view ? view.innerWidth : 1000
    const vh = view ? view.innerHeight : 800
    const x = rect ? rect.left : 80
    const y = rect ? rect.top : 80
    p.style.left = Math.max(6, Math.min(x, vw - (p.offsetWidth || 430) - 8)) + 'px'
    p.style.top = Math.max(6, Math.min(y, vh - (p.offsetHeight || 360) - 8)) + 'px'
    reportBusy()
    input.focus()
  }

  // ---------- Événements ----------
  doc.addEventListener(
    'focusin',
    (e: FocusEvent) => {
      if (!activeEd) return
      const t = e.target as Element | null
      if (!t || !activeEd.contains(t)) return
      const slot = t.closest('.nf-m-slot') as HTMLElement | null
      if (slot && slot !== activeSlot) {
        slotsInEditor().forEach((s) => s.classList.remove('nf-m-active'))
        slot.classList.add('nf-m-active')
        activeSlot = slot
      }
    },
    true
  )

  doc.addEventListener(
    'input',
    (e: Event) => {
      if (paletteEl && e.target && paletteEl.contains(e.target as Node)) {
        const inp = paletteEl.querySelector('input') as HTMLInputElement | null
        if (inp) {
          paletteQuery = inp.value
          paletteIdx = 0
          renderPaletteList()
        }
        return
      }
      if (activeEd && e.target && activeEd.contains(e.target as Node)) {
        caretHint = null
        syncTexAttr()
        captureHistory()
      }
    },
    true
  )

  doc.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (paletteEl) {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopImmediatePropagation()
          dismissPalette()
          return
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          e.stopImmediatePropagation()
          setPaletteActive(paletteIdx + 1)
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          e.stopImmediatePropagation()
          setPaletteActive(paletteIdx - 1)
          return
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault()
          e.stopImmediatePropagation()
          const chosen = paletteItems[paletteIdx]
          if (chosen) openItem(chosen, savedSelectedText)
          return
        }
        if (e.target && paletteEl.contains(e.target as Node)) {
          e.stopPropagation()
        }
        return
      }

      if (!activeEd) return
      const target = e.target as Node | null
      if (!target || !activeEd.contains(target)) return

      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        commit()
        return
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        e.stopImmediatePropagation()
        moveSlot(e.shiftKey ? -1 : 1)
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopImmediatePropagation()
        moveSlot(1)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopImmediatePropagation()
        moveSlot(-1)
        return
      }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && activeSlot) {
        const sel = doc.getSelection()
        if (sel && sel.rangeCount && sel.isCollapsed) {
          const r = sel.getRangeAt(0)
          const dir = e.key === 'ArrowRight' ? 'next' : 'prev'
          const adjChild = getAdjacentChildNode(activeSlot, r, dir)
          if (adjChild) {
            const innerSlots = (
              Array.from(adjChild.querySelectorAll('.nf-m-slot')) as HTMLElement[]
            )
            e.preventDefault()
            e.stopImmediatePropagation()
            if (innerSlots.length) {
              focusSlot(
                dir === 'next' ? innerSlots[0] : innerSlots[innerSlots.length - 1],
                dir === 'next' ? 'start' : 'end'
              )
            } else {
              placeCaretAdjacentToNode(activeSlot, adjChild, dir === 'next' ? 'after' : 'before')
            }
            return
          }
          if (e.key === 'ArrowRight') {
            if (isCaretAtSlotEdge(activeSlot, r, 'end')) {
              if (stepOutToParentSlot('after')) {
                e.preventDefault()
                e.stopImmediatePropagation()
                return
              }
              const all = slotsInEditor()
              const idx = all.indexOf(activeSlot)
              let nextIdx = idx + 1
              while (nextIdx < all.length && activeSlot.contains(all[nextIdx])) nextIdx++
              if (idx >= 0 && nextIdx < all.length) {
                e.preventDefault()
                e.stopImmediatePropagation()
                focusSlot(all[nextIdx], 'start')
                return
              }
            }
          } else {
            if (isCaretAtSlotEdge(activeSlot, r, 'start')) {
              if (stepOutToParentSlot('before')) {
                e.preventDefault()
                e.stopImmediatePropagation()
                return
              }
              const all = slotsInEditor()
              const idx = all.indexOf(activeSlot)
              if (idx > 0) {
                e.preventDefault()
                e.stopImmediatePropagation()
                let prevTarget = all[idx - 1]
                const myOwner = activeSlot.closest('.nf-m-node')
                if (myOwner) {
                  let anc = prevTarget.parentElement?.closest('.nf-m-slot') as HTMLElement | null
                  while (anc && myOwner.contains(anc)) {
                    prevTarget = anc
                    anc = anc.parentElement?.closest('.nf-m-slot') as HTMLElement | null
                  }
                }
                focusSlot(prevTarget, 'end')
                return
              }
            }
          }
        }
      }
      if (
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        activeSlot &&
        !activeSlot.classList.contains('nf-m-raw') &&
        (e.key === '(' || e.key === '[' || e.key === '{')
      ) {
        const pairMap: Record<string, string> = { '(': ')', '[': ']', '{': '}' }
        const left = e.key
        const right = pairMap[left]
        e.preventDefault()
        e.stopImmediatePropagation()
        const sel = doc.getSelection()
        const r = sel && sel.rangeCount && activeSlot.contains(sel.getRangeAt(0).startContainer)
          ? sel.getRangeAt(0)
          : null
        let bodyNodes: MathSlot = []
        if (r && !r.collapsed && activeSlot.contains(r.endContainer)) {
          const extracted = r.extractContents()
          const tmp = doc.createElement('span')
          tmp.appendChild(extracted)
          bodyNodes = readSlotFromDom(tmp)
        }
        const el = buildNodeEl({ kind: 'delim', left, right, body: bodyNodes })
        if (r) {
          r.insertNode(el)
        } else {
          activeSlot.appendChild(el)
        }
        if (!el.previousSibling || el.previousSibling.nodeType !== 3) {
          activeSlot.insertBefore(doc.createTextNode('\u200B'), el)
        }
        if (!el.nextSibling || el.nextSibling.nodeType !== 3) {
          activeSlot.insertBefore(doc.createTextNode('\u200B'), el.nextSibling)
        }
        caretHint = null
        syncTexAttr()
        captureHistory()
        const bodySlot = directSlot(el, '.nf-m-body')
        if (bodySlot) focusSlot(bodySlot, bodyNodes.length ? 'end' : 'all')
        return
      }
      if (
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        activeSlot &&
        !activeSlot.classList.contains('nf-m-raw') &&
        (e.key === ')' || e.key === ']' || e.key === '}')
      ) {
        const delimOwner = activeSlot.closest('.nf-m-node[data-kind="delim"]')
        if (delimOwner && delimOwner.getAttribute('data-right') === e.key && directSlot(delimOwner, '.nf-m-body') === activeSlot) {
          const sel = doc.getSelection()
          if (sel && sel.rangeCount && sel.isCollapsed) {
            const r = sel.getRangeAt(0)
            if (isCaretAtSlotEdge(activeSlot, r, 'end')) {
              e.preventDefault()
              e.stopImmediatePropagation()
              stepOutToParentSlot('after')
              return
            }
          }
        }
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && activeSlot) {
        const sel = doc.getSelection()
        if (sel && sel.rangeCount && sel.isCollapsed) {
          const r = sel.getRangeAt(0)
          const isLeadOrTrail =
            activeSlot.classList.contains('nf-m-lead') || activeSlot.classList.contains('nf-m-trail')
          const emptySlot = !(activeSlot.textContent || '').replace(/\u200B/g, '') && !activeSlot.querySelector('.nf-m-node')
          if (e.key === 'Backspace' && emptySlot) {
            const delimOwner = activeSlot.closest('.nf-m-node[data-kind="delim"]')
            if (delimOwner && directSlot(delimOwner, '.nf-m-body') === activeSlot && delimOwner.parentElement) {
              const pSlot = delimOwner.parentElement.closest('.nf-m-slot') as HTMLElement | null
              if (pSlot && activeEd.contains(pSlot)) {
                e.preventDefault()
                e.stopImmediatePropagation()
                const prevSib = delimOwner.previousSibling
                delimOwner.remove()
                if (prevSib && pSlot.contains(prevSib)) {
                  const nr = doc.createRange()
                  if (prevSib.nodeType === 3) nr.setStart(prevSib, (prevSib.nodeValue || '').length)
                  else nr.setStartAfter(prevSib)
                  nr.collapse(true)
                  sel.removeAllRanges()
                  sel.addRange(nr)
                  slotsInEditor().forEach((s) => s.classList.remove('nf-m-active'))
                  pSlot.classList.add('nf-m-active')
                  activeSlot = pSlot
                  pSlot.focus()
                } else {
                  focusSlot(pSlot, 'start')
                }
                syncTexAttr()
                captureHistory()
                return
              }
            }
          }
          if (isLeadOrTrail && emptySlot) {
            const sib =
              e.key === 'Backspace' ? activeSlot.previousElementSibling : activeSlot.nextElementSibling
            if (sib && sib.classList.contains('nf-m-node')) {
              e.preventDefault()
              e.stopImmediatePropagation()
              sib.remove()
              syncTexAttr()
              captureHistory()
              if (!currentTex()) {
                const ed = activeEd
                activeEd = null
                activeSlot = null
                reportBusy()
                ed.remove()
                options.onChange()
              }
              return
            }
          }
          // Dans une case : supprimer un sous-élément adjacent (ex: ≥ ou xᵢ) s'il n'y a que \u200B devant
          if (r.startContainer.nodeType === 3 && !(r.startContainer.nodeValue || '').replace(/\u200B/g, '')) {
            const adj =
              e.key === 'Backspace'
                ? r.startContainer.previousSibling
                : r.startContainer.nextSibling
            if (adj && adj.nodeType === 1 && (adj as Element).classList.contains('nf-m-node')) {
              e.preventDefault()
              e.stopImmediatePropagation()
              adj.remove()
              syncTexAttr()
              captureHistory()
              return
            }
          }
        }
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (e.shiftKey) {
          const next = redoStack.pop()
          if (next) {
            undoStack.push({ tex: currentTex(), slotIdx: currentSlotIndex() })
            applyHistoryEntry(next)
          }
          return
        }
        const prev = undoStack.pop()
        if (prev) {
          redoStack.push({ tex: currentTex(), slotIdx: currentSlotIndex() })
          applyHistoryEntry(prev)
          return
        }
        // Aucun historique interne restant : ne supprimer l'élément que si toutes ses cases sont vides
        const allEmpty = slotsInEditor().every(
          (s) => !(s.textContent || '').trim() && !s.querySelector('.nf-m-node')
        )
        if (!currentTex() || allEmpty) {
          const ed = activeEd
          activeEd = null
          activeSlot = null
          reportBusy()
          const parent = ed.parentNode
          ed.remove()
          if (
            parent &&
            parent.nodeType === 1 &&
            !(parent as Element).textContent &&
            !parent.firstChild
          ) {
            parent.appendChild(doc.createElement('br'))
          }
          options.onChange()
        }
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        e.stopImmediatePropagation()
        const next = redoStack.pop()
        if (next) {
          undoStack.push({ tex: currentTex(), slotIdx: currentSlotIndex() })
          applyHistoryEntry(next)
        }
        return
      }
    },
    true
  )

  doc.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      downPt = { x: e.clientX, y: e.clientY }
      const target = e.target as Element | null
      if (paletteEl) {
        if (target && paletteEl.contains(target)) {
          e.stopImmediatePropagation()
          const catBtn = target.closest('.nf-mm-cat')
          if (catBtn) {
            e.preventDefault()
            paletteCat = catBtn.getAttribute('data-cat') || 'Tout'
            paletteIdx = 0
            const allCats = paletteEl.querySelectorAll('.nf-mm-cat')
            for (let i = 0; i < allCats.length; i++) {
              allCats[i].classList.toggle('on', allCats[i] === catBtn)
            }
            renderPaletteList()
            return
          }
          const itemEl = target.closest('.nf-mm-item')
          if (itemEl) {
            e.preventDefault()
            const idx = parseInt(itemEl.getAttribute('data-idx') || '0', 10)
            if (paletteItems[idx]) openItem(paletteItems[idx], savedSelectedText)
            return
          }
          return
        }
        dismissPalette()
      }

      if (activeEd) {
        if (target && (activeEd.contains(target) || target.closest('.nf-fmt'))) {
          const slot = target.closest('.nf-m-slot') as HTMLElement | null
          const delimTarget = target.closest('.nf-m-node[data-kind="delim"]') as HTMLElement | null
          if (delimTarget && (!slot || !delimTarget.contains(slot))) {
            const innerBody = directSlot(delimTarget, '.nf-m-body')
            if (innerBody) {
              e.preventDefault()
              const rect = delimTarget.getBoundingClientRect()
              focusSlot(innerBody, e.clientX < rect.left + rect.width / 2 ? 'start' : 'end')
              return
            }
          }
          // Clic sur un nœud hors de ses cases (barre de fraction, √, espace entre x et son exposant) :
          // curseur juste avant ou juste après lui, du côté du clic
          const nodeHit = target.closest('.nf-m-node') as HTMLElement | null
          if (
            nodeHit &&
            activeEd.contains(nodeHit) &&
            !nodeHit.classList.contains('nf-m-sym') &&
            (!slot || !nodeHit.contains(slot))
          ) {
            e.preventDefault()
            const rect = nodeHit.getBoundingClientRect()
            const side: 'before' | 'after' =
              e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
            const parentSlot = nodeHit.parentElement
              ? (nodeHit.parentElement.closest('.nf-m-slot') as HTMLElement | null)
              : null
            if (parentSlot && activeEd.contains(parentSlot)) {
              placeCaretAdjacentToNode(parentSlot, nodeHit, side)
            } else {
              // Nœud à la racine de la formule : case d'avant ou d'après (toujours présentes)
              const sib =
                side === 'after' ? nodeHit.nextElementSibling : nodeHit.previousElementSibling
              if (sib && sib.classList.contains('nf-m-slot')) {
                focusSlot(sib as HTMLElement, side === 'after' ? 'start' : 'end')
              }
            }
            return
          }
          if (slot) {
            slotsInEditor().forEach((s) => s.classList.remove('nf-m-active'))
            slot.classList.add('nf-m-active')
            activeSlot = slot
            if (target === slot) {
              const childNodes = Array.from(slot.children).filter((ch) =>
                ch.classList.contains('nf-m-node')
              ) as HTMLElement[]
              if (childNodes.length) {
                const caretFn = (
                  doc as Document & {
                    caretRangeFromPoint?: (x: number, y: number) => Range | null
                  }
                ).caretRangeFromPoint
                const hit = caretFn ? caretFn.call(doc, e.clientX, e.clientY) : null
                const hitVisibleText =
                  hit &&
                  slot.contains(hit.startContainer) &&
                  hit.startContainer.nodeType === 3 &&
                  (hit.startContainer.nodeValue || '').replace(/\u200B/g, '').length > 0
                if (!hitVisibleText) {
                  e.preventDefault()
                  const firstRect = childNodes[0].getBoundingClientRect()
                  if (e.clientX <= firstRect.left) {
                    placeCaretAdjacentToNode(slot, childNodes[0], 'before')
                  } else {
                    let chosen = childNodes[childNodes.length - 1]
                    for (let i = 0; i < childNodes.length; i++) {
                      if (e.clientX < childNodes[i].getBoundingClientRect().left) {
                        chosen = childNodes[Math.max(0, i - 1)]
                        break
                      }
                    }
                    placeCaretAdjacentToNode(slot, chosen, 'after')
                  }
                }
              }
            }
          }
          return
        }
        commit()
      }
    },
    true
  )

  doc.addEventListener(
    'click',
    (e: MouseEvent) => {
      if (e.button !== 0 || activeEd || paletteEl) return
      const target = e.target as Element | null
      if (!target || !options.isEnabled()) return
      if (downPt && (Math.abs(e.clientX - downPt.x) > 4 || Math.abs(e.clientY - downPt.y) > 4)) {
        downPt = null
        return
      }
      downPt = null
      const sel = doc.getSelection()
      if (sel && !sel.isCollapsed) return
      const mjx = target.closest('mjx-container[data-nf-tex]')
      if (mjx) {
        e.preventDefault()
        e.stopPropagation()
        openFromContainer(mjx)
      }
    },
    true
  )

  function insertSymbol(tex: string, label?: string): void {
    if (!options.isEnabled()) return
    const cleanTex = (tex || '').trim()
    if (!cleanTex) return
    if (activeEd && activeSlot && activeEd.contains(activeSlot)) {
      if (activeSlot.classList.contains('nf-m-raw')) {
        pasteContent('', cleanTex + ' ')
        return
      }
      const el = buildNodeEl({ kind: 'symbol', tex: cleanTex, label: label || cleanTex })
      const sel = doc.getSelection()
      const range =
        sel && sel.rangeCount && activeSlot.contains(sel.getRangeAt(0).startContainer)
          ? sel.getRangeAt(0)
          : null
      if (range) {
        if (!range.collapsed) range.deleteContents()
        range.insertNode(el)
      } else {
        activeSlot.appendChild(el)
      }
      if (!el.previousSibling || el.previousSibling.nodeType !== 3) {
        activeSlot.insertBefore(doc.createTextNode('\u200B'), el)
      }
      if (!el.nextSibling || el.nextSibling.nodeType !== 3) {
        activeSlot.insertBefore(doc.createTextNode('\u200B'), el.nextSibling)
      }
      placeCaretAdjacentToNode(activeSlot, el, 'after')
      caretHint = null
      syncTexAttr()
      captureHistory()
      options.onChange()
      return
    }

    ensureStyle()
    options.beforeChange()
    const box = doc.createElement('mjx-container')
    box.setAttribute('contenteditable', 'false')
    box.setAttribute('jax', 'SVG')
    box.setAttribute('data-nf-tex', '$' + cleanTex + '$')
    box.textContent = label || '$' + cleanTex + '$'
    const sel = doc.getSelection()
    const range =
      savedRange ||
      (sel && sel.rangeCount && doc.body && doc.body.contains(sel.getRangeAt(0).startContainer)
        ? sel.getRangeAt(0)
        : null)
    if (range && doc.body && doc.body.contains(range.startContainer)) {
      if (!range.collapsed) range.deleteContents()
      range.insertNode(box)
    } else if (doc.body) {
      const p = doc.createElement('p')
      p.appendChild(box)
      doc.body.appendChild(p)
    }
    savedRange = null
    placeCaretAfter(box)
    options.renderMath(cleanTex, false, box)
    options.onChange()
  }

  function copySelection(e: ClipboardEvent, isCut: boolean): boolean {
    if (!activeEd) return false
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount || sel.isCollapsed) return false
    const r = sel.getRangeAt(0)
    if (!activeEd.contains(r.commonAncestorContainer)) return false
    const frag = r.cloneContents()
    const hasStructNode = !!(frag.querySelector && frag.querySelector('.nf-m-node, .nf-m-slot'))
    const ownerNode =
      r.commonAncestorContainer.nodeType === 1
        ? (r.commonAncestorContainer as Element).closest('.nf-m-node')
        : r.commonAncestorContainer.parentElement?.closest('.nf-m-node') || null
    const ownerSlot =
      r.commonAncestorContainer.nodeType === 1
        ? (r.commonAncestorContainer as Element).closest('.nf-m-slot')
        : r.commonAncestorContainer.parentElement?.closest('.nf-m-slot') || null
    // Texte brut seul dans une case sans sous-élément mathématique : laisser le navigateur copier tel quel
    if (!hasStructNode && ownerSlot && (!ownerNode || ownerSlot.contains(ownerNode))) {
      return false
    }

    const tmp = doc.createElement('span')
    tmp.appendChild(frag)
    let serialized = ''
    if (tmp.querySelector('.nf-m-slot') && !tmp.querySelector('.nf-m-node')) {
      // Sélection à l'intérieur d'une structure dont les bornes englobent uniquement ses cases :
      // si la sélection couvre tout le nœud parent, sérialiser ce nœud entier
      if (ownerNode && activeEd.contains(ownerNode)) {
        const wrap = doc.createElement('span')
        wrap.appendChild(ownerNode.cloneNode(true))
        serialized = options.ast.serialize(readSlotFromDom(wrap)).trim()
      }
    } else if (
      ownerNode &&
      activeEd.contains(ownerNode) &&
      (!ownerSlot || !ownerSlot.contains(ownerNode))
    ) {
      const wrap = doc.createElement('span')
      wrap.appendChild(ownerNode.cloneNode(true))
      serialized = options.ast.serialize(readSlotFromDom(wrap)).trim()
    }
    if (!serialized) {
      serialized = options.ast.serialize(readSlotFromDom(tmp)).trim()
    }
    if (!serialized) serialized = currentTex()
    if (!serialized) return false

    const wrapped = activeDisplay ? '$$' + serialized + '$$' : '$' + serialized + '$'
    const mjxHtml = doc.createElement('mjx-container')
    mjxHtml.setAttribute('contenteditable', 'false')
    mjxHtml.setAttribute('jax', 'SVG')
    if (activeDisplay) mjxHtml.setAttribute('display', 'true')
    mjxHtml.setAttribute('data-nf-tex', wrapped)
    mjxHtml.textContent = wrapped

    if (e.clipboardData) {
      e.preventDefault()
      e.stopPropagation()
      e.clipboardData.setData('text/html', mjxHtml.outerHTML)
      e.clipboardData.setData('text/plain', wrapped)
      if (isCut) {
        r.deleteContents()
        syncTexAttr()
        captureHistory()
        options.onChange()
      }
      return true
    }
    return false
  }

  function pasteContent(html: string, plain: string): boolean {
    if (!activeEd || !activeSlot || !activeEd.contains(activeSlot)) return false
    const sel = doc.getSelection()
    const range = sel && sel.rangeCount && activeSlot.contains(sel.getRangeAt(0).startContainer)
      ? sel.getRangeAt(0)
      : null
    if (activeSlot.classList.contains('nf-m-raw')) {
      const txt = plain.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '')
      if (range) {
        if (!range.collapsed) range.deleteContents()
        const tn = doc.createTextNode(txt)
        range.insertNode(tn)
        const nr = doc.createRange()
        nr.setStart(tn, txt.length)
        nr.collapse(true)
        sel!.removeAllRanges()
        sel!.addRange(nr)
      } else {
        activeSlot.appendChild(doc.createTextNode(txt))
      }
      syncTexAttr()
      captureHistory()
      return true
    }

    const insertNodesAtCaret = (nodesToInsert: Node[]): void => {
      if (!nodesToInsert.length) return
      let curRange = range
      if (curRange) {
        if (!curRange.collapsed) curRange.deleteContents()
      } else {
        curRange = doc.createRange()
        curRange.selectNodeContents(activeSlot!)
        curRange.collapse(false)
      }
      let lastInserted: Node | null = null
      for (let i = 0; i < nodesToInsert.length; i++) {
        const node = nodesToInsert[i]
        curRange.insertNode(node)
        if (node.nodeType === 1 && (node as Element).classList.contains('nf-m-node')) {
          if (!node.previousSibling || node.previousSibling.nodeType !== 3) {
            node.parentNode?.insertBefore(doc.createTextNode('\u200B'), node)
          }
          if (!node.nextSibling || node.nextSibling.nodeType !== 3) {
            node.parentNode?.insertBefore(doc.createTextNode('\u200B'), node.nextSibling)
          }
        }
        curRange.setStartAfter(node.nextSibling && node.nextSibling.nodeType === 3 ? node.nextSibling : node)
        curRange.collapse(true)
        lastInserted = node
      }
      if (sel && lastInserted) {
        const nr = doc.createRange()
        if (lastInserted.nodeType === 3) {
          nr.setStart(lastInserted, (lastInserted.nodeValue || '').length)
        } else if (lastInserted.nextSibling && lastInserted.nextSibling.nodeType === 3) {
          const tv = lastInserted.nextSibling.nodeValue || ''
          nr.setStart(lastInserted.nextSibling, tv.charAt(0) === '\u200B' ? 1 : 0)
        } else {
          nr.setStartAfter(lastInserted)
        }
        nr.collapse(true)
        sel.removeAllRanges()
        sel.addRange(nr)
      }
    }

    const buildAstFragmentNodes = (texSrc: string): Node[] => {
      const inner = texSrc.trim().replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim()
      if (!inner) return []
      const parsed = options.ast.parse(inner)
      if (!parsed || !parsed.length) return [doc.createTextNode(inner)]
      return parsed.map((n) => (n.kind === 'text' ? doc.createTextNode(n.value) : buildNodeEl(n)))
    }

    if (html && /data-nf-tex=/i.test(html)) {
      const tpl = doc.createElement('template')
      tpl.innerHTML = html
      const outNodes: Node[] = []
      const walkPaste = (parent: Node): void => {
        for (let c = parent.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) {
            const t = (c.nodeValue || '').replace(/\u200B/g, '')
            if (t) outNodes.push(doc.createTextNode(t))
          } else if (c.nodeType === 1) {
            const el = c as Element
            if (el.nodeName.toUpperCase() === 'MJX-CONTAINER' && el.hasAttribute('data-nf-tex')) {
              const built = buildAstFragmentNodes(el.getAttribute('data-nf-tex') || '')
              for (let k = 0; k < built.length; k++) outNodes.push(built[k])
            } else {
              walkPaste(el)
            }
          }
        }
      }
      walkPaste(tpl.content)
      if (outNodes.length) {
        insertNodesAtCaret(outNodes)
        caretHint = null
        syncTexAttr()
        captureHistory()
        return true
      }
    }

    const trimmed = (plain || '').replace(/\u200B/g, '').trim()
    const looksLikeMath =
      (/^\$[\s\S]*\$$/.test(trimmed) || /^\\[a-zA-Z]+/.test(trimmed)) && trimmed.length > 0
    if (looksLikeMath) {
      const built = buildAstFragmentNodes(trimmed)
      if (built.length) {
        insertNodesAtCaret(built)
        caretHint = null
        syncTexAttr()
        captureHistory()
        return true
      }
    }

    // Texte ordinaire : insertion propre dans la case active (jamais en dehors via HTML)
    const safeText = (plain || '').replace(/[\r\n]+/g, ' ').replace(/\u200B/g, '')
    insertNodesAtCaret([doc.createTextNode(safeText)])
    caretHint = null
    syncTexAttr()
    captureHistory()
    return true
  }

  return {
    openPalette,
    closePalette,
    isPaletteOpen: () => !!paletteEl,
    isEditing: () => !!activeEd,
    openItem,
    openFromContainer,
    wrapSelection,
    insertSymbol,
    copySelection,
    pasteContent,
    commit
  }
}
