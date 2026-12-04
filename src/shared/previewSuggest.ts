/**
 * Suggestion en ligne dans l'aperçu éditable (comme dans l'éditeur de code) : après une pause de frappe,
 * le texte autour du curseur part vers l'app (NF_INLINE_REQUEST), qui interroge le fournisseur choisi
 * dans Extensions (Copilot…) et renvoie la suite (NF_INLINE_SUGGEST). Elle s'affiche en gris après le
 * curseur : Tab l'accepte, Échap ou toute autre action l'efface.
 *
 * Le texte fantôme est un élément d'interface (`data-injected-preview-helpers`) : jamais enregistré
 * (cleanPreviewDocument le retire) ni compté comme une modification.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface PreviewSuggestOptions {
  /** Envoie la demande à l'app. */
  send: (id: string, prefix: string, suffix: string) => void
  /** Aperçu éditable. */
  isEnabled: () => boolean
  /** Menu « / », champs de snippet, éditeur de formule… : pas de suggestion pendant ce temps. */
  isBusy?: () => boolean
  /** Avant l'insertion acceptée (instantané d'annulation). */
  beforeChange: () => void
  /** Après l'insertion acceptée (enregistrement). */
  onChange: () => void
  /** Dessine les formules insérées (`mjx-container` sans dessin). Sans elle, texte brut. */
  renderMath?: () => void
  /** Délai après la dernière frappe (ms). */
  delay?: number
}

export interface PreviewSuggest {
  /** Réponse de l'app. */
  receive(id: string, text: string): void
  /** Efface la suggestion affichée et annule la demande en cours. */
  dismiss(): void
  /** Texte affiché, ou ''. */
  current(): string
}

