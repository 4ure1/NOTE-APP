/**
 * Alignement souple : en déplaçant ou en redimensionnant un élément, il « accroche » doucement les bords,
 * les milieux, les écarts et les tailles de ses voisins, sans l'imposer (quelques pixels, Alt l'ignore).
 * Sert aussi à aligner, égaliser et répartir plusieurs éléments.
 *
 * Calcul pur sur des rectangles. Fonction autonome (aucun import ni constante externe) : sa source est
 * injectée dans l'iframe d'aperçu (CodeWorkspace.tsx) via toString().
 */

export interface SnapBox {
  x: number
  y: number
  w: number
  h: number
}

/** Trait de repère : axe 'x' = trait vertical à la position at, de from à to (et inversement pour 'y'). */
export interface SnapGuide {
  axis: 'x' | 'y'
  at: number
  from: number
  to: number
}

export type AlignKind = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'

export interface Snapping {
  /** Position accrochée d'un rectangle déplacé ; threshold : distance d'accroche. */
  move(
    box: SnapBox,
    others: SnapBox[],
    options: { threshold: number; center?: number }
  ): { x: number; y: number; guides: SnapGuide[] }
  /** Taille accrochée d'un rectangle tiré par son coin bas-droit. */
  size(
    box: SnapBox,
    others: SnapBox[],
    options: { threshold: number }
  ): { w: number; h: number; guides: SnapGuide[] }
  /** Valeur accrochée à la plus proche des candidates, ou telle quelle. */
  length(value: number, candidates: number[], threshold: number): { value: number; hit: boolean }
  align(boxes: SnapBox[], kind: AlignKind): SnapBox[]
  /** Même largeur ('w') ou hauteur ('h') pour tous : la plus grande. */
  equalize(boxes: SnapBox[], side: 'w' | 'h'): SnapBox[]
  /** Écarts égaux entre le premier et le dernier, dans l'ordre à l'écran. */
  distribute(boxes: SnapBox[], axis: 'x' | 'y'): SnapBox[]
}

