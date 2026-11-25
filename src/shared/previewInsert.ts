/**
 * Insertion dans l'aperçu depuis la barre d'insertion de l'app :
 * - clic : à l'endroit du curseur (le dernier connu, la barre est hors de l'aperçu) ;
 * - glisser : un fantôme suit la souris, une ligne montre où l'élément sera posé ; une icône ou une carte
 *   lâchée dans le vide d'un canvas y devient une carte à relier.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface PreviewInsertItem {
  kind: string
  label?: string
  prefix?: string
  html?: string
  icon?: boolean
  /** Forme : html est un canvas qui la contient ; dans un canvas, seule sa carte est posée. */
  node?: boolean
}

interface DropSpot {
  target: Element
  where: 'before' | 'after' | 'inside'
}

export interface PreviewInsertOptions {
  isEnabled: () => boolean
  beforeChange: () => void
  onChange: () => void
  /** Snippet d'un préfixe, ou null. */
  resolve: (prefix: string) => unknown
  /** Copie d'affichage d'un snippet, pour le fantôme. */
  preview: (snippet: unknown) => DocumentFragment
  insertSnippet: (snippet: unknown) => void
  insertFragment: (fragment: DocumentFragment) => void
  /** Exécute sans ajouter d'étape d'annulation. */
  quietly: (run: () => void) => void
  drop: {
    previewDrop(x: number, y: number, block: Element): DropSpot | null
    clearDrop(): void
    moveBlock(block: Element, ref: Element, where: 'before' | 'after'): boolean
    moveIntoCell(block: Element, cell: Element): boolean
  }
  dropInCanvas: (
    canvas: Element,
    at: { clientX: number; clientY: number } | null,
    content: { title: string; html: string; node?: boolean }
  ) => void
  /** Canvas où l'on travaille, ou null. */
  currentCanvas?: () => Element | null
  /** Un canvas vient d'être posé avec sa première forme. */
  enterCanvas?: (canvas: Element) => void
}

export interface PreviewInsert {
  /** Retour arrière juste après une icône : true si elle a été effacée (l'appelant annule la touche). */
  deleteIcon(): boolean
  /** Insère à l'endroit du curseur ; false si rien n'a été inséré. */
  insert(item: PreviewInsertItem): boolean
  /** Étape d'un glisser (coordonnées de la fenêtre de l'aperçu). */
  drag(phase: 'move' | 'leave' | 'drop', x: number, y: number, item: PreviewInsertItem): boolean
}

