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
        expect(d, m.type).toMatch(/^M [-0-9.A-Z ]+$/)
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

  it('liste : identifiants manquants ou en double écartés, 200 au plus', () => {
    const one = { id: 's1', type: 'rect', w: 50, h: 50 }
    expect(sanitizeShapes([one, one, { ...one, id: '' }, 4])).toHaveLength(1)
    expect(
      sanitizeShapes(Array.from({ length: 300 }, (_, i) => ({ ...one, id: 's' + i })))
    ).toHaveLength(200)
    expect(sanitizeShapes('x')).toEqual([])
  })
})
