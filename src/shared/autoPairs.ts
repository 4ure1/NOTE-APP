/**
 * Fermeture automatique des paires dans l'aperçu éditable : ( [ { partout, " seulement dans le code.
 * Jamais l'apostrophe : elle sert tout le temps en français.
 *
 * - Ouvrante tapée en fin de mot ou avant un blanc / une ponctuation : la fermante est ajoutée après le
 *   curseur ; sur une sélection, le texte est entouré.
 * - Fermante retapée devant celle qui est déjà là : le curseur passe par-dessus (sauf s'il manque
 *   vraiment une fermante sur la ligne).
 * - Retour arrière entre les deux d'une paire vide : les deux partent.
 *
 * Fonction autonome (aucun import, aucune constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface AutoPairs {
  /** Avant la frappe : true si `text` ouvre une paire à fermer (appeler close après la frappe). */
  opens(doc: Document, text: string): boolean
  /** Après la frappe de l'ouvrante : ajoute la fermante, curseur entre les deux. */
  close(doc: Document, text: string): boolean
  /** Entoure la sélection ; true si géré (l'appelant annule la frappe du navigateur). */
  surround(doc: Document, text: string): boolean
  /** Fermante déjà présente : passe par-dessus ; true si géré. */
  skip(doc: Document, text: string): boolean
  /** Retour arrière dans une paire vide : retire la fermante (le navigateur efface l'ouvrante). */
  dropClosing(doc: Document): boolean
}

