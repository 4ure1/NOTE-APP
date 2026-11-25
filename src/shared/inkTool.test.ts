import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInkKit, type InkPoint } from './inkKit'
import { installInkTool } from './inkTool'
import { createIconPicker } from './iconPicker'
import { cleanPreviewDocument } from './previewClean'

const kit = createInkKit()
const ring = (x: number, y: number, a: number, b: number): InkPoint[] =>
  Array.from({ length: 41 }, (_, i) => ({
    x: x + a * Math.cos((i / 40) * 2 * Math.PI),
    y: y + b * Math.sin((i / 40) * 2 * Math.PI)
  }))

describe('calculs du dessin', () => {
  it('points inutiles retirés, extrémités gardées', () => {
    const line = Array.from({ length: 200 }, (_, i) => ({ x: i, y: i % 2 ? 0.2 : 0 }))
    expect(kit.simplify(line, 0.8)).toEqual([line[0], line[199]])
    const corner = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 }
    ]
    expect(kit.simplify(corner, 0.8)).toEqual(corner)
  })

  it('tracé, points, déplacement et distance', () => {
    const d = kit.toPath([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 0 }
    ])
    expect(d).toBe('M 0 0 Q 10 10 15 5 L 20 0')
    expect(kit.translate(d, 5, -2)).toBe('M 5 -2 Q 15 8 20 3 L 25 -2')
    expect(kit.box(d)).toEqual({ x: 0, y: 0, w: 20, h: 10 })
    expect(kit.distance('M 0 0 L 100 0', { x: 50, y: 7 })).toBe(7)
    expect(kit.distance('', { x: 0, y: 0 })).toBe(Infinity)
    expect(kit.toPath([{ x: 3, y: 4 }])).toBe('M 3 4 L 3.1 4')
    expect(kit.toPath([])).toBe('')
  })

  it('gomme précise : coupe en deux, raccourcit, efface, ou laisse intact', () => {
    const line = 'M 0 0 L 100 0'
    expect(kit.cut(line, { x: 50, y: 40 }, 8)).toBeNull()
    const two = kit.cut(line, { x: 50, y: 0 }, 10)!
    expect(two).toHaveLength(2)
    const [a, b] = two.map((d) => kit.box(d))
    expect(a.x).toBe(0)
    expect(a.w).toBeGreaterThan(35)
    expect(a.w).toBeLessThanOrEqual(40)
    expect(b.x + b.w).toBe(100)
    expect(kit.cut(line, { x: 0, y: 0 }, 10)).toHaveLength(1)
    expect(kit.cut('M 0 0 L 6 0', { x: 3, y: 0 }, 10)).toEqual([])
    const curve = kit.cut('M 0 0 Q 50 80 100 0 L 140 0', { x: 120, y: 0 }, 8)!
    expect(curve).toHaveLength(2)
    expect(kit.distance(curve[0], { x: 50, y: 40 })).toBeLessThan(2)
  })

  it('redresser : rond, rectangle, triangle, ligne presque droite', () => {
    expect(kit.straighten(ring(100, 100, 50, 30))).toMatchObject({ kind: 'shape', type: 'ellipse' })
    const path = (pts: number[][]): InkPoint[] => pts.map(([x, y]) => ({ x, y }))
    expect(
      kit.straighten(
        path([
          [0, 0],
          [60, 1],
          [120, 0],
          [120, 60],
          [60, 61],
          [0, 60],
          [1, 2]
        ])
      )
    ).toMatchObject({ kind: 'shape', type: 'rect' })
    expect(
      kit.straighten(
        path([
          [50, 0],
          [100, 80],
          [50, 81],
          [0, 80],
          [49, 2]
        ])
      )
    ).toMatchObject({ kind: 'shape', type: 'tri' })
    expect(
      kit.straighten(
        path([
          [0, 0],
          [50, 2],
          [100, 4]
        ])
      )
    ).toEqual({ kind: 'line', from: { x: 0, y: 0 }, to: { x: 100, y: 0 } })
  })

  it('redresser : un gribouillis ou un point reste tel quel', () => {
    expect(kit.straighten([{ x: 0, y: 0 }])).toBeNull()
    expect(
      kit.straighten([
        { x: 0, y: 0 },
        { x: 60, y: 40 },
        { x: 10, y: 80 },
        { x: 70, y: 120 }
      ])
    ).toBeNull()
  })
})

