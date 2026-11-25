/**
 * Calculs du dessin à main levée d'un canvas (<svg class="canvas-ink"> > <path class="ink …">) : tracé lissé,
 * déplacement, distance, et redressement d'un tracé en ligne, rectangle, ellipse ou triangle.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */
export interface InkPoint {
  x: number
  y: number
}

export interface InkBox {
  x: number
  y: number
  w: number
  h: number
}

export type Straightened =
  | { kind: 'line'; from: InkPoint; to: InkPoint }
  | ({ kind: 'shape'; type: 'rect' | 'ellipse' | 'tri' } & InkBox)

export interface InkKit {
  /** Retire les points qui s'écartent de moins de tolerance px du tracé. */
  simplify(points: InkPoint[], tolerance: number): InkPoint[]
  /** Tracé SVG lissé (M, Q et L seulement). */
  toPath(points: InkPoint[]): string
  /** Points d'un tracé (extrémités et points de contrôle). */
  points(d: string): InkPoint[]
  translate(d: string, dx: number, dy: number): string
  distance(d: string, p: InkPoint): number
  box(d: string): InkBox
  /** Forme nette la plus proche d'un tracé fait à la main ; null s'il n'y ressemble pas. */
  straighten(points: InkPoint[]): Straightened | null
}

export function createInkKit(): InkKit {
  const n = (v: number): number => Math.round(v * 10) / 10

  function toSegment(p: InkPoint, a: InkPoint, b: InkPoint): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0
    return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y)
  }

  function simplify(points: InkPoint[], tolerance: number): InkPoint[] {
    if (points.length < 3) return points.slice()
    const keep: boolean[] = points.map(() => false)
    keep[0] = true
    keep[points.length - 1] = true
    // Pile plutôt que récursion : un long tracé a des milliers de points
    const stack: Array<[number, number]> = [[0, points.length - 1]]
    while (stack.length) {
      const span = stack.pop()!
      let far = -1
      let best = tolerance
      for (let i = span[0] + 1; i < span[1]; i++) {
        const d = toSegment(points[i], points[span[0]], points[span[1]])
        if (d > best) {
          best = d
          far = i
        }
      }
      if (far === -1) continue
      keep[far] = true
      stack.push([span[0], far], [far, span[1]])
    }
    return points.filter((_, i) => keep[i])
  }

  function toPath(points: InkPoint[]): string {
    if (!points.length) return ''
    const xy = (p: InkPoint): string => n(p.x) + ' ' + n(p.y)
    const first = points[0]
    if (points.length === 1) return 'M ' + xy(first) + ' L ' + n(first.x + 0.1) + ' ' + n(first.y)
    let d = 'M ' + xy(first)
    for (let i = 1; i < points.length - 1; i++) {
      const next = points[i + 1]
      const mid = { x: (points[i].x + next.x) / 2, y: (points[i].y + next.y) / 2 }
      d += ' Q ' + xy(points[i]) + ' ' + xy(mid)
    }
    return d + ' L ' + xy(points[points.length - 1])
  }

  function points(d: string): InkPoint[] {
    const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
    const out: InkPoint[] = []
    for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i], y: nums[i + 1] })
    return out
  }

  function translate(d: string, dx: number, dy: number): string {
    let i = 0
    return d.replace(/-?\d+(?:\.\d+)?/g, (v) => String(n(parseFloat(v) + (i++ % 2 ? dy : dx))))
  }

  function distance(d: string, p: InkPoint): number {
    const list = points(d)
    if (!list.length) return Infinity
    let best = Math.hypot(list[0].x - p.x, list[0].y - p.y)
    for (let i = 1; i < list.length; i++) best = Math.min(best, toSegment(p, list[i - 1], list[i]))
    return best
  }

  function boxOf(list: InkPoint[]): InkBox {
    if (!list.length) return { x: 0, y: 0, w: 0, h: 0 }
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    list.forEach((p) => {
      left = Math.min(left, p.x)
      top = Math.min(top, p.y)
      right = Math.max(right, p.x)
      bottom = Math.max(bottom, p.y)
    })
    return { x: left, y: top, w: right - left, h: bottom - top }
  }

  function straighten(list: InkPoint[]): Straightened | null {
    if (list.length < 2) return null
    const a = list[0]
    const b = list[list.length - 1]
    let length = 0
    for (let i = 1; i < list.length; i++) {
      length += Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y)
    }
    if (length < 12) return null
    const gap = Math.hypot(a.x - b.x, a.y - b.y)
    if (gap > length * 0.9) {
      // Presque horizontale ou verticale : tout à fait
      const to = { x: b.x, y: b.y }
      if (Math.abs(b.y - a.y) < Math.abs(b.x - a.x) * 0.1) to.y = a.y
      else if (Math.abs(b.x - a.x) < Math.abs(b.y - a.y) * 0.1) to.x = a.x
      return { kind: 'line', from: { x: a.x, y: a.y }, to }
    }
    const box = boxOf(list)
    if (gap > length * 0.25 || box.w < 18 || box.h < 18) return null
    // Aire du tracé comparée à celle de sa boîte : rectangle ≈ 1, ellipse ≈ 0,79, triangle ≈ 0,5
    let area = 0
    list.forEach((p, i) => {
      const next = list[(i + 1) % list.length]
      area += p.x * next.y - next.x * p.y
    })
    const filled = Math.abs(area / 2) / (box.w * box.h)
    if (filled < 0.35) return null
    const type = filled > 0.89 ? 'rect' : filled > 0.66 ? 'ellipse' : 'tri'
    return { kind: 'shape', type, x: box.x, y: box.y, w: box.w, h: box.h }
  }

  return {
    simplify,
    toPath,
    points,
    translate,
    distance,
    box: (d) => boxOf(points(d)),
    straighten
  }
}
