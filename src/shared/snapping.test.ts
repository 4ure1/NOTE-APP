import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createSnapping, type SnapBox } from './snapping'
import { createCanvasGeometry, type CanvasBox } from './canvasGeometry'
import { installCanvasEditor } from './canvasEditor'
import { installBlockDrag } from './blockDrag'
import { cleanPreviewDocument } from './previewClean'

const snap = createSnapping()
const box = (x: number, y: number, w = 100, h = 50): SnapBox => ({ x, y, w, h })

describe('createSnapping : déplacement', () => {
  it('accroche un bord proche, avec un repère', () => {
    const r = snap.move(box(104, 203), [box(100, 0)], { threshold: 6 })
    expect([r.x, r.y]).toEqual([100, 203])
    expect(r.guides[0]).toMatchObject({ axis: 'x', from: 0, to: 253 })
  })

  it('pas trop strict : trop loin, rien ne bouge', () => {
    const r = snap.move(box(109, 203), [box(100, 0)], { threshold: 6 })
    expect([r.x, r.y, r.guides.length]).toEqual([109, 203, 0])
  })

  it('milieu avec milieu, bord avec bord, jamais un bord sur un milieu', () => {
    // Milieu du voisin à 150 : le bord gauche (152) ne s'y accroche pas
    expect(snap.move(box(152, 203, 40), [box(100, 0)], { threshold: 6 }).x).toBe(152)
    // Milieu à 152 : accroché
    expect(snap.move(box(132, 203, 40), [box(100, 0)], { threshold: 6 }).x).toBe(130)
  })

  it('milieu du canvas', () => {
    expect(snap.move(box(353, 0), [], { threshold: 6, center: 400 }).x).toBe(350)
  })

  it('même écart qu’entre deux voisins, et au milieu de deux voisins', () => {
    const row = [box(0, 0), box(140, 0)]
    expect(snap.move(box(283, 10), row, { threshold: 6 }).x).toBe(280)
    const wide = [box(0, 0), box(300, 0)]
    const r = snap.move(box(147, 10), wide, { threshold: 6 })
    expect(r.x).toBe(150)
    expect(r.guides.filter((g) => g.axis === 'y')).toHaveLength(2)
  })
})

describe('createSnapping : taille', () => {
  it('même largeur et même hauteur qu’un voisin', () => {
    const r = snap.size(box(500, 300, 197, 83), [box(0, 0, 200, 80)], { threshold: 6 })
    expect([r.w, r.h]).toEqual([200, 80])
    expect(r.guides.length).toBeGreaterThan(0)
  })

  it('bord droit aligné sur celui d’un voisin', () => {
    expect(snap.size(box(50, 300, 152, 10), [box(0, 0, 200, 80)], { threshold: 6 }).w).toBe(150)
  })

  it('longueur : la candidate la plus proche, sinon la valeur', () => {
    expect(snap.length(48, [50, 45], 6)).toEqual({ value: 50, hit: true })
    expect(snap.length(60, [50], 6)).toEqual({ value: 60, hit: false })
  })
})

describe('createSnapping : rangement', () => {
  const list = [box(0, 0), box(150, 30, 60, 90), box(400, 10)]
  it('aligner', () => {
    expect(snap.align(list, 'left').map((b) => b.x)).toEqual([0, 0, 0])
    expect(snap.align(list, 'right').map((b) => b.x)).toEqual([400, 440, 400])
    expect(snap.align(list, 'middle').map((b) => b.y)).toEqual([35, 15, 35])
  })
  it('égaliser : la plus grande', () => {
    expect(snap.equalize(list, 'h').map((b) => b.h)).toEqual([90, 90, 90])
  })
  it('répartir : extrémités fixes, écarts égaux, ordre gardé', () => {
    expect(snap.distribute(list, 'x').map((b) => b.x)).toEqual([0, 220, 400])
    expect(snap.distribute([list[2], list[0], list[1]], 'x').map((b) => b.x)).toEqual([400, 0, 220])
    expect(snap.distribute(list.slice(0, 2), 'x')).toEqual(list.slice(0, 2))
  })
  it('reste autonome une fois sérialisé', () => {
    const rebuilt = new Function(`return (${createSnapping.toString()})`)()()
    expect(rebuilt.move(box(104, 203), [box(100, 0)], { threshold: 6 }).x).toBe(100)
  })
})

const measure = (el: Element): CanvasBox => {
  const s = (el as HTMLElement).style
  return {
    x: parseFloat(s.left) || 0,
    y: parseFloat(s.top) || 0,
    w: parseFloat(s.width) || 200,
    h: parseFloat(s.minHeight) || 100
  }
}

