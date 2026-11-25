/**
 * Géométrie des flèches entre cartes d'un canvas (.canvas > .node) : points d'accroche au milieu des
 * bords, courbes de Bézier souples, pointe de flèche, et distance d'un point à une flèche.
 *
 * Fonction autonome (aucun import ni constante externe) : sa source est injectée dans l'iframe
 * d'aperçu (CodeWorkspace.tsx) via toString().
 */

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left'
export interface CanvasBox {
  x: number
  y: number
  w: number
  h: number
}
export interface CanvasPoint {
  x: number
  y: number
}
export interface CanvasEnd {
  node: string
  side: CanvasSide
  /** Hauteur sur une ligne de vie (0 à 1). */
  at?: number
}

/** Sorte de flèche : '' = pointe pleine ; les autres sont celles d'UML (classe lk-<sorte>). */
export type LinkKind = '' | 'plain' | 'inherit' | 'realize' | 'depend' | 'aggr' | 'compo'

export interface LinkLabel {
  x: number
  y: number
  align: 'start' | 'middle' | 'end'
}

/** Zone visible du canvas : une courbe qui en sortirait serait coupée (côtés absents = libres). */
export interface CanvasBounds {
  minX?: number
  minY?: number
  maxY?: number
}

export interface CanvasGeometry {
  SIDES: CanvasSide[]
  anchor(box: CanvasBox, side: CanvasSide): CanvasPoint
  normal(side: CanvasSide): CanvasPoint
  nearestSide(box: CanvasBox, p: CanvasPoint): CanvasSide
  /** Tracé d'une flèche ; endSide null = extrémité libre (pendant le glisser). */
  linkPath(
    from: CanvasPoint,
    fromSide: CanvasSide,
    to: CanvasPoint,
    toSide: CanvasSide | null,
    bounds?: CanvasBounds,
    kind?: LinkKind
  ): { line: string; head: string; from: LinkLabel; mid: LinkLabel; to: LinkLabel }
  parseEnd(value: string | null): CanvasEnd | null
  formatEnd(end: CanvasEnd): string
  /** Distance d'un point à la courbe d'un tracé produit par linkPath (Infinity si illisible). */
  distanceToLine(line: string, p: CanvasPoint): number
  contains(box: CanvasBox, p: CanvasPoint, margin: number): boolean
}

