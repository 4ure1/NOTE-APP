/**
 * Tracés des formes d'un canvas (.node.shape.sh-<type>) : le contour est un SVG statique dans la note
 * (<svg class="shape-bg">), redessiné seulement après un geste (taille, texte).
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */
export interface ShapeKit {
  has(type: string): boolean
  /** Tracé SVG d'une forme de w × h px ; '' si le type est inconnu. */
  path(type: string, w: number, h: number): string
  /** Type d'après les classes d'un élément ('' : pas une forme). */
  typeOf(node: Element): string
  /** Point d'accroche d'un bord, en fraction de la taille (un triangle n'a rien au milieu de sa boîte). */
  anchor(type: string, side: 'top' | 'right' | 'bottom' | 'left'): { x: number; y: number }
  /** Compartiments d'une forme (classe, interface), titre non compris. */
  sections(type: string): number
  /** Redessine le contour à la taille donnée (le recrée s'il manque) ; true si quelque chose a changé. */
  draw(node: Element, w: number, h: number): boolean
}

export function createShapeKit(): ShapeKit {
  const SVG_NS = 'http://www.w3.org/2000/svg'
  const n = (v: number): number => Math.round(v * 10) / 10

  function poly(w: number, h: number, points: number[][]): string {
    return (
      points.map((p, i) => (i ? 'L ' : 'M ') + n(p[0] * w) + ' ' + n(p[1] * h)).join(' ') + ' Z'
    )
  }

  function roundRect(w: number, h: number, radius: number): string {
    const r = Math.min(radius, w / 2, h / 2)
    const arc = ' A ' + n(r) + ' ' + n(r) + ' 0 0 1 '
    return (
      'M ' +
      n(r) +
      ' 0 H ' +
      n(w - r) +
      arc +
      n(w) +
      ' ' +
      n(r) +
      ' V ' +
      n(h - r) +
      arc +
      n(w - r) +
      ' ' +
      n(h) +
      ' H ' +
      n(r) +
      arc +
      '0 ' +
      n(h - r) +
      ' V ' +
      n(r) +
      arc +
      n(r) +
      ' 0 Z'
    )
  }

  function ellipse(w: number, h: number): string {
    const arc = ' A ' + n(w / 2) + ' ' + n(h / 2) + ' 0 1 1 '
    return 'M 0 ' + n(h / 2) + arc + n(w) + ' ' + n(h / 2) + arc + '0 ' + n(h / 2) + ' Z'
  }

  function star(w: number, h: number): string {
    const points: number[][] = []
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 0.21 : 0.5
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      // Boîte de l'étoile ramenée à toute la hauteur
      points.push([0.5 + (r * Math.cos(a)) / 0.951, (0.5 + r * Math.sin(a)) / 0.905])
    }
    return poly(w, h, points)
  }

  /** Suite de commandes en fractions de la taille : « M 0.1 0.2 C … ». */
  function scaled(w: number, h: number, d: string): string {
    let axis = 0
    return d
      .split(' ')
      .map((t) => {
        if (/^[A-Z]$/.test(t)) {
          axis = 0
          return t
        }
        const v = parseFloat(t) * (axis % 2 ? h : w)
        axis++
        return String(n(v))
      })
      .join(' ')
  }

  const PATHS: Record<string, (w: number, h: number) => string> = {
    rect: (w, h) => 'M 0 0 H ' + n(w) + ' V ' + n(h) + ' H 0 Z',
    round: (w, h) => roundRect(w, h, 14),
    pill: (w, h) => roundRect(w, h, 999),
    ellipse,
    star,
    tri: (w, h) =>
      poly(w, h, [
        [0.5, 0],
        [1, 1],
        [0, 1]
      ]),
    diamond: (w, h) =>
      poly(w, h, [
        [0.5, 0],
        [1, 0.5],
        [0.5, 1],
        [0, 0.5]
      ]),
    hexa: (w, h) =>
      poly(w, h, [
        [0.2, 0],
        [0.8, 0],
        [1, 0.5],
        [0.8, 1],
        [0.2, 1],
        [0, 0.5]
      ]),
    arrow: (w, h) =>
      poly(w, h, [
        [0, 0.26],
        [0.64, 0.26],
        [0.64, 0],
        [1, 0.5],
        [0.64, 1],
        [0.64, 0.74],
        [0, 0.74]
      ]),
    para: (w, h) =>
      poly(w, h, [
        [0.16, 0],
        [1, 0],
        [0.84, 1],
        [0, 1]
      ]),
    bubble: (w, h) => {
      const body = h * 0.78
      const r = Math.min(12, w / 4, body / 3)
      const q = (x: number, y: number, x2: number, y2: number): string =>
        ' Q ' + n(x) + ' ' + n(y) + ' ' + n(x2) + ' ' + n(y2)
      return (
        'M ' +
        n(r) +
        ' 0 H ' +
        n(w - r) +
        q(w, 0, w, r) +
        ' V ' +
        n(body - r) +
        q(w, body, w - r, body) +
        ' H ' +
        n(w * 0.42) +
        ' L ' +
        n(w * 0.2) +
        ' ' +
        n(h) +
        ' L ' +
        n(w * 0.24) +
        ' ' +
        n(body) +
        ' H ' +
        n(r) +
        q(0, body, 0, body - r) +
        ' V ' +
        n(r) +
        q(0, 0, r, 0) +
        ' Z'
      )
    },
    cloud: (w, h) =>
      scaled(
        w,
        h,
        'M 0.25 0.97 C -0.06 1.02 -0.06 0.5 0.17 0.48 C 0.15 0.06 0.52 -0.08 0.6 0.22 ' +
          'C 0.8 0.06 0.97 0.28 0.88 0.5 C 1.06 0.58 1.03 1 0.78 0.97 Z'
      ),
    db: (w, h) => {
      const r = Math.min(h * 0.16, 22)
      const arc = ' A ' + n(w / 2) + ' ' + n(r) + ' 0 0 '
      return (
        'M 0 ' +
        n(r) +
        arc +
        '1 ' +
        n(w) +
        ' ' +
        n(r) +
        ' V ' +
        n(h - r) +
        arc +
        '1 0 ' +
        n(h - r) +
        ' Z M 0 ' +
        n(r) +
        arc +
        '0 ' +
        n(w) +
        ' ' +
        n(r)
      )
    },
    docu: (w, h) => scaled(w, h, 'M 0 0 L 1 0 L 1 0.88 Q 0.75 0.72 0.5 0.88 Q 0.25 1.04 0 0.88 Z'),
    klass: (w, h) => PATHS.rect(w, h),
    iface: (w, h) => PATHS.rect(w, h),
    actor: (w, h) => {
      // Le nom est sous le personnage
      const H = Math.max(20, h - 26)
      const W = Math.min(w, H * 0.62)
      const c = w / 2
      const r = H * 0.14
      return (
        'M ' +
        n(c - r) +
        ' ' +
        n(r) +
        ' a ' +
        n(r) +
        ' ' +
        n(r) +
        ' 0 1 0 ' +
        n(2 * r) +
        ' 0' +
        ' a ' +
        n(r) +
        ' ' +
        n(r) +
        ' 0 1 0 ' +
        n(-2 * r) +
        ' 0' +
        ' M ' +
        n(c) +
        ' ' +
        n(2 * r) +
        ' V ' +
        n(H * 0.64) +
        ' M ' +
        n(c - W / 2) +
        ' ' +
        n(H * 0.4) +
        ' H ' +
        n(c + W / 2) +
        ' M ' +
        n(c - W * 0.42) +
        ' ' +
        n(H) +
        ' L ' +
        n(c) +
        ' ' +
        n(H * 0.64) +
        ' L ' +
        n(c + W * 0.42) +
        ' ' +
        n(H)
      )
    },
    pack: (w, h) => {
      const tab = Math.min(18, h / 3)
      return (
        'M 0 ' +
        n(tab) +
        ' V 0 H ' +
        n(w * 0.42) +
        ' V ' +
        n(tab) +
        ' H ' +
        n(w) +
        ' V ' +
        n(h) +
        ' H 0 V ' +
        n(tab) +
        ' H ' +
        n(w * 0.42)
      )
    },
    memo: (w, h) => {
      const f = Math.min(16, w / 3, h / 3)
      return (
        'M 0 0 H ' +
        n(w - f) +
        ' L ' +
        n(w) +
        ' ' +
        n(f) +
        ' V ' +
        n(h) +
        ' H 0 Z M ' +
        n(w - f) +
        ' 0 V ' +
        n(f) +
        ' H ' +
        n(w)
      )
    },
    comp: (w, h) =>
      PATHS.rect(w, h) +
      ' M ' +
      n(w - 30) +
      ' 8 H ' +
      n(w - 10) +
      ' V 26 H ' +
      n(w - 30) +
      ' Z M ' +
      n(w - 35) +
      ' 13 H ' +
      n(w - 25) +
      ' M ' +
      n(w - 35) +
      ' 21 H ' +
      n(w - 25),
    life: (w, h) => {
      const top = Math.min(36, h)
      let d = 'M 0 0 H ' + n(w) + ' V ' + n(top) + ' H 0 Z'
      for (let y = top + 4; y < h; y += 12)
        d += ' M ' + n(w / 2) + ' ' + n(y) + ' V ' + n(Math.min(h, y + 7))
      return d
    },
    start: (w, h) => ellipse(w, h),
    end: (w, h) => {
      const ring = (k: number): string => {
        const rx = (w / 2) * k
        const ry = (h / 2) * k
        const arc = ' a ' + n(rx) + ' ' + n(ry) + ' 0 1 0 '
        return (
          'M ' + n(w / 2 - rx) + ' ' + n(h / 2) + arc + n(2 * rx) + ' 0' + arc + n(-2 * rx) + ' 0 Z'
        )
      }
      return ring(1) + ' ' + ring(0.86) + ' ' + ring(0.58)
    },
    sub: (w, h) =>
      'M 0 0 H ' +
      n(w) +
      ' V ' +
      n(h) +
      ' H 0 Z M 10 0 V ' +
      n(h) +
      ' M ' +
      n(w - 10) +
      ' 0 V ' +
      n(h)
  }

  const ANCHORS: Record<string, Record<string, [number, number]>> = {
    tri: { left: [0.25, 0.5], right: [0.75, 0.5] },
    para: { left: [0.08, 0.5], right: [0.92, 0.5] },
    bubble: { bottom: [0.5, 0.78], left: [0, 0.39], right: [1, 0.39] },
    cloud: { top: [0.45, 0.06], bottom: [0.5, 0.97], left: [0.01, 0.74], right: [0.97, 0.75] },
    star: { left: [0.19, 0.6], right: [0.81, 0.6], bottom: [0.5, 0.785] },
    arrow: { top: [0.64, 0], bottom: [0.64, 1] },
    docu: { bottom: [0.5, 0.88] },
    actor: { left: [0.22, 0.3], right: [0.78, 0.3] },
    pack: { top: [0.2, 0] },
    life: { left: [0.5, 0.5], right: [0.5, 0.5] }
  }
  const MIDDLE: Record<string, [number, number]> = {
    top: [0.5, 0],
    right: [1, 0.5],
    bottom: [0.5, 1],
    left: [0, 0.5]
  }

  // 'ink' : dessin à main levée gardé comme forme, ses tracés ne sont jamais recalculés
  const has = (type: string): boolean =>
    type === 'ink' || Object.prototype.hasOwnProperty.call(PATHS, type)

  function path(type: string, w: number, h: number): string {
    return type !== 'ink' && has(type) ? PATHS[type](Math.max(1, w), Math.max(1, h)) : ''
  }

  function typeOf(node: Element): string {
    if (!node.classList.contains('shape')) return ''
    for (let i = 0; i < node.classList.length; i++) {
      const c = node.classList[i]
      if (c.indexOf('sh-') === 0 && has(c.slice(3))) return c.slice(3)
    }
    return ''
  }

  function anchor(
    type: string,
    side: 'top' | 'right' | 'bottom' | 'left'
  ): { x: number; y: number } {
    const own = has(type) && ANCHORS[type] ? ANCHORS[type][side] : undefined
    const p = own || MIDDLE[side]
    return { x: p[0], y: p[1] }
  }

  const sections = (type: string): number => (type === 'klass' ? 2 : type === 'iface' ? 1 : 0)

  function draw(node: Element, w: number, h: number): boolean {
    const type = typeOf(node)
    if (!type || type === 'ink' || !(w > 0) || !(h > 0)) return false
    const doc = node.ownerDocument
    let changed = false
    let svg = Array.from(node.children).find((c) => c.classList.contains('shape-bg'))
    if (!svg) {
      svg = doc.createElementNS(SVG_NS, 'svg')
      svg.setAttribute('class', 'shape-bg')
      svg.setAttribute('preserveAspectRatio', 'none')
      node.insertBefore(svg, node.firstChild)
      changed = true
    }
    let line = svg.querySelector('path')
    if (!line) {
      line = doc.createElementNS(SVG_NS, 'path')
      svg.appendChild(line)
      changed = true
    }
    // Compartiment effacé : recréé vide
    for (
      let missing = sections(type) - node.querySelectorAll('.uml-sec').length;
      missing > 0;
      missing--
    ) {
      const sec = doc.createElement('div')
      sec.className = 'uml-sec'
      const p = doc.createElement('p')
      p.appendChild(doc.createElement('br'))
      sec.appendChild(p)
      node.appendChild(sec)
      changed = true
    }
    const box = '0 0 ' + n(w) + ' ' + n(h)
    if (svg.getAttribute('viewBox') !== box) {
      svg.setAttribute('viewBox', box)
      changed = true
    }
    const d = path(type, w, h)
    if (line.getAttribute('d') !== d) {
      line.setAttribute('d', d)
      changed = true
    }
    return changed
  }

  return { has, path, typeOf, anchor, sections, draw }
}