export function createSnapping(): Snapping {
  interface Candidate {
    /** Nouvelle position (bord haut-gauche) sur l'axe. */
    pos: number
    dist: number
    /** Repère à tracer, ou null (écart égal : deux traits). */
    guides: SnapGuide[]
  }

  function start(b: SnapBox, axis: 'x' | 'y'): number {
    return axis === 'x' ? b.x : b.y
  }

  function extent(b: SnapBox, axis: 'x' | 'y'): number {
    return axis === 'x' ? b.w : b.h
  }

  function cross(axis: 'x' | 'y'): 'x' | 'y' {
    return axis === 'x' ? 'y' : 'x'
  }

  /** Les deux rectangles se font-ils face le long de cet axe ? */
  function facing(a: SnapBox, b: SnapBox, axis: 'x' | 'y'): boolean {
    const c = cross(axis)
    return start(a, c) < start(b, c) + extent(b, c) && start(b, c) < start(a, c) + extent(a, c)
  }

  function guide(axis: 'x' | 'y', at: number, boxes: SnapBox[]): SnapGuide {
    const c = cross(axis)
    return {
      axis,
      at,
      from: Math.min.apply(
        null,
        boxes.map((b) => start(b, c))
      ),
      to: Math.max.apply(
        null,
        boxes.map((b) => start(b, c) + extent(b, c))
      )
    }
  }

  function bestOnAxis(
    box: SnapBox,
    others: SnapBox[],
    axis: 'x' | 'y',
    threshold: number,
    center: number | undefined
  ): Candidate | null {
    const p = start(box, axis)
    const size = extent(box, axis)
    let best: Candidate | null = null
    const propose = (pos: number, guides: SnapGuide[], weight: number): void => {
      const dist = Math.abs(pos - p)
      if (dist > threshold) return
      // À distance presque égale, un bord ou un milieu l'emporte sur un écart
      if (!best || dist + weight < best.dist) best = { pos, dist: dist + weight, guides }
    }
    const offsets = [0, size / 2, size]
    others.forEach((o) => {
      const s = start(o, axis)
      const e = extent(o, axis)
      const lines = [s, s + e / 2, s + e]
      lines.forEach((line, i) => {
        offsets.forEach((offset, j) => {
          // Milieu avec milieu, bord avec bord
          if ((i === 1) !== (j === 1)) return
          const pos = line - offset
          const moved = axis === 'x' ? { ...box, x: pos } : { ...box, y: pos }
          propose(pos, [guide(axis, line, [moved, o])], i === 1 ? 0.2 : 0)
        })
      })
    })
    if (center !== undefined) {
      const pos = center - size / 2
      propose(pos, [guide(axis, center, [box].concat(others.length ? others : [box]))], 0.3)
    }
    gaps(box, others, axis).forEach((g) => propose(g.pos, g.guides, 0.5))
    return best
  }

  /** Écarts égaux : même espace qu'entre deux voisins, ou au milieu de deux voisins. */
  function gaps(
    box: SnapBox,
    others: SnapBox[],
    axis: 'x' | 'y'
  ): Array<{ pos: number; guides: SnapGuide[] }> {
    const row = others
      .filter((o) => facing(o, box, axis))
      .sort((a, b) => start(a, axis) - start(b, axis))
    const size = extent(box, axis)
    const c = cross(axis)
    const middle = start(box, c) + extent(box, c) / 2
    const out: Array<{ pos: number; guides: SnapGuide[] }> = []
    const span = (from: number, to: number): SnapGuide => ({ axis: c, at: middle, from, to })
    for (let i = 0; i < row.length - 1; i++) {
      const a = row[i]
      const b = row[i + 1]
      const endA = start(a, axis) + extent(a, axis)
      const endB = start(b, axis) + extent(b, axis)
      const gap = start(b, axis) - endA
      if (gap <= 0) continue
      out.push({
        pos: endB + gap,
        guides: [span(endA, start(b, axis)), span(endB, endB + gap)]
      })
      const before = start(a, axis) - gap - size
      out.push({
        pos: before,
        guides: [span(before + size, start(a, axis)), span(endA, start(b, axis))]
      })
      if (gap > size) {
        const free = (gap - size) / 2
        out.push({
          pos: endA + free,
          guides: [span(endA, endA + free), span(endA + free + size, start(b, axis))]
        })
      }
    }
    return out
  }

  function move(
    box: SnapBox,
    others: SnapBox[],
    options: { threshold: number; center?: number }
  ): { x: number; y: number; guides: SnapGuide[] } {
    const bx = bestOnAxis(box, others, 'x', options.threshold, options.center)
    const x = bx ? bx.pos : box.x
    // L'axe vertical tient compte de la position déjà accrochée, pour des repères au bon endroit
    const by = bestOnAxis({ ...box, x }, others, 'y', options.threshold, undefined)
    const y = by ? by.pos : box.y
    return { x, y, guides: (bx ? bx.guides : []).concat(by ? by.guides : []) }
  }

  function length(
    value: number,
    candidates: number[],
    threshold: number
  ): { value: number; hit: boolean } {
    let best = value
    let dist = Infinity
    candidates.forEach((c) => {
      const d = Math.abs(c - value)
      if (d <= threshold && d < dist) {
        best = c
        dist = d
      }
    })
    return { value: best, hit: dist !== Infinity }
  }

  function size(
    box: SnapBox,
    others: SnapBox[],
    options: { threshold: number }
  ): { w: number; h: number; guides: SnapGuide[] } {
    const guides: SnapGuide[] = []
    const one = (axis: 'x' | 'y'): number => {
      const s = start(box, axis)
      const value = extent(box, axis)
      // Même taille qu'un voisin, ou bord aligné sur un bord de voisin
      const candidates: Array<{ value: number; other: SnapBox; edge: number | null }> = []
      others.forEach((o) => {
        candidates.push({ value: extent(o, axis), other: o, edge: null })
        ;[start(o, axis), start(o, axis) + extent(o, axis)].forEach((edge) => {
          if (edge - s > 0) candidates.push({ value: edge - s, other: o, edge })
        })
      })
      const found = length(
        value,
        candidates.map((c) => c.value),
        options.threshold
      )
      if (!found.hit) return value
      const matches = candidates.filter((c) => Math.abs(c.value - found.value) < 0.01)
      const onEdge = matches.find((c) => c.edge !== null)
      const same = matches.find((c) => c.edge === null)
      const resized = axis === 'x' ? { ...box, w: found.value } : { ...box, h: found.value }
      if (onEdge) guides.push(guide(axis, onEdge.edge!, [resized, onEdge.other]))
      if (same) {
        // Deux traits de même longueur : la taille de l'élément et celle du voisin
        const c = cross(axis)
        ;[resized, same.other].forEach((b) => {
          guides.push({
            axis: c,
            at: start(b, c) + extent(b, c) + 6,
            from: start(b, axis),
            to: start(b, axis) + extent(b, axis)
          })
        })
      }
      return found.value
    }
    const w = one('x')
    const h = one('y')
    return { w, h, guides }
  }

  function bounds(boxes: SnapBox[]): SnapBox {
    const x = Math.min.apply(
      null,
      boxes.map((b) => b.x)
    )
    const y = Math.min.apply(
      null,
      boxes.map((b) => b.y)
    )
    return {
      x,
      y,
      w:
        Math.max.apply(
          null,
          boxes.map((b) => b.x + b.w)
        ) - x,
      h:
        Math.max.apply(
          null,
          boxes.map((b) => b.y + b.h)
        ) - y
    }
  }

  function align(boxes: SnapBox[], kind: AlignKind): SnapBox[] {
    if (boxes.length < 2) return boxes.map((b) => ({ ...b }))
    const all = bounds(boxes)
    return boxes.map((b) => {
      if (kind === 'left') return { ...b, x: all.x }
      if (kind === 'right') return { ...b, x: all.x + all.w - b.w }
      if (kind === 'center') return { ...b, x: all.x + (all.w - b.w) / 2 }
      if (kind === 'top') return { ...b, y: all.y }
      if (kind === 'bottom') return { ...b, y: all.y + all.h - b.h }
      return { ...b, y: all.y + (all.h - b.h) / 2 }
    })
  }

  function equalize(boxes: SnapBox[], side: 'w' | 'h'): SnapBox[] {
    const max = Math.max.apply(
      null,
      boxes.map((b) => b[side])
    )
    return boxes.map((b) => (side === 'w' ? { ...b, w: max } : { ...b, h: max }))
  }

  function distribute(boxes: SnapBox[], axis: 'x' | 'y'): SnapBox[] {
    if (boxes.length < 3) return boxes.map((b) => ({ ...b }))
    const order = boxes
      .map((_, i) => i)
      .sort((a, b) => start(boxes[a], axis) - start(boxes[b], axis))
    const first = boxes[order[0]]
    const all = bounds(boxes)
    const total = boxes.reduce((sum, b) => sum + extent(b, axis), 0)
    const gap = (extent(all, axis) - total) / (boxes.length - 1)
    const out = boxes.map((b) => ({ ...b }))
    let pos = start(first, axis)
    order.forEach((i) => {
      if (axis === 'x') out[i].x = pos
      else out[i].y = pos
      pos += extent(boxes[i], axis) + gap
    })
    return out
  }

  return { move, size, length, align, equalize, distribute }
}
