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
  mathId?: string
  tex?: string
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
  /** Insère un élément du catalogue mathématique. */
  insertMath?: (mathId: string) => void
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
  /** Cartes sélectionnées d'un canvas : une icône cliquée y est ajoutée. */
  selectedCards?: () => Element[]
  /** Le contenu d'une carte a changé (flèches, taille). */
  cardChanged?: (node: Element) => void
}

export interface PreviewInsert {
  /** Retour arrière juste après une icône : true si elle a été effacée (l'appelant annule la touche). */
  deleteIcon(): boolean
  /** Ajoute une icône à un élément (carte, forme, case, titre, paragraphe…). */
  putIcon(target: Element, html: string): void
  /** Canvas où dessiner : celui où l'on travaille, sinon un nouveau à l'endroit du curseur. */
  openCanvas(): Element | null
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
      if (icon.closest('[' + HELPER + '], .canvas > .node.icon')) continue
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
    if (item.kind === 'math') {
      if (!item.mathId || !options.insertMath) return false
      options.insertMath(item.mathId)
      return true
    }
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

  // ---------- Icône dans un élément ----------
  const TEXT_BLOCK =
    'p, li, td, th, h1, h2, h3, h4, h5, h6, summary, figcaption, caption, .node-title, .label, .q-title, dt, dd'
  const CARD = '.step, .note, .result, .quiz-item, .figure, blockquote, .duo > div, .nodes > .node'

  /** Place une icône dans un élément : au-dessus du texte d'une forme, sinon devant son texte. */
  function putIcon(target: Element, html: string): void {
    const icon = fragmentOf(html).firstElementChild
    if (!icon) return
    const card = target.matches('.canvas > .node') ? target : null
    if (card && card.classList.contains('icon')) {
      // Carte-icône : la nouvelle remplace l'ancienne
      const old = card.querySelector('svg.ico')
      if (old && old.parentNode) {
        old.parentNode.replaceChild(icon, old)
        if (options.cardChanged) options.cardChanged(card)
        return
      }
    }
    const sections = !!target.querySelector('.uml-sec')
    let block: Element | null = null
    if (card && card.classList.contains('shape') && !sections) {
      const texts = Array.from(card.children).filter((c) => !c.classList.contains('shape-bg'))
      const first = texts[0] as Element | undefined
      const empty =
        !!first &&
        !(first.textContent || '').split(ZWSP).join('').trim() &&
        !first.querySelector('svg')
      // Ligne d'icônes déjà là : la nouvelle s'y ajoute
      const row =
        first &&
        !(first.textContent || '').split(ZWSP).join('').trim() &&
        first.querySelector('svg.ico')
      if (first && (row || (empty && texts.length > 1))) block = first
      else {
        block = doc.createElement('p')
        if (first) {
          card.insertBefore(block, first)
          card.insertBefore(doc.createTextNode('\n    '), first)
        } else card.appendChild(block)
        // Seule ligne, vide : l'icône la remplace
        if (first && empty) {
          const gap = first.previousSibling
          if (gap && gap.nodeType === 3) gap.remove()
          first.remove()
        }
      }
      if (!icon.classList.contains('ico-l') && !icon.classList.contains('ico-xl')) {
        icon.classList.add('ico-l')
      }
      if (!row) block.innerHTML = ''
      block.appendChild(icon)
    } else {
      block = target.matches(TEXT_BLOCK)
        ? target
        : target.querySelector('.node-title, .label, .q-title, h2, h3, h4, p, li')
      if (!block || (block.closest('.canvas > .node') && !target.contains(block))) block = target
      const text = (block.textContent || '').split(ZWSP).join('').trim()
      const br =
        !text && block.lastChild && block.lastChild.nodeName === 'BR' ? block.lastChild : null
      if (br) br.remove()
      const first = block.firstChild
      block.insertBefore(icon, first)
      if (text) block.insertBefore(doc.createTextNode(' '), first)
    }
    if (card && options.cardChanged) options.cardChanged(card)
    markIcons()
    const next = icon.nextSibling
    if (next && next.nodeType === 3) setCaret(next, Math.min(1, (next.nodeValue || '').length))
  }

  /** Au bord du mot le plus proche : une icône ne coupe pas un mot en deux. */
  function toWordEdge(range: Range): void {
    const node = range.startContainer
    if (node.nodeType !== 3) return
    const data = node.nodeValue || ''
    const letter = (i: number): boolean => i >= 0 && i < data.length && !/\s/.test(data.charAt(i))
    let before = range.startOffset
    let after = before
    if (!letter(before) || !letter(before - 1)) return
    while (letter(before - 1)) before--
    while (letter(after)) after++
    const at = range.startOffset - before <= after - range.startOffset ? before : after
    range.setStart(node, at)
    range.collapse(true)
  }

  interface IconSpot {
    range: Range | null
    target: Element
  }

