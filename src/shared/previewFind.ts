/**
 * Recherche dans l'aperçu (Ctrl+F) : barre en haut à droite, toutes les correspondances surlignées, la
 * courante à part, Entrée / Maj+Entrée pour passer de l'une à l'autre, Échap pour fermer.
 *
 * Le surlignage passe par l'API CSS Custom Highlight (comme la couleur du code) : rien n'est posé dans
 * la note, rien n'est enregistré. La barre est un élément d'interface dans <html>, hors du <body>.
 * Majuscules et accents ignorés ; une phrase en partie en gras ou en couleur est trouvée.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface PreviewFindOptions {
  /** Barre ouverte ou fermée (Échap ne doit pas quitter le plein écran pendant ce temps). */
  onState?: (open: boolean) => void
}

export interface PreviewFind {
  open(initial?: string): void
  close(): void
  isOpen(): boolean
  /** Cherche `query` ; renvoie le nombre de correspondances. */
  search(query: string): number
  next(): void
  previous(): void
  /** Position courante (1…total) et total. */
  state(): { index: number; total: number }
  /** Relance la recherche (note modifiée pendant que la barre est ouverte). */
  refresh(): void
}

export function createPreviewFind(doc: Document, options?: PreviewFindOptions): PreviewFind {
  const opts = options || {}
  const HELPER = 'data-injected-preview-helpers'
  const ZW = String.fromCharCode(8203)
  const MAX = 2000
  let bar: HTMLElement | null = null
  let input: HTMLInputElement | null = null
  let count: HTMLElement | null = null
  let ranges: Range[] = []
  let current = -1
  let query = ''

  type HighlightApi = {
    highlights?: { set(name: string, h: unknown): void; delete(name: string): void }
  }
  const win = doc.defaultView as (Window & { Highlight?: new (...r: Range[]) => unknown }) | null
  const cssApi = (win && (win as unknown as { CSS?: HighlightApi }).CSS) || null

  /** Caractère comparable : minuscule, sans accent (un caractère pour un caractère). */
  function fold(ch: string): string {
    const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '')
    return (base.length === 1 ? base : ch).toLowerCase()
  }

  function textNodes(): Text[] {
    const out: Text[] = []
    const walk = (n: Node): void => {
      if (n.nodeType === 3) {
        out.push(n as Text)
        return
      }
      if (n.nodeType !== 1) return
      const el = n as Element
      if (
        el.hasAttribute(HELPER) ||
        /^(SCRIPT|STYLE|TEMPLATE|MJX-CONTAINER|SVG)$/i.test(el.nodeName)
      ) {
        return
      }
      for (let c = el.firstChild; c; c = c.nextSibling) walk(c)
    }
    if (doc.body) walk(doc.body)
    return out
  }

  function paint(): void {
    if (!cssApi || !cssApi.highlights || !win || !win.Highlight) return
    const H = win.Highlight
    if (ranges.length) {
      cssApi.highlights.set('nf-find', new H(...ranges))
      if (current >= 0 && ranges[current]) {
        cssApi.highlights.set('nf-find-current', new H(ranges[current]))
      } else cssApi.highlights.delete('nf-find-current')
    } else {
      cssApi.highlights.delete('nf-find')
      cssApi.highlights.delete('nf-find-current')
    }
  }

  function showCount(): void {
    if (!count) return
    count.textContent = !query
      ? ''
      : ranges.length
        ? current + 1 + ' / ' + ranges.length + (ranges.length >= MAX ? '+' : '')
        : 'Aucun résultat'
  }

  function reveal(): void {
    const r = ranges[current]
    if (!r || !win) return
    const rect = r.getBoundingClientRect()
    const h = win.innerHeight || 0
    if (rect.top < 60 || rect.bottom > h - 20) {
      win.scrollBy({ top: rect.top - h / 3, behavior: 'smooth' })
    }
  }

  function search(q: string): number {
    query = q
    ranges = []
    current = -1
    const needle = Array.from(q)
      .filter((c) => c !== ZW)
      .map(fold)
      .join('')
    if (needle.trim()) {
      // Texte de la note mis à plat, avec pour chaque caractère son nœud et sa position
      const nodes = textNodes()
      let hay = ''
      const nodeOf: number[] = []
      const offOf: number[] = []
      nodes.forEach((t, ni) => {
        const data = t.data
        for (let i = 0; i < data.length; i++) {
          const ch = data.charAt(i)
          if (ch === ZW) continue
          hay += fold(ch)
          nodeOf.push(ni)
          offOf.push(i)
        }
      })
      let from = 0
      while (ranges.length < MAX) {
        const at = hay.indexOf(needle, from)
        if (at === -1) break
        const end = at + needle.length - 1
        const r = doc.createRange()
        r.setStart(nodes[nodeOf[at]], offOf[at])
        r.setEnd(nodes[nodeOf[end]], offOf[end] + 1)
        ranges.push(r)
        from = at + needle.length
      }
      if (ranges.length) current = 0
    }
    paint()
    showCount()
    reveal()
    return ranges.length
  }

  function step(delta: number): void {
    if (!ranges.length) return
    current = (current + delta + ranges.length) % ranges.length
    paint()
    showCount()
    reveal()
  }

  function ensureBar(): void {
    if (bar) return
    if (doc.head && !doc.getElementById('nf-find-style')) {
      const st = doc.createElement('style')
      st.id = 'nf-find-style'
      st.setAttribute(HELPER, 'true')
      st.textContent = [
        '::highlight(nf-find){background-color:rgba(250,204,21,.35);}',
        '::highlight(nf-find-current){background-color:#f59e0b;color:#111;}',
        '.nf-find{position:fixed;top:10px;right:14px;z-index:2147483600;display:flex;align-items:center;gap:4px;',
        'padding:5px 6px 5px 10px;border-radius:9px;background:rgba(24,24,27,.97);border:1px solid rgba(255,255,255,.14);',
        'box-shadow:0 10px 28px rgba(0,0,0,.5);font:13px "Segoe UI",system-ui,sans-serif;color:#e4e4e7;}',
        '.nf-find input{width:200px;border:0;outline:none;background:transparent;color:#f4f4f5;font:inherit;}',
        '.nf-find .nf-find-count{min-width:64px;text-align:right;color:#a1a1aa;font-size:12px;font-variant-numeric:tabular-nums;}',
        '.nf-find button{all:unset;display:grid;place-items:center;width:24px;height:24px;border-radius:6px;cursor:pointer;color:#a1a1aa;}',
        '.nf-find button:hover{background:rgba(255,255,255,.1);color:#fff;}'
      ].join('')
      doc.head.appendChild(st)
    }
    const el = doc.createElement('div')
    el.className = 'nf-find'
    el.setAttribute(HELPER, 'true')
    el.setAttribute('contenteditable', 'false')
    el.setAttribute('role', 'search')
    const inp = doc.createElement('input')
    inp.type = 'text'
    inp.placeholder = 'Rechercher dans la note'
    inp.setAttribute('aria-label', 'Rechercher dans la note')
    inp.spellcheck = false
    const cnt = doc.createElement('span')
    cnt.className = 'nf-find-count'
    cnt.setAttribute('aria-live', 'polite')
    const mk = (label: string, title: string, run: () => void): HTMLButtonElement => {
      const b = doc.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.title = title
      b.setAttribute('aria-label', title)
      b.addEventListener('mousedown', (e) => e.preventDefault())
      b.addEventListener('click', (e) => {
        e.preventDefault()
        run()
      })
      return b
    }
    el.appendChild(inp)
    el.appendChild(cnt)
    el.appendChild(mk('↑', 'Précédent (Maj+Entrée)', () => step(-1)))
    el.appendChild(mk('↓', 'Suivant (Entrée)', () => step(1)))
    el.appendChild(mk('✕', 'Fermer (Échap)', () => close()))
    // Les touches de la barre ne doivent pas atteindre l'édition de la note
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Enter') {
        e.preventDefault()
        step(e.shiftKey ? -1 : 1)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    })
    inp.addEventListener('input', (e) => {
      e.stopPropagation()
      search(inp.value)
    })
    inp.addEventListener('beforeinput', (e) => e.stopPropagation())
    bar = el
    input = inp
    count = cnt
  }

  function open(initial?: string): void {
    ensureBar()
    if (!bar || !input) return
    if (!bar.isConnected) doc.documentElement.appendChild(bar)
    bar.style.display = 'flex'
    if (initial && initial.trim() && initial.indexOf('\n') === -1) input.value = initial.trim()
    input.focus()
    input.select()
    if (opts.onState) opts.onState(true)
    search(input.value)
  }

  function close(): void {
    if (!bar || bar.style.display === 'none') return
    bar.style.display = 'none'
    ranges = []
    current = -1
    paint()
    if (opts.onState) opts.onState(false)
  }

  // Ctrl+F (avant les autres raccourcis de l'aperçu), Échap n'importe où pendant que la barre est ouverte
  if (win) {
    win.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        const k = (e.key || '').toLowerCase()
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && k === 'f') {
          e.preventDefault()
          e.stopImmediatePropagation()
          const sel = doc.getSelection()
          open(sel && !sel.isCollapsed ? sel.toString() : '')
          return
        }
        if (e.key === 'Escape' && bar && bar.style.display !== 'none' && e.target !== input) {
          e.preventDefault()
          e.stopImmediatePropagation()
          close()
        }
      },
      true
    )
  }

  return {
    open,
    close,
    isOpen: () => !!bar && bar.style.display !== 'none',
    search,
    next: () => step(1),
    previous: () => step(-1),
    state: () => ({ index: current + 1, total: ranges.length }),
    refresh: () => {
      if (bar && bar.style.display !== 'none' && query) {
        const keep = current
        search(query)
        if (keep > 0 && keep < ranges.length) {
          current = keep
          paint()
          showCount()
        }
      }
    }
  }
}