export function createCanvasGeometry(): CanvasGeometry {
  const SIDES: CanvasSide[] = ['top', 'right', 'bottom', 'left']
  const HEAD = 11

  const round = (v: number): number => Math.round(v * 10) / 10
  const fmt = (p: CanvasPoint): string => round(p.x) + ' ' + round(p.y)

  function normal(side: CanvasSide): CanvasPoint {
    if (side === 'top') return { x: 0, y: -1 }
    if (side === 'right') return { x: 1, y: 0 }
    if (side === 'bottom') return { x: 0, y: 1 }
    return { x: -1, y: 0 }
  }

  function anchor(box: CanvasBox, side: CanvasSide): CanvasPoint {
    if (side === 'top') return { x: box.x + box.w / 2, y: box.y }
    if (side === 'right') return { x: box.x + box.w, y: box.y + box.h / 2 }
    if (side === 'bottom') return { x: box.x + box.w / 2, y: box.y + box.h }
    return { x: box.x, y: box.y + box.h / 2 }
  }

  function nearestSide(box: CanvasBox, p: CanvasPoint): CanvasSide {
    let best: CanvasSide = 'top'
    let bestDist = Infinity
    for (const side of SIDES) {
      const a = anchor(box, side)
      const d = Math.hypot(a.x - p.x, a.y - p.y)
      if (d < bestDist) {
        bestDist = d
        best = side
      }
    }
    return best
  }

  function linkPath(
    from: CanvasPoint,
    fromSide: CanvasSide,
    to: CanvasPoint,
    toSide: CanvasSide | null,
    bounds?: CanvasBounds,
    kind?: LinkKind
  ): { line: string; head: string; from: LinkLabel; mid: LinkLabel; to: LinkLabel } {
    // Une courbe de Bézier reste dans l'enveloppe de ses points : borner les points de contrôle suffit
    const inside = (c: CanvasPoint, end: CanvasPoint): CanvasPoint => {
      const p = { x: c.x, y: c.y }
      if (!bounds) return p
      if (bounds.minX !== undefined) p.x = Math.max(p.x, Math.min(bounds.minX, end.x))
      if (bounds.minY !== undefined) p.y = Math.max(p.y, Math.min(bounds.minY, end.y))
      if (bounds.maxY !== undefined) p.y = Math.min(p.y, Math.max(bounds.maxY, end.y))
      return p
    }
    const dist = Math.hypot(to.x - from.x, to.y - from.y)
    const pull = Math.max(30, Math.min(170, dist * 0.45))
    const n1 = normal(fromSide)
    const c1 = inside({ x: from.x + n1.x * pull, y: from.y + n1.y * pull }, from)
    let n2: CanvasPoint
    if (toSide) {
      n2 = normal(toSide)
    } else {
      // Extrémité libre : la courbe arrive dans l'axe du premier point de contrôle
      const dx = c1.x - to.x
      const dy = c1.y - to.y
      const len = Math.hypot(dx, dy) || 1
      n2 = { x: dx / len, y: dy / len }
    }
    const c2 = inside({ x: to.x + n2.x * pull, y: to.y + n2.y * pull }, to)
    // Longueur et demi-largeur de la pointe ; le trait s'arrête à sa base
    const diamond = kind === 'aggr' || kind === 'compo'
    const hollow = kind === 'inherit' || kind === 'realize'
    const size = kind === 'plain' ? 0 : diamond ? 22 : hollow ? 16 : HEAD
    const half = diamond ? 6 : hollow ? 9 : kind === 'depend' ? 6 : HEAD * 0.5
    const along = (d: number): CanvasPoint => ({ x: to.x + n2.x * d, y: to.y + n2.y * d })
    const beside = (p: CanvasPoint, d: number): CanvasPoint => ({
      x: p.x - n2.y * d,
      y: p.y + n2.x * d
    })
    const base = along(size)
    const stop = kind === 'depend' ? along(0) : base
    const line = 'M ' + fmt(from) + ' C ' + fmt(c1) + ' ' + fmt(c2) + ' ' + fmt(stop)
    let head = ''
    if (diamond) {
      const middle = along(size / 2)
      const points = [to, beside(middle, half), base, beside(middle, -half)]
      head = 'M ' + points.map(fmt).join(' L ') + ' Z'
    } else if (kind === 'depend') {
      head = 'M ' + [beside(base, half), to, beside(base, -half)].map(fmt).join(' L ')
    } else if (kind !== 'plain') {
      head = 'M ' + [to, beside(base, half), beside(base, -half)].map(fmt).join(' L ') + ' Z'
    }
    // Textes : près de chaque bout, à côté du trait, et au milieu au-dessus
    const spot = (p: CanvasPoint, normalAt: CanvasPoint, gap: number): LinkLabel =>
      Math.abs(normalAt.x) >= Math.abs(normalAt.y)
        ? {
            x: round(p.x + normalAt.x * gap),
            y: round(p.y - 7),
            align: normalAt.x >= 0 ? 'start' : 'end'
          }
        : {
            x: round(p.x + 8),
            y: round(p.y + normalAt.y * gap + (normalAt.y > 0 ? 10 : 0)),
            align: 'start'
          }
    const half3 = (a: number, b: number, c: number, d: number): number =>
      (a + 3 * b + 3 * c + d) / 8
    const mid: LinkLabel = {
      x: round(half3(from.x, c1.x, c2.x, stop.x)),
      y: round(half3(from.y, c1.y, c2.y, stop.y) - 7),
      align: 'middle'
    }
    return { line, head, from: spot(from, n1, 8), mid, to: spot(to, n2, size + 6) }
  }

  function parseEnd(value: string | null): CanvasEnd | null {
    if (!value) return null
    const i = value.lastIndexOf(':')
    if (i <= 0) return null
    const node = value.slice(0, i).trim()
    const parts = value
      .slice(i + 1)
      .trim()
      .split('@')
    const side = parts[0] as CanvasSide
    if (!node || SIDES.indexOf(side) === -1) return null
    const at = parseFloat(parts[1])
    return at >= 0 && at <= 1 ? { node, side, at } : { node, side }
  }

  function formatEnd(end: CanvasEnd): string {
    return end.node + ':' + end.side + (end.at === undefined ? '' : '@' + end.at)
  }

  function distanceToLine(line: string, p: CanvasPoint): number {
    const nums = line
      .split(/[^0-9.eE+-]+/)
      .filter((s) => s !== '')
      .map(Number)
    if (nums.length !== 8 || nums.some((v) => isNaN(v))) return Infinity
    const [x0, y0, x1, y1, x2, y2, x3, y3] = nums
    let best = Infinity
    const STEPS = 48
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS
      const u = 1 - t
      const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
      best = Math.min(best, Math.hypot(x - p.x, y - p.y))
    }
    return best
  }

  function contains(box: CanvasBox, p: CanvasPoint, margin: number): boolean {
    return (
      p.x >= box.x - margin &&
      p.x <= box.x + box.w + margin &&
      p.y >= box.y - margin &&
      p.y <= box.y + box.h + margin
    )
  }

  return {
    SIDES,
    anchor,
    normal,
    nearestSide,
    linkPath,
    parseEnd,
    formatEnd,
    distanceToLine,
    contains
  }
}
