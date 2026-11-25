/**
 * Choix d'une icône dans l'aperçu (barre d'une carte, clic droit) : recherche, couleur et taille.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */
export interface PickerIcon {
  id: string
  label: string
  words: string
  body: string
}

export interface IconPickerOptions {
  icons: PickerIcon[]
  sizes: Array<{ id: string; label: string; short: string }>
  colors: Array<{ id: string; label: string; hex: string }>
  onState?: (open: boolean) => void
}

export interface IconPicker {
  /** Ouvre le choix près d'un point de la fenêtre ; pick reçoit le SVG de l'icône. */
  open(x: number, y: number, pick: (html: string) => void, size?: string): void
  close(): void
  isOpen(): boolean
}

export function createIconPicker(doc: Document, options: IconPickerOptions): IconPicker {
  const HELPER = 'data-injected-preview-helpers'
  const view = doc.defaultView
  let panel: HTMLElement | null = null
  let grid: HTMLElement | null = null
  let picked: ((html: string) => void) | null = null
  let color = ''
  let size = ''
  let query = ''

  const plain = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

  function ensureStyle(): void {
    if (!doc.head || doc.getElementById('nf-icons-style')) return
    const style = doc.createElement('style')
    style.id = 'nf-icons-style'
    style.setAttribute(HELPER, 'true')
    style.textContent = [
      '.nf-icons{position:fixed;z-index:2147483100;width:292px;box-sizing:border-box;padding:8px;border-radius:9px;',
      'background:#202024;border:1px solid rgba(255,255,255,0.14);box-shadow:0 12px 30px rgba(0,0,0,0.5);',
      'font:13px "Segoe UI",sans-serif;color:#d4d4d8;user-select:none;}',
      '.nf-icons input{all:unset;display:block;box-sizing:border-box;width:100%;height:28px;padding:0 8px;border-radius:6px;',
      'background:#2c2c31;color:#f4f4f5;font:13px "Segoe UI",sans-serif;cursor:text;user-select:text;}',
      '.nf-icons input:focus{box-shadow:0 0 0 1.5px #38bdf8;}',
      '.nf-icons input::placeholder{color:#8b8b93;}',
      '.nf-icons-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:1px;max-height:190px;overflow-y:auto;margin:6px 0;}',
      '.nf-icons button{all:unset;display:grid;place-items:center;height:32px;border-radius:6px;cursor:pointer;color:#d4d4d8;}',
      '.nf-icons button:hover,.nf-icons button:focus-visible{background:rgba(56,189,248,0.2);color:#fff;}',
      '.nf-icons-grid svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}',
      '.nf-icons-row{display:flex;align-items:center;gap:3px;padding-top:6px;border-top:1px solid rgba(255,255,255,.12);}',
      '.nf-icons-row button{width:22px;height:22px;flex:none;}',
      '.nf-icons-row span{width:14px;height:14px;border-radius:50%;}',
      '.nf-icons-row button.nf-on span{box-shadow:0 0 0 2px #202024,0 0 0 3.5px #38bdf8;}',
      '.nf-icons-row button.nf-size.nf-on{background:rgba(56,189,248,0.26);color:#fff;}',
      '.nf-icons-none{padding:10px 4px;color:#9a9aa2;grid-column:1/-1;}'
    ].join('')
    doc.head.appendChild(style)
  }

  function htmlOf(icon: PickerIcon): string {
    const classes = ['ico']
    if (size) classes.push('ico-' + size)
    if (color) classes.push(color)
    return (
      '<svg class="' +
      classes.join(' ') +
      '" viewBox="0 0 24 24" role="img" aria-label="' +
      icon.label +
      '">' +
      icon.body +
      '</svg>'
    )
  }

  function found(): PickerIcon[] {
    const q = plain(query.trim())
    return q
      ? options.icons.filter((i) => plain(i.label + ' ' + i.words).indexOf(q) !== -1)
      : options.icons
  }

  function fill(): void {
    if (!grid) return
    grid.innerHTML = ''
    const list = found()
    if (!list.length) {
      const none = doc.createElement('div')
      none.className = 'nf-icons-none'
      none.textContent = 'Aucune icône'
      grid.appendChild(none)
    }
    list.forEach((icon) => {
      const b = doc.createElement('button')
      b.setAttribute('type', 'button')
      b.setAttribute('data-icon', icon.id)
      b.setAttribute('aria-label', icon.label)
      b.title = icon.label
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon.body + '</svg>'
      grid!.appendChild(b)
    })
  }

  function drawRow(row: HTMLElement): void {
    row.innerHTML = ''
    const add = (
      attr: string,
      value: string,
      title: string,
      html: string,
      on: boolean,
      cls: string
    ): void => {
      const b = doc.createElement('button')
      b.setAttribute('type', 'button')
      b.setAttribute(attr, value)
      b.setAttribute('aria-label', title)
      b.setAttribute('aria-pressed', String(on))
      b.title = title
      b.className = cls + (on ? ' nf-on' : '')
      b.innerHTML = html
      row.appendChild(b)
    }
    options.colors.forEach((c) =>
      add(
        'data-ico-color',
        c.id,
        c.label,
        '<span style="background:' + c.hex + '"></span>',
        c.id === color,
        ''
      )
    )
    const gap = doc.createElement('i')
    gap.style.flex = '1'
    row.appendChild(gap)
    options.sizes.forEach((s) =>
      add('data-ico-size', s.id, s.label, s.short, s.id === size, 'nf-size')
    )
  }

  function close(): void {
    if (panel) panel.remove()
    if (panel && options.onState) options.onState(false)
    panel = null
    grid = null
    picked = null
  }

  function open(x: number, y: number, pick: (html: string) => void, startSize?: string): void {
    close()
    ensureStyle()
    query = ''
    if (startSize !== undefined) size = startSize
    picked = pick
    const p = doc.createElement('div')
    p.className = 'nf-icons'
    p.setAttribute(HELPER, 'true')
    p.setAttribute('contenteditable', 'false')
    const input = doc.createElement('input')
    input.setAttribute('type', 'text')
    input.setAttribute('placeholder', 'Chercher une icône')
    input.setAttribute('aria-label', 'Chercher une icône')
    input.setAttribute('spellcheck', 'false')
    p.appendChild(input)
    grid = doc.createElement('div')
    grid.className = 'nf-icons-grid'
    p.appendChild(grid)
    const row = doc.createElement('div')
    row.className = 'nf-icons-row'
    drawRow(row)
    p.appendChild(row)
    fill()
    doc.documentElement.appendChild(p)
    const vw = view ? view.innerWidth : 1000
    const vh = view ? view.innerHeight : 800
    p.style.left = Math.max(6, Math.min(x, vw - (p.offsetWidth || 292) - 6)) + 'px'
    p.style.top = Math.max(6, Math.min(y, vh - (p.offsetHeight || 270) - 6)) + 'px'
    panel = p
    if (options.onState) options.onState(true)
    input.focus()
  }

  function take(id: string | null): void {
    const icon = options.icons.find((i) => i.id === id)
    const run = picked
    close()
    if (icon && run) run(htmlOf(icon))
  }

  function onPointerDown(e: PointerEvent): void {
    if (!panel) return
    const target = e.target as Element | null
    if (!target || !panel.contains(target)) {
      close()
      return
    }
    e.stopImmediatePropagation()
    if (target.closest('input')) return
    e.preventDefault()
    const icon = target.closest('[data-icon]')
    const c = target.closest('[data-ico-color]')
    const s = target.closest('[data-ico-size]')
    if (icon) take(icon.getAttribute('data-icon'))
    else if (c) color = c.getAttribute('data-ico-color') || ''
    else if (s) size = s.getAttribute('data-ico-size') || ''
    const row = panel && panel.querySelector('.nf-icons-row')
    if ((c || s) && row) drawRow(row as HTMLElement)
  }

  // Champ de recherche : rien n'arrive à l'aperçu (menu « / », Entrée, collage…)
  function onField(e: Event): void {
    if (!panel) return
    const target = e.target as Element | null
    if (e.type === 'keydown' && (e as KeyboardEvent).key === 'Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      close()
      return
    }
    if (!target || !panel.contains(target)) return
    e.stopImmediatePropagation()
    if (e.type === 'input') {
      query = (target as HTMLInputElement).value
      fill()
    } else if (e.type === 'keydown') {
      const key = (e as KeyboardEvent).key
      const on = target.closest('[data-icon]')
      if (key === 'Enter' || (key === ' ' && on)) {
        e.preventDefault()
        const list = found()
        take(on ? on.getAttribute('data-icon') : list.length ? list[0].id : null)
      }
    }
  }

  if (view) {
    view.addEventListener('pointerdown', onPointerDown as EventListener, true)
    ;['keydown', 'keyup', 'keypress', 'beforeinput', 'input', 'paste', 'copy', 'cut'].forEach((t) =>
      view.addEventListener(t, onField, true)
    )
    view.addEventListener('blur', close)
  }

  return { open, close, isOpen: () => !!panel }
}
