/**
 * Couleurs du code dans l'aperçu, à la frappe, comme dans un éditeur de code.
 *
 * - Affichage seulement : l'API CSS Custom Highlight colore des plages de texte sans toucher au DOM ;
 *   rien n'est jamais écrit dans la note. L'analyse (highlight.js) est faite par l'app : send() lui
 *   envoie le texte des blocs, receive() reçoit les morceaux colorés.
 * - Un texte mis en couleur à la main (span avec une classe ou un style) garde sa couleur.
 * - Langage : classe language-… du bloc, sinon étiquette .lang juste avant, sinon deviné. Une pastille
 *   au survol du bloc l'affiche et permet de le choisir (class="language-java", action de l'utilisateur).
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface CodeColorsBlock {
  key: number
  text: string
  lang: string
  label?: { classes: string; text: string }
}

export interface CodeColorsOptions {
  send: (blocks: CodeColorsBlock[]) => void
  onChange: () => void
  beforeChange?: () => void
  /** Choix du langage possible (aperçu modifiable). */
  isEnabled: () => boolean
  /** Langages du menu : identifiant et nom affiché. */
  languages: Array<{ id: string; label: string }>
}

export interface CodeColors {
  /** Relit les blocs et demande l'analyse de ceux qui ont changé (tout de suite). */
  refresh(): void
  /** Analyse reçue de l'app ; une réponse à un texte modifié depuis est ignorée. */
  receive(blocks: unknown): void
  /** Écrit le langage du bloc ('' : automatique, 'plaintext' : sans couleur). */
  setLanguage(pre: Element, id: string): void
  /** Langage écrit dans le bloc ('' : automatique). */
  languageOf(pre: Element): string
  /** Morceaux colorés d'un bloc, pour les tests. */
  colored(pre: Element): Array<{ text: string; cls: string }>
}

