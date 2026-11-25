import { describe, expect, it } from 'vitest'
import { createShapeKit } from './shapeKit'
import {
  SHAPE_GROUPS,
  sanitizeShape,
  sanitizeShapes,
  searchShapes,
  shapeCanvasHtml,
  shapePicture,
  styleOfModel
} from './noteShapes'

const kit = createShapeKit()
const models = SHAPE_GROUPS.flatMap((g) => g.items)

describe('tracés des formes', () => {
  it('chaque forme a un tracé lisible, à toute taille', () => {
    for (const m of models) {
      for (const [w, h] of [
        [m.w, m.h],
        [24, 24],
        [700, 30]
      ]) {
        const d = kit.path(m.type, w, h)
        expect(d, m.type).toMatch(/^M [-0-9.A-Za ]+$/)
        expect(d, m.type).not.toContain('NaN')
      }
      expect(shapePicture(m)).toContain('<path d="M ')
    }
    expect(kit.path('inconnu', 10, 10)).toBe('')
    expect(kit.has('constructor')).toBe(false)
  })

  it('les points d’accroche sont dans la boîte ; ceux d’un triangle sur ses côtés', () => {
    for (const m of models) {
      for (const side of ['top', 'right', 'bottom', 'left'] as const) {
        const p = kit.anchor(m.type, side)
        expect(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1, m.type + side).toBe(true)
      }
    }
    expect(kit.anchor('tri', 'left')).toEqual({ x: 0.25, y: 0.5 })
    expect(kit.anchor('rect', 'left')).toEqual({ x: 0, y: 0.5 })
  })

  it('contour redessiné à la taille, recréé s’il manque, et stable ensuite', () => {
    document.body.innerHTML = '<div class="node shape sh-rect"><p>a</p></div>'
    const node = document.body.firstElementChild!
    expect(kit.typeOf(node)).toBe('rect')
    expect(kit.draw(node, 100, 50)).toBe(true)
    expect(node.firstElementChild!.getAttribute('viewBox')).toBe('0 0 100 50')
    expect(node.querySelectorAll('svg')).toHaveLength(1)
    expect(kit.draw(node, 100, 50)).toBe(false)
    expect(kit.draw(node, 120, 50)).toBe(true)
    node.className = 'node sh-rect'
    expect(kit.typeOf(node)).toBe('')
    expect(kit.draw(node, 10, 10)).toBe(false)
  })
})

describe('formes à insérer', () => {
  it('canvas complet : carte, contour, texte échappé', () => {
    const html = shapeCanvasHtml({
      ...styleOfModel(models[0]),
      mods: ['shm-dashed'],
      text: 'a < b\n\n<script>'
    })
    const t = document.createElement('template')
    t.innerHTML = html
    const node = t.content.querySelector('.canvas > .node.shape.sh-rect.blue.shm-dashed')!
    expect(node.querySelector('.shape-bg path')!.getAttribute('d')).toBe('M 0 0 H 140 V 70 H 0 Z')
    expect(Array.from(node.querySelectorAll('p')).map((p) => p.textContent)).toEqual([
      'a < b',
      '',
      '<script>'
    ])
    expect(t.content.querySelector('script')).toBeNull()
  })

  it('classe : titre et compartiments', () => {
    const html = shapeCanvasHtml({
      ...styleOfModel(models.find((m) => m.type === 'klass')!),
      text: 'Compte\n--\n- solde\n- nom\n--\n+ payer()'
    })
    const t = document.createElement('template')
    t.innerHTML = html
    const node = t.content.querySelector('.sh-klass')!
    expect(node.querySelector('.node-title')!.textContent).toBe('Compte')
    expect(
      Array.from(node.querySelectorAll('.uml-sec')).map((s) =>
        Array.from(s.children).map((p) => p.textContent)
      )
    ).toEqual([['- solde', '- nom'], ['+ payer()']])
    const empty = shapeCanvasHtml({
      ...styleOfModel(models.find((m) => m.type === 'iface')!),
      text: ''
    })
    expect(empty.match(/uml-sec/g)).toHaveLength(1)
  })

  it('compartiment effacé : recréé au prochain tracé', () => {
    document.body.innerHTML =
      '<div class="node shape sh-klass"><div class="node-title">A</div><div class="uml-sec"><p>x</p></div></div>'
    const node = document.body.firstElementChild!
    expect(kit.draw(node, 100, 80)).toBe(true)
    expect(node.querySelectorAll('.uml-sec')).toHaveLength(2)
    expect(kit.draw(node, 100, 80)).toBe(false)
  })

  it('recherche sans accents, par nom, mot-clé ou famille', () => {
    expect(searchShapes('etoile')[0].items.map((i) => i.type)).toEqual(['star'])
    expect(searchShapes('BDD')[0].items[0].type).toBe('db')
    expect(searchShapes('organigramme')[0].items).toHaveLength(7)
    expect(searchShapes('zzz')).toEqual([])
  })
})