describe('canvas : accroche, sélection et rangement', () => {
  const onChange = vi.fn()
  const beforeChange = vi.fn()
  // Une seule installation : les écouteurs sont posés sur la fenêtre
  const editor = installCanvasEditor(document, {
    geometry: createCanvasGeometry(),
    onChange,
    beforeChange,
    isEnabled: () => true,
    measure,
    snapping: snap
  })
  const node = (id: string): HTMLElement =>
    document.querySelector('[data-node="' + id + '"]') as HTMLElement
  const fire = (el: Element | Window, type: string, init: PointerEventInit = {}): void => {
    el.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, ...init })
    )
  }
  const drag = (el: HTMLElement, dx: number, dy: number, init: PointerEventInit = {}): void => {
    fire(el, 'pointermove')
    fire(document.querySelector('.nf-cv-grip')!, 'pointerdown', { clientX: 0, clientY: 0 })
    fire(el, 'pointermove', { clientX: dx, clientY: dy, ...init })
  }

  beforeEach(() => {
    editor.select([])
    document.body.innerHTML =
      '<div class="canvas" style="height: 600px;"><svg class="canvas-links"></svg>' +
      '<div class="node" data-node="1" style="left: 100px; top: 50px; width: 200px;">A</div>' +
      '<div class="node" data-node="2" style="left: 400px; top: 300px; width: 180px;">B</div>' +
      '<div class="node" data-node="3" style="left: 700px; top: 420px; width: 160px;">C</div></div>'
    onChange.mockClear()
    beforeChange.mockClear()
  })

  it('une carte déplacée s’accroche à ses voisines ; repères effacés au lâcher', () => {
    drag(node('2'), -297, 0)
    expect(node('2').style.left).toBe('100px')
    expect(document.querySelectorAll('.nf-cv-guide').length).toBeGreaterThan(0)
    fire(node('2'), 'pointerup')
    expect(document.querySelectorAll('.nf-cv-guide')).toHaveLength(0)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('Alt : déplacement libre', () => {
    drag(node('2'), -297, 0, { altKey: true })
    expect(node('2').style.left).toBe('103px')
    fire(node('2'), 'pointerup')
  })

  it('Ctrl+clic ajoute et retire ; la sélection se déplace ensemble', () => {
    fire(node('1'), 'pointerdown', { ctrlKey: true })
    fire(node('3'), 'pointerdown', { ctrlKey: true })
    expect(editor.selected()).toEqual([node('1'), node('3')])
    drag(node('1'), 10, 20, { altKey: true })
    fire(node('1'), 'pointerup')
    expect([node('1').style.left, node('3').style.left]).toEqual(['110px', '710px'])
    expect([node('1').style.top, node('3').style.top]).toEqual(['70px', '440px'])
    fire(node('1'), 'pointerdown', { ctrlKey: true })
    expect(editor.selected()).toEqual([node('3')])
  })

  it('ranger : aligner, même largeur, répartir ; une étape d’annulation chacun', () => {
    editor.select([node('1'), node('2'), node('3')])
    editor.arrange('top')
    expect(['1', '2', '3'].map((i) => node(i).style.top)).toEqual(['50px', '50px', '50px'])
    editor.arrange('same-width')
    expect(['1', '2', '3'].map((i) => node(i).style.width)).toEqual(['200px', '200px', '200px'])
    editor.arrange('spread-x')
    expect(node('2').style.left).toBe('400px')
    expect(beforeChange).toHaveBeenCalledTimes(3)
  })

  it('flèches du clavier : 1 px, Maj 10 px ; Suppr retire les cartes', () => {
    editor.select([node('1')])
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, cancelable: true })
    )
    expect([node('1').style.left, node('1').style.top]).toEqual(['101px', '60px'])
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }))
    expect(document.querySelectorAll('.node')).toHaveLength(2)
  })

  it('clic dans le texte d’une carte : la sélection disparaît, Retour arrière reste au texte', () => {
    editor.select([node('1'), node('2')])
    fire(node('1'), 'pointerdown', { clientX: 150, clientY: 100 })
    expect(editor.selected()).toEqual([])
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true }))
    expect(document.querySelectorAll('.node')).toHaveLength(3)
  })

  it('cadre tiré dans le vide : cartes touchées sélectionnées', () => {
    const canvas = document.querySelector('.canvas')!
    fire(canvas, 'pointerdown', { clientX: 350, clientY: 250 })
    fire(canvas, 'pointermove', { clientX: 900, clientY: 560 })
    fire(canvas, 'pointerup', { clientX: 900, clientY: 560 })
    expect(editor.selected()).toEqual([node('2'), node('3')])
  })

  it('sélection, repères et barre : jamais enregistrés', () => {
    editor.select([node('1'), node('2')])
    const html = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(html).not.toContain('nf-cv')
  })
})

describe('blocs : largeur et égaliser', () => {
  const onChange = vi.fn()
  const drag = installBlockDrag(document, { onChange, isEnabled: () => true, snapping: snap })

  it('largeur en % du conteneur ; 100 % ne laisse aucun style', () => {
    document.body.innerHTML = '<div class="container"><pre>a</pre><p><img src="i.png"></p></div>'
    const pre = document.querySelector('pre') as HTMLElement
    drag.setWidth(pre, 50)
    expect(pre.getAttribute('style')).toBe('width: 50%;')
    drag.setWidth(pre, 100 / 3)
    expect(pre.style.width).toBe('33.33%')
    drag.setWidth(pre, 99.5)
    expect(pre.hasAttribute('style')).toBe(false)
    const img = document.querySelector('img') as HTMLElement
    drag.setWidth(img, 40)
    expect([img.style.width, img.style.height]).toEqual(['40%', 'auto'])
    drag.setWidth(img, 100)
    expect(img.hasAttribute('style')).toBe(false)
  })

  it('« Égaliser » : seulement à partir de deux blocs', () => {
    document.body.innerHTML = '<div class="container"><pre>a</pre><pre>b</pre></div>'
    const pres = Array.from(document.querySelectorAll('pre'))
    drag.select([pres[0]])
    expect(document.querySelector('[data-act="equalize"]')).toBeNull()
    drag.select(pres)
    expect(document.querySelector('[data-act="equalize"]')).not.toBeNull()
    drag.select([])
  })
})