export function createCodeColors(doc: Document, options: CodeColorsOptions): CodeColors {
  const HELPER = 'data-injected-preview-helpers'
  const NL = String.fromCharCode(10)
  const COLORS: Record<string, string> = {
    k: '#569cd6',
    t: '#4ec9b0',
    f: '#dcdcaa',
    s: '#ce9178',
    n: '#b5cea8',
    c: '#6a9955',
    v: '#9cdcfe',
    m: '#c586c0',
    x: '#d4d4d4'
  }
  const MAX_BLOCKS = 200
  const view = doc.defaultView as
    | (Window & { Highlight?: new () => Set<unknown>; CSS?: { highlights?: Map<string, unknown> } })
    | null

  interface Entry {
    text: string
    lang: string
    used: string
    tokens: unknown[]
    // Découpage des nœuds de texte au moment de l'affichage (longueurs, texte coloré à la main ou non)
    shape: string
    ranges: Array<{ range: Range; cls: string }>
  }
  // Dernière analyse affichée de chaque bloc, et demandes en attente de réponse
  const entries = new Map<Element, Entry>()
  const pending = new Map<number, { pre: Element; text: string; lang: string }>()
  let nextKey = 1
  let timer: ReturnType<typeof setTimeout> | null = null

  function blocks(): Element[] {
    return Array.from(doc.querySelectorAll('pre'))
      .filter((p) => !p.closest('[' + HELPER + ']'))
      .slice(0, MAX_BLOCKS)
  }

  interface Block {
    text: string
    parts: Array<{ node: Text; start: number; manual: boolean }>
    shape: string
  }

  /** Nœuds de texte du bloc et leur position ; un <br> compte pour un saut de ligne. */
  function readBlock(pre: Element): Block {
    const parts: Block['parts'] = []
    let text = ''
    const walk = (parent: Node, manual: boolean): void => {
      for (let n = parent.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          const t = n as Text
          parts.push({ node: t, start: text.length, manual })
          text += t.data
        } else if (n.nodeType === 1) {
          const el = n as Element
          if (el.hasAttribute(HELPER)) continue
          if (el.nodeName === 'BR') {
            text += NL
            continue
          }
          // Champ de snippet en cours : simple repère, pas une couleur choisie
          const styled =
            ['SPAN', 'FONT', 'MARK'].indexOf(el.nodeName) !== -1 &&
            !el.hasAttribute('data-nf-field') &&
            (el.hasAttribute('class') || el.hasAttribute('style') || el.nodeName !== 'SPAN')
          walk(el, manual || styled)
        }
      }
    }
    walk(pre, false)
    return {
      text,
      parts,
      shape: parts.map((p) => p.node.data.length + (p.manual ? 'm' : '')).join(',')
    }
  }

  function codeOf(pre: Element): Element | null {
    const kids = Array.from(pre.children).filter((c) => !c.hasAttribute(HELPER))
    return kids.length === 1 && kids[0].nodeName === 'CODE' ? kids[0] : null
  }

  function languageClass(el: Element | null): string {
    if (!el) return ''
    for (const c of Array.from(el.classList)) {
      if (c.indexOf('language-') === 0) return c.slice(9).toLowerCase()
      if (c.indexOf('lang-') === 0) return c.slice(5).toLowerCase()
    }
    return ''
  }

  function languageOf(pre: Element): string {
    return languageClass(codeOf(pre)) || languageClass(pre)
  }

  function labelOf(pre: Element): Element | null {
    const prev = pre.previousElementSibling
    return prev && prev.nodeName === 'SPAN' && prev.classList.contains('lang') ? prev : null
  }

  function refresh(): void {
    if (timer) clearTimeout(timer)
    timer = null
    const list = blocks()
    entries.forEach((entry, pre) => {
      if (pre.isConnected && list.indexOf(pre) !== -1) return
      clear(entry)
      entries.delete(pre)
    })
    const asked: CodeColorsBlock[] = []
    list.forEach((pre) => {
      const read = readBlock(pre)
      const text = read.text
      const label = labelOf(pre)
      const request: CodeColorsBlock = { key: 0, text, lang: languageOf(pre) }
      if (label) {
        request.label = { classes: label.className, text: (label.textContent || '').trim() }
      }
      // Identité de la demande : texte, langage et étiquette
      const lang = request.lang + (label ? '|' + label.className + '|' + label.textContent : '')
      const known = entries.get(pre)
      if (known && known.text === text && known.lang === lang) {
        // Même code : au plus, des nœuds ont changé (couleur posée ou retirée, annulation)
        if (known.shape !== read.shape || !intact(known, pre)) paint(known, read)
        return
      }
      let waiting = false
      pending.forEach((p) => {
        if (p.pre === pre && p.text === text && p.lang === lang) waiting = true
      })
      if (waiting) return
      request.key = nextKey++
      pending.set(request.key, { pre, text, lang })
      asked.push(request)
    })
    // Demandes restées sans réponse (app fermée…) : oubliées
    if (pending.size > 500) pending.clear()
    if (asked.length) options.send(asked)
  }

  function intact(entry: Entry, pre: Element): boolean {
    return entry.ranges.every((r) => !r.range.collapsed && pre.contains(r.range.startContainer))
  }

  function refreshSoon(): void {
    if (timer) clearTimeout(timer)
    timer = setTimeout(refresh, 90)
  }

  function highlightOf(cls: string): Set<unknown> | null {
    const css = view && view.CSS
    if (!css || !css.highlights || !view!.Highlight) return null
    const name = 'nf-code-' + cls
    let h = css.highlights.get(name) as Set<unknown> | undefined
    if (!h) {
      h = new view!.Highlight()
      css.highlights.set(name, h)
    }
    return h
  }

  function clear(entry: Entry): void {
    entry.ranges.forEach((r) => {
      const h = highlightOf(r.cls)
      if (h) h.delete(r.range)
    })
    entry.ranges = []
  }

  /** Affiche les morceaux colorés sur les nœuds de texte actuels du bloc. */
  function paint(entry: Entry, read: Block): void {
    clear(entry)
    entry.shape = read.shape
    let first = 0
    entry.tokens.forEach((t) => {
      if (!Array.isArray(t)) return
      const from = t[0] as number
      const to = t[1] as number
      const cls = t[2] as string
      if (typeof from !== 'number' || typeof to !== 'number' || !COLORS[cls]) return
      const h = highlightOf(cls)
      for (let i = first; i < read.parts.length; i++) {
        const p = read.parts[i]
        const end = p.start + p.node.data.length
        if (end <= from) {
          first = i
          continue
        }
        if (p.start >= to) break
        if (p.manual) continue
        const range = doc.createRange()
        range.setStart(p.node, Math.max(0, from - p.start))
        range.setEnd(p.node, Math.min(p.node.data.length, to - p.start))
        entry.ranges.push({ range, cls })
        if (h) h.add(range)
      }
    })
  }

  function receive(reply: unknown): void {
    if (!Array.isArray(reply)) return
    reply.forEach((item) => {
      const b = item as { key?: unknown; lang?: unknown; tokens?: unknown } | null
      if (!b || typeof b.key !== 'number' || !Array.isArray(b.tokens)) return
      const asked = pending.get(b.key)
      pending.delete(b.key)
      if (!asked || !asked.pre.isConnected) return
      const read = readBlock(asked.pre)
      // Texte modifié depuis la demande : une autre est déjà partie
      if (read.text !== asked.text) return
      const old = entries.get(asked.pre)
      if (old) clear(old)
      const entry: Entry = {
        text: asked.text,
        lang: asked.lang,
        used: typeof b.lang === 'string' ? b.lang : '',
        tokens: b.tokens,
        shape: '',
        ranges: []
      }
      entries.set(asked.pre, entry)
      paint(entry, read)
    })
    if (chipFor && chipFor.isConnected) showChip(chipFor)
  }

  function setLanguage(pre: Element, id: string): void {
    if (options.beforeChange) options.beforeChange()
    const code = codeOf(pre)
    ;[pre, code].forEach((el) => {
      if (!el) return
      Array.from(el.classList).forEach((c) => {
        if (c.indexOf('language-') === 0 || c.indexOf('lang-') === 0) el.classList.remove(c)
      })
      if (el.getAttribute('class') === '') el.removeAttribute('class')
    })
    if (id) (code || pre).classList.add('language-' + id)
    // L'étiquette posée au-dessus du bloc (/code-java) suit le choix
    const label = labelOf(pre)
    const language = options.languages.find((l) => l.id === id)
    if (label && language && id !== 'plaintext') {
      label.textContent = language.label.toUpperCase()
      ;['java', 'py', 'c'].forEach((c) => label.classList.remove(c))
      const cls = id === 'python' ? 'py' : id
      if (['java', 'py', 'c'].indexOf(cls) !== -1) label.classList.add(cls)
    }
    refresh()
    options.onChange()
  }

  // ---------- Pastille du langage ----------
  let chip: HTMLElement | null = null
  let chipFor: Element | null = null
  let menu: HTMLElement | null = null

  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-code-colors-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-code-colors-style'
    style.setAttribute(HELPER, 'true')
    const rules = Object.keys(COLORS).map(
      (c) => '::highlight(nf-code-' + c + '){color:' + COLORS[c] + ';}'
    )
    style.textContent = rules
      .concat([
        '.nf-code-lang{position:absolute;z-index:6;transform:translateX(-100%);height:22px;padding:0 8px;',
        'border-radius:6px;border:1px solid rgba(255,255,255,.14);background:#202024;color:#a1a1aa;',
        'font:11px/20px "Segoe UI",system-ui,sans-serif;cursor:pointer;user-select:none;white-space:nowrap;}',
        '.nf-code-lang:hover{color:#fff;border-color:#38bdf8;}',
        '.nf-code-menu{position:fixed;z-index:2147483600;display:grid;grid-template-columns:1fr 1fr;gap:2px;',
        'width:270px;padding:6px;border-radius:10px;background:#202024;border:1px solid rgba(255,255,255,.14);',
        'box-shadow:0 18px 44px rgba(0,0,0,.55);font:13px "Segoe UI",system-ui,sans-serif;color:#e4e4e7;',
        'max-height:calc(100vh - 12px);overflow:auto;box-sizing:border-box;user-select:none;}',
        '.nf-code-menu div{padding:5px 8px;border-radius:6px;cursor:pointer;}',
        '.nf-code-menu div:hover{background:rgba(56,189,248,.14);}',
        '.nf-code-menu .nf-on{color:#38bdf8;}',
        '.nf-code-menu .nf-wide{grid-column:1 / -1;}'
      ])
      .join('')
    doc.head.appendChild(style)
  }

  function helper(cls: string): HTMLElement {
    const el = doc.createElement('div')
    el.className = cls
    el.setAttribute(HELPER, 'true')
    el.setAttribute('contenteditable', 'false')
    return el
  }

  function nameOf(id: string): string {
    const l = options.languages.find((x) => x.id === id)
    return l ? l.label : id
  }

  function showChip(pre: Element): void {
    ensureStyle()
    if (!chip) {
      chip = helper('nf-code-lang')
      chip.title = 'Langage du code'
      chip.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (menu) closeMenu()
        else if (chipFor && chip) openMenu(chipFor, chip.getBoundingClientRect())
      })
    }
    chipFor = pre
    const chosen = languageOf(pre)
    const entry = entries.get(pre)
    const used = entry ? entry.used : ''
    chip.textContent = chosen ? nameOf(chosen) : used ? nameOf(used) + ' (auto)' : 'Langage'
    // Dans <html> : le <body> de l'aperçu est zoomé
    if (chip.parentNode !== doc.documentElement) doc.documentElement.appendChild(chip)
    const r = pre.getBoundingClientRect()
    chip.style.left = r.right + (view ? view.scrollX : 0) - 8 + 'px'
    chip.style.top = r.top + (view ? view.scrollY : 0) - 12 + 'px'
  }

  function hideChip(): void {
    if (chip) chip.remove()
    chipFor = null
  }

  function closeMenu(): void {
    if (menu) menu.remove()
    menu = null
  }

  function openMenu(pre: Element, at: DOMRect): void {
    closeMenu()
    const m = helper('nf-code-menu')
    const current = languageOf(pre)
    const add = (id: string, label: string, cls: string): void => {
      const it = doc.createElement('div')
      it.textContent = label
      it.setAttribute('data-lang', id || 'auto')
      it.className = (id === current ? 'nf-on ' : '') + cls
      it.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        closeMenu()
        setLanguage(pre, id)
        if (pre.isConnected) showChip(pre)
      })
      m.appendChild(it)
    }
    add('', 'Automatique', 'nf-wide')
    options.languages.forEach((l) => add(l.id, l.label, l.id === 'plaintext' ? 'nf-wide' : ''))
    doc.documentElement.appendChild(m)
    const vw = view ? view.innerWidth : 1000
    const vh = view ? view.innerHeight : 800
    const w = m.offsetWidth || 270
    const h = m.offsetHeight || 340
    m.style.left = Math.max(6, Math.min(at.right - w, vw - w - 6)) + 'px'
    m.style.top = Math.max(6, Math.min(at.bottom + 4, vh - h - 6)) + 'px'
    menu = m
  }

  function onPointerMove(e: Event): void {
    if (menu) return
    const target = e.target as Element | null
    if (!target || !target.closest) return
    if (chip && chip.contains(target)) return
    const pre = options.isEnabled() ? target.closest('pre') : null
    if (pre && !pre.closest('[' + HELPER + ']')) {
      if (pre !== chipFor) showChip(pre)
    } else if (chipFor) {
      hideChip()
    }
  }

  ensureStyle()
  if (view) {
    view.addEventListener('pointermove', onPointerMove, true)
    view.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as Element | null
        if (t && ((menu && menu.contains(t)) || (chip && chip.contains(t)))) return
        closeMenu()
      },
      true
    )
    view.addEventListener(
      'keydown',
      (e) => {
        if (!menu || e.key !== 'Escape') return
        e.preventDefault()
        e.stopImmediatePropagation()
        closeMenu()
      },
      true
    )
    view.addEventListener('scroll', closeMenu, true)
    view.addEventListener('resize', hideChip)
  }
  // Frappe, collage, annulation, snippet : tout passe par le DOM
  if (typeof MutationObserver !== 'undefined' && doc.documentElement) {
    new MutationObserver((records) => {
      const real = records.some((r) => {
        const el = r.target.nodeType === 1 ? (r.target as Element) : r.target.parentElement
        return !el || (el !== doc.documentElement && !el.closest('[' + HELPER + '], head'))
      })
      if (real) refreshSoon()
    }).observe(doc.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    })
  }

  return {
    refresh,
    receive,
    setLanguage,
    languageOf,
    colored: (pre) => {
      const entry = entries.get(pre)
      return entry ? entry.ranges.map((r) => ({ text: r.range.toString(), cls: r.cls })) : []
    }
  }
}