describe('Mes formes : données reçues', () => {
  it('réglages inconnus retirés, tailles bornées, nom par défaut', () => {
    expect(
      sanitizeShape({
        id: 'a b',
        type: 'diamond',
        w: 99999,
        h: 3,
        color: 'x" onload="',
        mods: ['shm-w5', 'evil'],
        text: 'q',
        html: '<script>'
      })
    ).toEqual({
      id: '',
      name: 'Losange',
      type: 'diamond',
      w: 1200,
      h: 20,
      color: '',
      mods: ['shm-w5'],
      text: 'q'
    })
    for (const bad of [
      null,
      'x',
      {},
      { type: 'nope', w: 1, h: 1 },
      { type: 'rect', w: 'a', h: 1 }
    ]) {
      expect(sanitizeShape(bad)).toBeNull()
    }
  })

  it('dessin : traits valides seulement, jamais de HTML', () => {
    const raw = (paths: unknown): unknown => ({ id: 'i1', type: 'ink', w: 80, h: 40, paths })
    const good = { d: 'M 1 2 Q 3 4 5 6 L 7 8', color: 'red', width: 'iw6', hl: false }
    expect(sanitizeShape(raw([]))).toBeNull()
    expect(sanitizeShape(raw([{ d: 'M 1 1"/><script>' }]))).toBeNull()
    const shape = sanitizeShape(
      raw([good, { d: 'M 1 1 L 2 2', color: 'constructor', width: 9, hl: 1 }, 4])
    )!
    expect(shape.name).toBe('Dessin')
    expect(shape.paths).toEqual([good, { d: 'M 1 1 L 2 2', color: '', width: '', hl: false }])
    const html = shapeCanvasHtml(shape)
    expect(html).toContain('<path class="ink red iw6" d="M 1 2 Q 3 4 5 6 L 7 8"></path>')
    expect(html).toContain('viewBox="0 0 80 40"')
    expect(shapePicture(shape)).toContain('stroke="#ef4444"')
    // Trop lourd : coupé
    const huge = { ...good, d: 'M 1 1' + ' L 2 2'.repeat(20000) }
    expect(sanitizeShape(raw([good, huge]))!.paths).toHaveLength(1)
  })

  it('icônes d’une forme : connues seulement, remises au-dessus du texte', () => {
    const shape = sanitizeShape({
      id: 'x',
      type: 'rect',
      w: 80,
      h: 60,
      text: 'Salle',
      icons: [
        { label: 'Serveur', size: 'l', color: 'r' },
        { label: '<script>', size: 'l' },
        { label: 'Wi-Fi', size: 'zz', color: '"' },
        3
      ]
    })!
    expect(shape.icons).toEqual([
      { label: 'Serveur', size: 'l', color: 'r' },
      { label: 'Wi-Fi', size: '', color: '' }
    ])
    const t = document.createElement('template')
    t.innerHTML = shapeCanvasHtml(shape)
    const ps = t.content.querySelectorAll('p')
    expect(ps).toHaveLength(2)
    expect(ps[0].querySelectorAll('svg.ico')).toHaveLength(2)
    expect(ps[1].textContent).toBe('Salle')
    t.innerHTML = shapeCanvasHtml({ ...shape, text: '' })
    expect(t.content.querySelectorAll('p')).toHaveLength(1)
  })

  it('liste : identifiants manquants ou en double écartés, 200 au plus', () => {
    const one = { id: 's1', type: 'rect', w: 50, h: 50 }
    expect(sanitizeShapes([one, one, { ...one, id: '' }, 4])).toHaveLength(1)
    expect(
      sanitizeShapes(Array.from({ length: 300 }, (_, i) => ({ ...one, id: 's' + i })))
    ).toHaveLength(200)
    expect(sanitizeShapes('x')).toEqual([])
  })
})