export function createPreviewInsert(doc: Document, options: PreviewInsertOptions): PreviewInsert {
  const HELPER = 'data-injected-preview-helpers'
  const view = doc.defaultView
  let lastRange: Range | null = null
  let ghost: HTMLElement | null = null
  let ghostFor = ''

  function inNote(node: Node | null): boolean {
    if (!node || !doc.body || !doc.body.contains(node)) return false
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement
    return !!el && !el.closest('[' + HELPER + '], [contenteditable="false"]')
  }

  // Une icône se comporte comme une lettre : non modifiable, et suivie d'un texte (au besoin un caractère
  // invisible), sans quoi Chrome ne place jamais le curseur après elle. Rien n'est enregistré : la marque et
  // le caractère sont retirés par cleanPreviewDocument. Les icônes d'un canvas n'en ont pas besoin.
  const ZWSP = String.fromCharCode(8203)
  function markIcons(): void {
    const list = doc.querySelectorAll('svg.ico')
    for (let i = 0; i < list.length; i++) {
      const icon = list[i]
      if (icon.closest('[' + HELPER + '], .canvas')) continue
      if (!icon.hasAttribute('contenteditable')) icon.setAttribute('contenteditable', 'false')
      const next = icon.nextSibling
      if (!next || next.nodeType !== 3 || !(next.nodeValue || '')) {
        icon.parentNode!.insertBefore(doc.createTextNode(ZWSP), next)
      }
    }
  }

  function deleteIcon(): boolean {
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return false
    const r = sel.getRangeAt(0)
    const node = r.startContainer
    let icon: Node | null = null
    let filler: Text | null = null
    if (node.nodeType === 3) {
      const before = (node.nodeValue || '').slice(0, r.startOffset)
      if (before.split(ZWSP).join('') !== '') return false
      icon = node.previousSibling
      filler = node as Text
    } else {
      icon = node.childNodes[r.startOffset - 1] || null
    }
    if (!icon || icon.nodeType !== 1 || !(icon as Element).matches('svg.ico')) return false
    const parent = icon.parentNode as Element
    const index = Array.prototype.indexOf.call(parent.childNodes, icon)
    parent.removeChild(icon)
    if (filler && (filler.nodeValue || '').charAt(0) === ZWSP) filler.deleteData(0, 1)
    if (filler && !filler.length) filler.remove()
    // Paragraphe devenu vide : il garde sa ligne
    if (!parent.textContent && !parent.querySelector('svg, img, br')) {
      parent.appendChild(doc.createElement('br'))
    }
    // Espace devenu final : insécable, sinon Chrome le retire à la frappe suivante
    const before = parent.childNodes[index - 1]
    const text = before && before.nodeType === 3 ? before.nodeValue || '' : ''
    if (text && !parent.childNodes[index]) {
      if (text.charAt(text.length - 1) === ' ') {
        before.nodeValue = text.slice(0, -1) + String.fromCharCode(160)
      }
      setCaret(before, text.length)
    } else setCaret(parent, Math.min(index, parent.childNodes.length))
    return true
  }

  markIcons()
  if (typeof MutationObserver !== 'undefined' && doc.documentElement) {
    new MutationObserver(markIcons).observe(doc.documentElement, { subtree: true, childList: true })
  }

  doc.addEventListener('selectionchange', () => {
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount) return
    const r = sel.getRangeAt(0)
    if (inNote(r.startContainer)) lastRange = r.cloneRange()
  })

  function setCaret(node: Node, offset: number): void {
    const sel = doc.getSelection()
    if (!sel) return
    const r = doc.createRange()
    r.setStart(node, offset)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
  }

  function emptyParagraph(): HTMLElement {
    const p = doc.createElement('p')
    p.appendChild(doc.createElement('br'))
    return p
  }

  function fragmentOf(html: string): DocumentFragment {
    const t = doc.createElement('template')
    t.innerHTML = html
    return t.content
  }

  /** Un nouveau paragraphe après un bloc (tableau de code…), avec l'indentation de ce bloc. */
  function paragraphAfter(block: Element): void {
    const p = emptyParagraph()
    if (!options.drop.moveBlock(p, block, 'after'))
      block.parentNode!.insertBefore(p, block.nextSibling)
    setCaret(p, 0)
  }

  /** Place le curseur là où insérer : dernier endroit connu, sinon la fin de la note. */
  function ensureCaret(): void {
    const sel = doc.getSelection()
    const current = sel && sel.rangeCount ? sel.getRangeAt(0) : null
    if (!current || !inNote(current.startContainer)) {
      if (lastRange && inNote(lastRange.startContainer) && sel) {
        sel.removeAllRanges()
        sel.addRange(lastRange)
      } else {
        const container = doc.querySelector('.container') || doc.body
        const kids = Array.from(container.children).filter(
          (c) =>
            !c.hasAttribute(HELPER) &&
            !c.classList.contains('nf-credit') &&
            c.nodeName !== 'SCRIPT' &&
            c.nodeName !== 'STYLE'
        )
        const last = kids[kids.length - 1]
        if (last) paragraphAfter(last)
        else {
          const p = emptyParagraph()
          container.insertBefore(p, container.firstChild)
          setCaret(p, 0)
        }
        return
      }
    }
    // Curseur dans du code ou un titre de question : le bloc va après, jamais dedans
    const r = doc.getSelection()!.getRangeAt(0)
    const el =
      r.startContainer.nodeType === 1
        ? (r.startContainer as Element)
        : r.startContainer.parentElement
    const closed = el ? el.closest('pre, summary, svg') : null
    if (closed) paragraphAfter(closed)
  }

  /** Le canvas d'une forme va après le paragraphe du curseur : il ne coupe pas une phrase en deux. */
  function leaveText(): void {
    const sel = doc.getSelection()
    const at = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null
    const el = at ? (at.nodeType === 1 ? (at as Element) : at.parentElement) : null
    const block = el ? el.closest('p, h1, h2, h3, h4, h5, h6, ul, ol') : null
    if (block && (block.textContent || '').split(ZWSP).join('').trim()) paragraphAfter(block)
  }

  /** Insère à l'endroit du curseur (déjà placé). */
  function write(item: PreviewInsertItem): boolean {
    if (item.kind === 'snippet') {
      const snippet = item.prefix ? options.resolve(item.prefix) : null
      if (!snippet) return false
      options.insertSnippet(snippet)
      return true
    }
    if (!item.html) return false
    const known = item.node ? Array.from(doc.querySelectorAll('.canvas')) : []
    options.insertFragment(fragmentOf(item.html))
    if (item.node) {
      const added = Array.from(doc.querySelectorAll('.canvas')).find((c) => known.indexOf(c) === -1)
      if (added && options.enterCanvas) options.enterCanvas(added)
      options.onChange()
      return true
    }
    // Paragraphe créé pour l'accueillir : son <br> de remplissage n'a plus lieu d'être
    const sel = doc.getSelection()
    const at = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null
    const p = at && at.nodeType === 1 ? (at as Element).closest('p') : null
    if (p && p.lastChild && p.lastChild.nodeName === 'BR' && p.querySelector('svg, img')) {
      p.removeChild(p.lastChild)
    }
    options.onChange()
    return true
  }

  function insert(item: PreviewInsertItem): boolean {
    if (!options.isEnabled()) return false
    if (item.kind === 'snippet' && !(item.prefix && options.resolve(item.prefix))) return false
    if (view) view.focus()
    const working = item.node && options.currentCanvas ? options.currentCanvas() : null
    if (working) {
      options.dropInCanvas(working, null, canvasContent(item)!)
      return true
    }
    options.beforeChange()
    let done = false
    options.quietly(() => {
      ensureCaret()
      if (item.node) leaveText()
      done = write(item)
    })
    return done
  }

  function contentOf(item: PreviewInsertItem): DocumentFragment | null {
    if (item.kind === 'snippet') {
      const snippet = item.prefix ? options.resolve(item.prefix) : null
      return snippet ? options.preview(snippet) : null
    }
    if (!item.html) return null
    const content = fragmentOf(item.html)
    // Fantôme d'une forme : sa carte seule
    const node = item.node ? (content.querySelector('.node') as HTMLElement | null) : null
    if (!node) return content
    const alone = doc.createDocumentFragment()
    node.style.left = '0'
    node.style.top = '0'
    alone.appendChild(node)
    return alone
  }

  /** Élément factice de la même sorte, pour viser (un tableau ne va pas dans une case…). */
  function sampleOf(item: PreviewInsertItem): Element {
    const content = item.node && item.html ? fragmentOf(item.html) : contentOf(item)
    const first = content ? content.firstElementChild : null
    const inline = !first || ['svg', 'IMG', 'SPAN'].indexOf(first.nodeName) !== -1
    return inline ? doc.createElement('p') : first!
  }

  function clearGhost(): void {
    if (ghost) ghost.remove()
    ghost = null
    ghostFor = ''
  }

  function showGhost(item: PreviewInsertItem, x: number, y: number): void {
    const key = (item.prefix || '') + '|' + (item.html || '')
    if (!ghost || ghostFor !== key) {
      clearGhost()
      const content = contentOf(item)
      if (!content) return
      ghost = doc.createElement('div')
      ghost.className = 'nf-bd-ghost nf-short nf-insert-ghost'
      ghost.setAttribute(HELPER, 'true')
      ghost.setAttribute('contenteditable', 'false')
      ghost.style.cssText =
        'padding:8px 12px;max-width:340px;max-height:220px;' +
        (item.icon || item.node ? '' : 'width:320px;')
      ghost.appendChild(content)
      doc.documentElement.appendChild(ghost)
      ghostFor = key
    }
    ghost.style.transform = 'translate3d(' + (x + 12) + 'px,' + (y + 12) + 'px,0)'
  }

  function canvasAt(x: number, y: number, overCards: boolean): Element | null {
    const el = doc.elementFromPoint(x, y)
    if (!el || !el.closest) return null
    const canvas = el.closest('.canvas')
    return canvas && (overCards || !el.closest('.canvas > .node')) ? canvas : null
  }

  /** Ce qu'une icône ou une carte devient dans un canvas ; null pour les autres éléments. */
  function canvasContent(
    item: PreviewInsertItem
  ): { title: string; html: string; node?: boolean } | null {
    if (item.node && item.html) return { title: '', html: item.html, node: true }
    if (item.icon && item.html) return { title: item.label || '', html: item.html }
    if (item.kind === 'snippet' && (item.prefix === 'step' || item.prefix === 'cardf-3')) {
      return { title: 'Nouvelle carte', html: '' }
    }
    return null
  }

  function drag(
    phase: 'move' | 'leave' | 'drop',
    x: number,
    y: number,
    item: PreviewInsertItem
  ): boolean {
    if (!options.isEnabled() || phase === 'leave') {
      clearGhost()
      options.drop.clearDrop()
      return false
    }
    const canvas = canvasContent(item) ? canvasAt(x, y, !!item.node) : null
    if (phase === 'move') {
      showGhost(item, x, y)
      if (canvas) options.drop.clearDrop()
      else options.drop.previewDrop(x, y, sampleOf(item))
      // Près d'un bord : la note défile
      if (view) {
        const edge = 60
        if (y < edge) view.scrollBy(0, -Math.ceil((edge - y) / 4))
        else if (y > view.innerHeight - edge) {
          view.scrollBy(0, Math.ceil((y - (view.innerHeight - edge)) / 4))
        }
      }
      return true
    }
    const spot = canvas ? null : options.drop.previewDrop(x, y, sampleOf(item))
    clearGhost()
    options.drop.clearDrop()
    if (item.kind === 'snippet' && !(item.prefix && options.resolve(item.prefix))) return false
    if (view) view.focus()
    if (canvas) {
      options.dropInCanvas(canvas, { clientX: x, clientY: y }, canvasContent(item)!)
      return true
    }
    if (!spot) return insert(item)
    options.beforeChange()
    let done = false
    options.quietly(() => {
      const p = emptyParagraph()
      if (spot.where === 'inside') options.drop.moveIntoCell(p, spot.target)
      else options.drop.moveBlock(p, spot.target, spot.where)
      setCaret(p, 0)
      done = write(item)
    })
    return done
  }

  return { deleteIcon, insert, drag }
}