describe('outil de dessin', () => {
  let generation = 0
  const beforeChange = vi.fn()
  const onChange = vi.fn()
  const addShape = vi.fn()
  const onSaveShape = vi.fn()
  let tool: ReturnType<typeof installInkTool>
  const canvas = (): Element => document.querySelector('.canvas')!
  const strokes = (): string[] =>
    Array.from(document.querySelectorAll('.canvas-ink .ink')).map((p) => p.getAttribute('class')!)

  function fire(target: Element, type: string, p: InkPoint): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: p.x,
        clientY: p.y
      })
    )
  }
  function drag(target: Element, points: InkPoint[]): void {
    fire(target, 'pointerdown', points[0])
    points.slice(1).forEach((p) => fire(target, 'pointermove', p))
    fire(target, 'pointerup', points[points.length - 1])
  }
  const layer = (): Element => document.querySelector('.nf-ink-layer')!
  const press = (act: string): void =>
    fire(document.querySelector('[data-ink="' + act + '"]')!, 'pointerdown', { x: 0, y: 0 })
  const line = (y: number): InkPoint[] => [
    { x: 10, y },
    { x: 60, y: y + 20 },
    { x: 120, y }
  ]

  beforeEach(() => {
    document.head.innerHTML = ''
    document.documentElement.querySelectorAll('.nf-ink-bar').forEach((e) => e.remove())
    document.body.innerHTML =
      '<p>x</p>\n<div class="canvas" style="height: 300px;">\n  <svg class="canvas-links"></svg>\n</div>'
    for (const f of [beforeChange, onChange, addShape, onSaveShape]) f.mockClear()
    // Les outils des tests précédents écoutent encore la fenêtre : seul le dernier est actif
    const mine = ++generation
    tool = installInkTool(document, {
      kit,
      isEnabled: () => mine === generation,
      beforeChange,
      onChange,
      undo: () => undefined,
      addShape,
      grow: () => undefined,
      onSaveShape
    })
  })

  const saved = (): string =>
    cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })

  it('un trait : une étape d’annulation, un tracé dans la note, rien de l’interface', () => {
    tool.start(canvas())
    drag(layer(), line(50))
    expect(strokes()).toEqual(['ink blue'])
    expect(beforeChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    const html = saved()
    expect(html).toMatch(/<svg class="canvas-ink">\s*<path class="ink blue" d="M 10 50 Q/)
    expect(html).not.toContain('nf-')
  })

  it('surligneur, couleur, gomme ; plus aucun trait : plus de SVG', () => {
    tool.start(canvas())
    press('mode:hl')
    press('color:yellow')
    drag(layer(), line(50))
    expect(strokes()).toEqual(['ink yellow ihl'])
    press('mode:erase')
    drag(layer(), [
      { x: 60, y: 60 },
      { x: 61, y: 61 }
    ])
    expect(strokes()).toEqual([])
    expect(document.querySelector('.canvas-ink')).toBeNull()
    expect(beforeChange).toHaveBeenCalledTimes(2)
    // Gomme dans le vide : aucune modification
    drag(layer(), [
      { x: 250, y: 250 },
      { x: 251, y: 251 }
    ])
    expect(beforeChange).toHaveBeenCalledTimes(2)
  })

  it('gomme précise : le trait devient deux traits de même style, en une étape', () => {
    tool.start(canvas())
    press('color:red')
    drag(layer(), [
      { x: 10, y: 50 },
      { x: 200, y: 50 }
    ])
    press('mode:cut')
    beforeChange.mockClear()
    drag(layer(), [
      { x: 100, y: 20 },
      { x: 100, y: 90 }
    ])
    expect(strokes()).toEqual(['ink red', 'ink red'])
    expect(beforeChange).toHaveBeenCalledTimes(1)
    // À côté des traits : rien
    drag(layer(), [
      { x: 100, y: 200 },
      { x: 120, y: 220 }
    ])
    expect(beforeChange).toHaveBeenCalledTimes(1)
  })

  it('redresser : une forme à la place du trait', () => {
    tool.start(canvas())
    press('straight')
    drag(layer(), ring(100, 100, 50, 40))
    expect(strokes()).toEqual([])
    expect(addShape).toHaveBeenCalledTimes(1)
    expect(addShape.mock.calls[0][1]).toMatchObject({ type: 'ellipse', color: 'blue' })
  })

  it('trait sélectionné : déplacé, recoloré, gardé comme forme, supprimé', () => {
    tool.start(canvas())
    drag(layer(), line(50))
    press('done')
    expect(tool.isActive()).toBe(false)
    expect(document.querySelector('.nf-ink-layer')).toBeNull()
    drag(canvas(), [
      { x: 10, y: 50 },
      { x: 30, y: 80 }
    ])
    expect(tool.selected()).toHaveLength(1)
    expect(document.querySelector('.ink')!.getAttribute('d')).toMatch(/^M 30 80 /)
    press('color:red')
    expect(strokes()).toEqual(['ink red'])
    press('save')
    expect(onSaveShape.mock.calls[0][0]).toMatchObject({
      type: 'ink',
      w: 118,
      h: 28,
      paths: [{ color: 'red', width: '', hl: false, d: expect.stringMatching(/^M 4 4 /) }]
    })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }))
    expect(strokes()).toEqual([])
  })

  it('simple clic sur un trait : rien n’est modifié ; clic ailleurs : désélection', () => {
    tool.start(canvas())
    drag(layer(), line(50))
    press('done')
    beforeChange.mockClear()
    drag(canvas(), [
      { x: 10, y: 50 },
      { x: 10, y: 50 }
    ])
    expect(tool.selected()).toHaveLength(1)
    fire(canvas(), 'pointerdown', { x: 280, y: 280 })
    expect(tool.selected()).toHaveLength(0)
    expect(beforeChange).not.toHaveBeenCalled()
  })

  it('cadre de sélection, et contenu remplacé par une annulation', () => {
    tool.start(canvas())
    drag(layer(), line(50))
    drag(layer(), line(200))
    tool.selectIn(canvas(), { x: 0, y: 0, w: 300, h: 100 }, false)
    expect(tool.selected()).toHaveLength(1)
    const body = document.body
    const html = body.innerHTML
    body.innerHTML = html.replace(/<div class="nf-ink-layer[\s\S]*?<\/div>/, '')
    tool.refresh()
    expect(tool.selected()).toHaveLength(0)
    expect(canvas().contains(layer())).toBe(true)
    body.innerHTML = '<p>plus de canvas</p>'
    tool.refresh()
    expect(tool.isActive()).toBe(false)
  })
})