export function createPreviewSuggest(
  doc: Document,
  options: PreviewSuggestOptions
): PreviewSuggest {
  const HELPER = 'data-injected-preview-helpers'
  const ZW = String.fromCharCode(8203)
  const delay = options.delay || 450
  const BLOCKS =
    /^(P|DIV|H[1-6]|LI|UL|OL|TR|TD|TH|TABLE|PRE|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|FIGURE|DETAILS|SUMMARY|BR|HR)$/
  let timer: ReturnType<typeof setTimeout> | null = null
  let seq = 0
  let pending: { id: string; node: Text; offset: number } | null = null
  let ghost: HTMLElement | null = null
  let ghostText = ''
  let ghostAt: { node: Text; offset: number } | null = null

  function caret(): { node: Text; offset: number } | null {
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return null
    const r = sel.getRangeAt(0)
    const node = r.startContainer
    if (node.nodeType !== 3 || !doc.body || !doc.body.contains(node)) return null
    const el = node.parentElement
    if (!el || el.closest('[' + HELPER + '], .nf-m-ed, [contenteditable="false"], script, style')) {
      return null
    }
    return { node: node as Text, offset: r.startOffset }
  }

  /** Texte de la note avant et après le curseur, une ligne par bloc, formules en TeX. */
  function textAround(at: { node: Text; offset: number }): { prefix: string; suffix: string } {
    const before: string[] = []
    const after: string[] = []
    let out = before
    const walk = (n: Node): void => {
      if (n.nodeType === 3) {
        const data = (n as Text).data
        if (n === at.node) {
          before.push(data.slice(0, at.offset))
          out = after
          after.push(data.slice(at.offset))
        } else out.push(data)
        return
      }
      if (n.nodeType !== 1) return
      const el = n as Element
      if (el.hasAttribute(HELPER) || /^(SCRIPT|STYLE|TEMPLATE)$/.test(el.nodeName)) return
      if (el.nodeName === 'MJX-CONTAINER') {
        out.push(el.getAttribute('data-nf-tex') || '')
        return
      }
      const block = BLOCKS.test(el.nodeName)
      if (block) out.push('\n')
      for (let c = el.firstChild; c; c = c.nextSibling) walk(c)
      if (block) out.push('\n')
    }
    if (doc.body) walk(doc.body)
    const tidy = (s: string): string =>
      s
        .split(ZW)
        .join('')
        .replace(/[ \t]*\n[ \t\n]*/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
    return {
      prefix: tidy(before.join('')).replace(/^\n+/, '').slice(-1800),
      suffix: tidy(after.join('')).slice(0, 600)
    }
  }

  function removeGhost(): void {
    if (!ghost) return
    const g = ghost
    const at = ghostAt
    ghost = null
    ghostText = ''
    ghostAt = null
    const next = g.nextSibling
    g.remove()
    // Le nœud texte coupé pour poser le fantôme est recollé, curseur à la même place
    if (at && at.node.isConnected) {
      if (next && next.nodeType === 3 && next.previousSibling === at.node) {
        at.node.data += (next as Text).data
        next.parentNode && next.parentNode.removeChild(next)
      }
      const sel = doc.getSelection()
      if (sel) {
        const r = doc.createRange()
        r.setStart(at.node, Math.min(at.offset, at.node.data.length))
        r.collapse(true)
        sel.removeAllRanges()
        sel.addRange(r)
      }
    }
  }

  function dismiss(): void {
    if (timer) clearTimeout(timer)
    timer = null
    pending = null
    removeGhost()
  }

  function request(): void {
    timer = null
    if (!options.isEnabled() || (options.isBusy && options.isBusy())) return
    const at = caret()
    if (!at) return
    const { prefix, suffix } = textAround(at)
    if (prefix.trim().length < 3) return
    const id = 'g' + ++seq
    pending = { id, node: at.node, offset: at.offset }
    options.send(id, prefix, suffix)
  }

  function receive(id: string, raw: string): void {
    if (!pending || pending.id !== id) return
    const p = pending
    pending = null
    // Une ligne au plus : dans le texte d'une note, un saut de ligne créerait un nouveau bloc
    const text = String(raw || '').split(/\r?\n/)[0]
    if (!text.trim()) return
    const at = caret()
    if (!at || at.node !== p.node || at.offset !== p.offset) return
    if (options.isBusy && options.isBusy()) return
    removeGhost()
    const span = doc.createElement('span')
    span.setAttribute(HELPER, 'true')
    span.setAttribute('contenteditable', 'false')
    span.className = 'nf-ghost'
    span.style.cssText =
      'color:rgba(161,161,170,.6);pointer-events:none;user-select:none;white-space:pre-wrap;'
    span.textContent = text
    const rest = at.node.splitText(at.offset)
    rest.parentNode && rest.parentNode.insertBefore(span, rest)
    ghost = span
    ghostText = text
    ghostAt = { node: at.node, offset: at.offset }
    const sel = doc.getSelection()
    if (sel) {
      const r = doc.createRange()
      r.setStart(at.node, at.offset)
      r.collapse(true)
      sel.removeAllRanges()
      sel.addRange(r)
    }
  }

  /** Suggestion contenant des formules ($…$) : texte et formules posés séparément, formules dessinées. */
  function insertWithMath(text: string): boolean {
    const parts = text.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/)
    if (parts.length < 2 || !options.renderMath) return false
    const at = caret()
    if (!at) return false
    const r = doc.createRange()
    r.setStart(at.node, at.offset)
    r.collapse(true)
    let last: Node | null = null
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i]
      if (!part) continue
      let node: Node
      if (i % 2 === 1) {
        const box = doc.createElement('mjx-container')
        box.setAttribute('contenteditable', 'false')
        box.setAttribute('jax', 'SVG')
        if (part.indexOf('$$') === 0) box.setAttribute('display', 'true')
        box.setAttribute('data-nf-tex', part)
        box.textContent = part
        node = box
      } else {
        node = doc.createTextNode(part)
      }
      // Insérées de la dernière à la première au même point : elles se retrouvent dans l'ordre
      r.insertNode(node)
      if (!last) last = node
    }
    if (last) {
      const sel = doc.getSelection()
      const after = doc.createRange()
      if (last.nodeType === 3) after.setStart(last, (last as Text).data.length)
      else after.setStartAfter(last)
      after.collapse(true)
      if (sel) {
        sel.removeAllRanges()
        sel.addRange(after)
      }
    }
    options.renderMath()
    return true
  }

  function accept(): void {
    const text = ghostText
    removeGhost()
    if (!text) return
    options.beforeChange()
    if (insertWithMath(text)) {
      options.onChange()
      return
    }
    let done = false
    try {
      done = typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, text)
    } catch (err) {
      console.error('[Suggestion] insertion', err)
    }
    if (!done) {
      const at = caret()
      if (at) {
        at.node.insertData(at.offset, text)
        const sel = doc.getSelection()
        if (sel) {
          const r = doc.createRange()
          r.setStart(at.node, at.offset + text.length)
          r.collapse(true)
          sel.removeAllRanges()
          sel.addRange(r)
        }
      }
    }
    options.onChange()
  }

  const win = doc.defaultView
  if (win) {
    // Avant les autres raccourcis de l'aperçu (Tab des snippets, Échap du plein écran)
    win.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        if (timer && e.key !== 'Shift') {
          clearTimeout(timer)
          timer = null
        }
        if (!ghost) {
          pending = null
          return
        }
        if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault()
          e.stopImmediatePropagation()
          accept()
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopImmediatePropagation()
          removeGhost()
          return
        }
        if (e.key !== 'Shift') removeGhost()
      },
      true
    )
    win.addEventListener('pointerdown', () => dismiss(), true)
    win.addEventListener('blur', () => dismiss())
  }
  doc.addEventListener(
    'input',
    (e: Event) => {
      const type = (e as InputEvent).inputType || ''
      if (timer) clearTimeout(timer)
      timer = null
      pending = null
      removeGhost()
      if (type.indexOf('insert') !== 0 || type === 'insertParagraph') return
      timer = setTimeout(request, delay)
    },
    true
  )

  return {
    receive,
    dismiss,
    current: () => ghostText
  }
}