  /** Où une icône lâchée ici irait : dans un texte (à cet endroit), ou dans une carte, une case… */
  function iconSpot(x: number, y: number): IconSpot | null {
    const list = doc.elementsFromPoint ? doc.elementsFromPoint(x, y) : []
    const el = list.find((e) => !e.closest('[' + HELPER + ']')) || null
    if (!el || !doc.body || !doc.body.contains(el) || el.closest('pre, .nf-credit')) return null
    const node = el.closest('.canvas > .node')
    const block = el.closest(TEXT_BLOCK)
    if (block && (!node || node.contains(block))) {
      const range = doc.caretRangeFromPoint ? doc.caretRangeFromPoint(x, y) : null
      const filled = !!(block.textContent || '').split(ZWSP).join('').trim()
      if (range && filled && block.contains(range.startContainer) && inNote(range.startContainer)) {
        toWordEdge(range)
        return { range, target: block }
      }
      return { range: null, target: node && !filled ? node : block }
    }
    if (node) return { range: null, target: node }
    const card = el.closest(CARD)
    return card ? { range: null, target: card } : null
  }

  let iconMark: HTMLElement | null = null
  function showIconSpot(spot: IconSpot | null): void {
    if (iconMark) iconMark.remove()
    iconMark = null
    if (!spot) return
    const mark = doc.createElement('div')
    mark.setAttribute(HELPER, 'true')
    mark.setAttribute('contenteditable', 'false')
    const rects = spot.range ? spot.range.getClientRects() : null
    const r = rects && rects.length ? rects[0] : null
    const b = (spot.target as HTMLElement).getBoundingClientRect()
    const css = 'position:fixed;z-index:2147482500;pointer-events:none;'
    mark.style.cssText = r
      ? css +
        'left:' +
        (r.left - 1) +
        'px;top:' +
        r.top +
        'px;width:2px;height:' +
        (r.height || 18) +
        'px;background:#38bdf8;border-radius:2px;'
      : css +
        'left:' +
        (b.left - 3) +
        'px;top:' +
        (b.top - 3) +
        'px;width:' +
        (b.width + 6) +
        'px;height:' +
        (b.height + 6) +
        'px;box-sizing:border-box;border:2px solid #38bdf8;border-radius:8px;background:rgba(56,189,248,.08);'
    doc.documentElement.appendChild(mark)
    iconMark = mark
  }

  function dropIcon(spot: IconSpot, html: string): void {
    options.beforeChange()
    options.quietly(() => {
      if (!spot.range) {
        putIcon(spot.target, html)
        return
      }
      const icon = fragmentOf(html).firstElementChild
      if (!icon) return
      spot.range.insertNode(icon)
      markIcons()
      const next = icon.nextSibling
      if (next && next.nodeType === 3) {
        const own = (next.nodeValue || '').charAt(0) === ZWSP ? 1 : 0
        setCaret(next, own)
      }
      const node = spot.target.closest('.canvas > .node')
      if (node && options.cardChanged) options.cardChanged(node)
    })
    options.onChange()
  }

  function openCanvas(): Element | null {
    if (!options.isEnabled()) return null
    const current = options.currentCanvas ? options.currentCanvas() : null
    if (current) return current
    const known = Array.from(doc.querySelectorAll('.canvas'))
    insert({
      kind: 'html',
      node: true,
      html: '<div class="canvas" style="height: 360px;">\n  <svg class="canvas-links"></svg>\n</div>'
    })
    return Array.from(doc.querySelectorAll('.canvas')).find((c) => known.indexOf(c) === -1) || null
  }

  function insert(item: PreviewInsertItem): boolean {
    if (!options.isEnabled()) return false
    // Cartes sélectionnées : l'icône va dans chacune
    const cards = item.icon && item.html && options.selectedCards ? options.selectedCards() : []
    if (cards.length) {
      options.beforeChange()
      options.quietly(() => cards.forEach((c) => putIcon(c, item.html!)))
      options.onChange()
      return true
    }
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
    if (item.kind === 'math') {
      const f = doc.createDocumentFragment()
      const s = doc.createElement('span')
      s.textContent = item.label || item.tex || 'Maths'
      f.appendChild(s)
      return f
    }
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
      showIconSpot(null)
      options.drop.clearDrop()
      return false
    }
    const inside = item.icon && item.html ? iconSpot(x, y) : null
    const canvas = canvasContent(item) ? canvasAt(x, y, !!item.node) : null
    if (phase === 'move') {
      showGhost(item, x, y)
      showIconSpot(inside)
      if (canvas || inside) options.drop.clearDrop()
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
    const spot = canvas || inside ? null : options.drop.previewDrop(x, y, sampleOf(item))
    clearGhost()
    showIconSpot(null)
    options.drop.clearDrop()
    if (item.kind === 'snippet' && !(item.prefix && options.resolve(item.prefix))) return false
    if (view) view.focus()
    if (inside) {
      dropIcon(inside, item.html!)
      return true
    }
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

  return { deleteIcon, putIcon, openCanvas, insert, drag }
}