export function createAutoPairs(): AutoPairs {
  const CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"' }
  const OPEN: Record<string, string> = { ')': '(', ']': '[', '}': '{', '"': '"' }
  const BLOCK = 'pre, p, li, td, th, h1, h2, h3, h4, h5, h6, div, blockquote, summary, figcaption'
  const FORBIDDEN = '[contenteditable="false"], [data-injected-preview-helpers], input, textarea'
  // Caractères devant lesquels une paire peut s'ouvrir
  const BEFORE = ' \t\n ​)]}.,;:!?"'

  function elementOf(n: Node): Element | null {
    return n.nodeType === 1 ? (n as Element) : n.parentElement
  }

  function rangeOf(doc: Document): Range | null {
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount || !doc.body) return null
    const r = sel.getRangeAt(0)
    const el = elementOf(r.startContainer)
    if (!el || !doc.body.contains(el) || el.closest(FORBIDDEN)) return null
    return r
  }

  function place(doc: Document, start: Node, from: number, end: Node, to: number): void {
    const sel = doc.getSelection()
    if (!sel) return
    const r = doc.createRange()
    r.setStart(start, from)
    r.setEnd(end, to)
    sel.removeAllRanges()
    sel.addRange(r)
  }

  /** Le guillemet n'est une paire que dans le code. */
  function allowed(r: Range, ch: string): boolean {
    if (!Object.prototype.hasOwnProperty.call(CLOSE, ch)) return false
    const el = elementOf(r.startContainer)
    return ch !== '"' || !!(el && el.closest('pre, code'))
  }

  /** Texte de la ligne (bloc courant, coupé aux sauts de ligne) de part et d'autre du curseur. */
  function line(doc: Document, r: Range): { before: string; after: string } {
    const el = elementOf(r.startContainer)
    const block = (el && el.closest(BLOCK)) || doc.body
    const a = doc.createRange()
    a.selectNodeContents(block)
    a.setEnd(r.startContainer, r.startOffset)
    const b = doc.createRange()
    b.selectNodeContents(block)
    b.setStart(r.endContainer, r.endOffset)
    const before = a.toString()
    const after = b.toString()
    const nl = after.indexOf('\n')
    return {
      before: before.slice(before.lastIndexOf('\n') + 1),
      after: nl === -1 ? after : after.slice(0, nl)
    }
  }

  function count(s: string, ch: string): number {
    return s.split(ch).length - 1
  }

  /** Texte juste après le curseur, dans son nœud ou le nœud de texte suivant du bloc. */
  function nextText(doc: Document, r: Range): { node: Text; offset: number } | null {
    const n = r.endContainer
    if (n.nodeType === 3 && r.endOffset < (n as Text).data.length) {
      return { node: n as Text, offset: r.endOffset }
    }
    const el = elementOf(n)
    const block = (el && el.closest(BLOCK)) || doc.body
    const walker = doc.createTreeWalker(block, 4)
    for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
      if (!t.data) continue
      const probe = doc.createRange()
      probe.setStart(t, 0)
      probe.collapse(true)
      if (r.compareBoundaryPoints(0, probe) <= 0 && t !== n) return { node: t, offset: 0 }
    }
    return null
  }

  function opens(doc: Document, text: string): boolean {
    const r = rangeOf(doc)
    if (!r || !r.collapsed || !allowed(r, text)) return false
    const l = line(doc, r)
    const next = l.after.charAt(0)
    if (next && BEFORE.indexOf(next) === -1) return false
    if (text === '"') {
      // Guillemet qui en ferme un, ou collé à un mot : pas une ouverture
      if (count(l.before, '"') % 2 === 1) return false
      const prev = l.before.charAt(l.before.length - 1)
      if (prev && /[0-9A-Za-zÀ-ɏ_"]/.test(prev)) return false
    } else if (next && next === CLOSE[text] && count(l.after, next) > count(l.before, text)) {
      // La fermante qui suit attend déjà cette ouvrante
      return false
    }
    return true
  }

  function close(doc: Document, text: string): boolean {
    const r = rangeOf(doc)
    if (!r || !r.collapsed || !allowed(r, text)) return false
    const n = r.startContainer
    const at = r.startOffset
    if (n.nodeType !== 3 || (n as Text).data.charAt(at - 1) !== text) return false
    ;(n as Text).insertData(at, CLOSE[text])
    place(doc, n, at, n, at)
    return true
  }

  function surround(doc: Document, text: string): boolean {
    const r = rangeOf(doc)
    if (!r || r.collapsed || !allowed(r, text)) return false
    const n = r.startContainer
    // Sélection dans un seul texte : au-delà, entourer couperait la mise en forme
    if (n !== r.endContainer || n.nodeType !== 3) return false
    const from = r.startOffset
    const to = r.endOffset
    ;(n as Text).insertData(to, CLOSE[text])
    ;(n as Text).insertData(from, text)
    place(doc, n, from + 1, n, to + 1)
    return true
  }

  function skip(doc: Document, text: string): boolean {
    const r = rangeOf(doc)
    const open = OPEN[text]
    if (!r || !r.collapsed || !open || !allowed(r, open)) return false
    const l = line(doc, r)
    if (l.after.charAt(0) !== text) return false
    if (text === '"') {
      // Nombre impair de guillemets sur la ligne : il en manque un, on l'écrit
      if (count(l.before + l.after, '"') % 2 === 1) return false
      // Curseur devant un guillemet ouvrant : on ne saute pas
      if (count(l.before, '"') % 2 === 0) return false
    } else if (count(l.before + l.after, open) > count(l.before + l.after, text)) {
      return false
    }
    const next = nextText(doc, r)
    if (!next || next.node.data.charAt(next.offset) !== text) return false
    place(doc, next.node, next.offset + 1, next.node, next.offset + 1)
    return true
  }

  function dropClosing(doc: Document): boolean {
    const r = rangeOf(doc)
    if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return false
    const n = r.startContainer as Text
    const at = r.startOffset
    const open = n.data.charAt(at - 1)
    if (at < 1 || !allowed(r, open) || n.data.charAt(at) !== CLOSE[open]) return false
    const l = line(doc, r)
    const all = l.before + l.after
    // Il manque déjà une fermante : la garder pour l'autre ouvrante
    if (open === '"' ? count(all, '"') % 2 === 1 : count(all, open) > count(all, CLOSE[open])) {
      return false
    }
    n.deleteData(at, 1)
    place(doc, n, at, n, at)
    return true
  }

  return { opens, close, surround, skip, dropClosing }
}