describe('choix d’une icône', () => {
  it('recherche sans accents, Entrée prend la première ; la saisie reste dans le champ', () => {
    document.body.innerHTML = ''
    const picker = createIconPicker(document, {
      icons: [
        { id: 'a', label: 'Téléphone', words: 'mobile', body: '<path d="M1 1"/>' },
        { id: 'b', label: 'Maison', words: 'accueil', body: '<path d="M2 2"/>' }
      ],
      sizes: [{ id: 'l', label: 'Moyenne', short: 'M' }],
      colors: [{ id: 'r', label: 'Rouge', hex: '#f00' }]
    })
    const pick = vi.fn()
    picker.open(0, 0, pick, 'l')
    const input = document.querySelector<HTMLInputElement>('.nf-icons input')!
    const seen = vi.fn()
    document.addEventListener('keydown', seen)
    input.value = 'telephone'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(document.querySelectorAll('.nf-icons [data-icon]')).toHaveLength(1)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    document.removeEventListener('keydown', seen)
    expect(seen).not.toHaveBeenCalled()
    expect(pick).toHaveBeenCalledWith(
      '<svg class="ico ico-l" viewBox="0 0 24 24" role="img" aria-label="Téléphone"><path d="M1 1"/></svg>'
    )
    expect(picker.isOpen()).toBe(false)
  })
})
