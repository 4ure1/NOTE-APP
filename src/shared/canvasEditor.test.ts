import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createCanvasGeometry, type CanvasBox, type LinkKind } from './canvasGeometry'
import { installCanvasEditor } from './canvasEditor'
import { cleanPreviewDocument } from './previewClean'
import { createShapeKit } from './shapeKit'
import { SHAPE_GROUPS, shapeCanvasHtml, styleOfModel } from './noteShapes'

const geo = createCanvasGeometry()
// Les éditeurs des tests précédents écoutent encore la fenêtre : seul le dernier est actif
let generation = 0
const onlyLast = (): (() => boolean) => {
  const mine = ++generation
  return () => mine === generation
}

describe('createCanvasGeometry', () => {
  const box: CanvasBox = { x: 100, y: 50, w: 200, h: 100 }

  it('points d’accroche au milieu de chaque bord', () => {
    expect(geo.anchor(box, 'top')).toEqual({ x: 200, y: 50 })
    expect(geo.anchor(box, 'right')).toEqual({ x: 300, y: 100 })
    expect(geo.anchor(box, 'bottom')).toEqual({ x: 200, y: 150 })
    expect(geo.anchor(box, 'left')).toEqual({ x: 100, y: 100 })
  })

  it('bord le plus proche d’un point', () => {
    expect(geo.nearestSide(box, { x: 320, y: 90 })).toBe('right')
    expect(geo.nearestSide(box, { x: 190, y: 10 })).toBe('top')
    expect(geo.nearestSide(box, { x: 90, y: 110 })).toBe('left')
    expect(geo.nearestSide(box, { x: 210, y: 140 })).toBe('bottom')
  })

  it('courbe qui sort perpendiculairement aux bords et pointe sur la cible', () => {
    const { line, head } = geo.linkPath({ x: 0, y: 0 }, 'right', { x: 300, y: 0 }, 'left')
    // Points de contrôle dans l'axe des bords, trait arrêté à la base de la pointe (11 px)
    expect(line).toBe('M 0 0 C 135 0 165 0 289 0')
    expect(head).toBe('M 300 0 L 289 -5.5 L 289 5.5 Z')
  })

  it('extrémité libre : tracé valide vers le pointeur', () => {
    const { line } = geo.linkPath({ x: 0, y: 0 }, 'bottom', { x: 80, y: 200 }, null)
    expect(line.startsWith('M 0 0 C 0 ')).toBe(true)
    expect(line).not.toContain('NaN')
  })

  it('limites du canvas : une flèche du haut ou du bas ne sort pas de la zone visible', () => {
    const bounds = { minX: 4, minY: 4, maxY: 296 }
    const ys = (line: string): number[] =>
      line
        .split(/[^0-9.-]+/)
        .filter((v) => v !== '')
        .map(Number)
        .filter((_, i) => i % 2 === 1)
    const up = geo.linkPath({ x: 139, y: 28 }, 'top', { x: 435, y: 28 }, 'top', bounds)
    expect(Math.min(...ys(up.line))).toBeGreaterThanOrEqual(4)
    const down = geo.linkPath({ x: 139, y: 270 }, 'bottom', { x: 435, y: 270 }, 'bottom', bounds)
    expect(Math.max(...ys(down.line))).toBeLessThanOrEqual(296)
    const left = geo.linkPath({ x: 24, y: 60 }, 'left', { x: 24, y: 220 }, 'left', bounds)
    expect(left.line).toMatch(/^M 24 60 C 4 60 4 220 /)
    // Loin des bords : tracé inchangé
    expect(geo.linkPath({ x: 100, y: 150 }, 'right', { x: 300, y: 150 }, 'left', bounds).line).toBe(
      geo.linkPath({ x: 100, y: 150 }, 'right', { x: 300, y: 150 }, 'left').line
    )
  })

  it('sortes de flèches : le trait s’arrête à la base de la pointe', () => {
    const of = (kind: LinkKind): ReturnType<typeof geo.linkPath> =>
      geo.linkPath({ x: 0, y: 0 }, 'right', { x: 300, y: 0 }, 'left', undefined, kind)
    expect(of('').line).toMatch(/ 289 0$/)
    expect(of('plain')).toMatchObject({ head: '' })
    expect(of('plain').line).toMatch(/ 300 0$/)
    expect(of('inherit').head).toBe('M 300 0 L 284 -9 L 284 9 Z')
    expect(of('depend').head).not.toContain('Z')
    expect(of('compo').line).toMatch(/ 278 0$/)
    expect(of('compo').head.split('L')).toHaveLength(4)
    expect(of('aggr').to).toEqual({ x: 272, y: -7, align: 'end' })
  })

  it('hauteur d’un message : lue et écrite ; une valeur folle est ignorée', () => {
    expect(geo.parseEnd('3:left@0.25')).toEqual({ node: '3', side: 'left', at: 0.25 })
    expect(geo.parseEnd('3:left@9')).toEqual({ node: '3', side: 'left' })
    expect(geo.formatEnd({ node: '3', side: 'left', at: 0.25 })).toBe('3:left@0.25')
  })

  it('lecture et écriture des extrémités', () => {
    expect(geo.parseEnd('3:right')).toEqual({ node: '3', side: 'right' })
    expect(geo.parseEnd('a:b:left')).toEqual({ node: 'a:b', side: 'left' })
    expect(geo.parseEnd('3:milieu')).toBeNull()
    expect(geo.parseEnd(':top')).toBeNull()
    expect(geo.parseEnd(null)).toBeNull()
    expect(geo.formatEnd({ node: '7', side: 'top' })).toBe('7:top')
  })

  it('distance d’un point à une flèche', () => {
    const { line } = geo.linkPath({ x: 0, y: 0 }, 'right', { x: 300, y: 0 }, 'left')
    expect(geo.distanceToLine(line, { x: 150, y: 4 })).toBeLessThan(5)
    expect(geo.distanceToLine(line, { x: 150, y: 80 })).toBeGreaterThan(70)
    expect(geo.distanceToLine('n’importe quoi', { x: 0, y: 0 })).toBe(Infinity)
  })
})

describe('installCanvasEditor', () => {
  // happy-dom ne calcule pas la mise en page : positions lues dans le style
  const measure = (el: Element): CanvasBox => {
    const s = (el as HTMLElement).style
    return {
      x: parseFloat(s.left) || 0,
      y: parseFloat(s.top) || 0,
      w: parseFloat(s.width) || 200,
      h: 100
    }
  }

  let onChange: () => void
  let editor: ReturnType<typeof installCanvasEditor>

  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML =
      '<div class="canvas" style="height: 300px;">\n' +
      '  <svg class="canvas-links"></svg>\n' +
      '  <div class="node red" data-node="1" style="left: 0px; top: 0px; width: 200px;">A</div>\n' +
      '  <div class="node" data-node="2" style="left: 400px; top: 0px; width: 200px;">B</div>\n' +
      '</div>'
    onChange = vi.fn()
    editor = installCanvasEditor(document, {
      geometry: geo,
      onChange,
      isEnabled: onlyLast(),
      measure
    })
  })

  const canvas = (): Element => document.querySelector('.canvas')!
  const node = (id: string): Element => document.querySelector('[data-node="' + id + '"]')!

  it('relie deux cartes par une flèche statique, indentée dans le code', () => {
    const link = editor.connect(canvas(), node('1'), 'right', node('2'), 'left')!
    expect(link.getAttribute('data-from')).toBe('1:right')
    expect(link.getAttribute('data-to')).toBe('2:left')
    expect(link.querySelector('.link-line')!.getAttribute('d')).toBe(
      'M 200 50 C 290 50 310 50 389 50'
    )
    expect(document.querySelector('svg')!.innerHTML).toMatch(/^\n {4}<g class="link"/)
    // Pas de doublon
    expect(editor.connect(canvas(), node('1'), 'right', node('2'), 'left')).toBe(link)
    expect(document.querySelectorAll('g.link')).toHaveLength(1)
  })

  it('la flèche suit la carte déplacée', () => {
    editor.connect(canvas(), node('1'), 'right', node('2'), 'left')
    ;(node('2') as HTMLElement).style.top = '200px'
    editor.relayout(canvas())
    expect(document.querySelector('.link-line')!.getAttribute('d')).toMatch(/ 389 250$/)
  })

  it('flèche par le haut d’une carte collée au bord : les cartes descendent pour lui faire place', () => {
    editor.connect(canvas(), node('1'), 'top', node('2'), 'top')
    expect((node('1') as HTMLElement).style.top).toBe('28px')
    expect((node('2') as HTMLElement).style.top).toBe('28px')
    const d = document.querySelector('.link-line')!.getAttribute('d')!
    expect(d).toMatch(/^M 100 28 C 100 4 500 4 500 17$/)
    // Une seule fois : la place est déjà là
    editor.connect(canvas(), node('2'), 'top', node('1'), 'bottom')
    expect((node('1') as HTMLElement).style.top).toBe('28px')
  })

  it('flèche par les côtés : les cartes ne bougent pas', () => {
    editor.connect(canvas(), node('1'), 'right', node('2'), 'left')
    expect((node('1') as HTMLElement).style.top).toBe('0px')
  })

  it('supprimer une carte retire ses flèches', () => {
    editor.connect(canvas(), node('1'), 'right', node('2'), 'left')
    editor.removeNode(node('2'))
    expect(document.querySelectorAll('g.link')).toHaveLength(0)
    expect(document.querySelectorAll('.node')).toHaveLength(1)
  })

  it('une flèche dont une carte a disparu est retirée au recalcul', () => {
    editor.connect(canvas(), node('1'), 'right', node('2'), 'left')
    node('2').remove()
    editor.relayout(canvas())
    expect(document.querySelectorAll('g.link')).toHaveLength(0)
  })

  it('nouvelle carte à côté : identifiant libre, couleur suivante', () => {
    const added = editor.addNode(canvas(), node('1'))
    expect(added.getAttribute('data-node')).toBe('3')
    expect(added.className).toBe('node orange')
    expect((added as HTMLElement).style.left).toBe('260px')
    expect(added.querySelector('.node-title')!.textContent).toBe('Nouvelle carte')
  })

  it('carte sans identifiant : un identifiant est donné au moment de la relier', () => {
    const extra = document.createElement('div')
    extra.className = 'node'
    extra.style.left = '0px'
    extra.style.top = '200px'
    canvas().appendChild(extra)
    editor.connect(canvas(), extra, 'top', node('1'), 'bottom')
    expect(extra.getAttribute('data-node')).toBe('3')
  })

  it('couleur : passe d’une teinte à la suivante puis revient au gris', () => {
    const n = node('2')
    editor.cycleColor(n)
    expect(n.className).toBe('node red')
    for (let i = 0; i < 8; i++) editor.cycleColor(n)
    expect(n.className).toBe('node')
  })

  it('l’interface ajoutée n’est jamais enregistrée', () => {
    node('1').dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
    expect(document.querySelector('.nf-cv-ui')).not.toBeNull()
    const html = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(html).not.toContain('nf-cv')
    expect(html).toContain('class="node red"')
  })

  it('reste autonome une fois sérialisé (injection dans l’iframe)', () => {
    const rebuiltGeo = new Function(`return (${createCanvasGeometry.toString()})`)()
    const rebuilt = new Function(`return (${installCanvasEditor.toString()})`)()
    const ed = rebuilt(document, {
      geometry: rebuiltGeo(),
      onChange,
      isEnabled: onlyLast(),
      measure
    })
    expect(ed.connect(canvas(), node('1'), 'bottom', node('2'), 'top')).not.toBeNull()
  })
})

describe('formes d’un canvas', () => {
  const measure = (el: Element): CanvasBox => {
    const st = (el as HTMLElement).style
    return {
      x: parseFloat(st.left) || 0,
      y: parseFloat(st.top) || 0,
      w: parseFloat(st.width) || 200,
      h: parseFloat(st.minHeight) || 100
    }
  }
  const html = (type: string): string =>
    shapeCanvasHtml(
      styleOfModel(SHAPE_GROUPS.flatMap((g) => g.items).find((m) => m.type === type)!)
    )
  const onChange = vi.fn()
  const onSaveShape = vi.fn()
  let editor: ReturnType<typeof installCanvasEditor>
  const canvas = (): Element => document.querySelector('.canvas')!
  const drop = (type: string): HTMLElement =>
    editor.dropNode(canvas(), null, {
      title: '',
      html: html(type),
      node: true
    }) as HTMLElement

  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML =
      '<p>x</p><div class="canvas" style="height: 300px;">\n' +
      '  <svg class="canvas-links"></svg>\n' +
      '  <div class="node red" data-node="1" style="left: 24px; top: 40px; width: 200px;">A</div>\n' +
      '</div>'
    onChange.mockClear()
    onSaveShape.mockClear()
    editor = installCanvasEditor(document, {
      geometry: geo,
      onChange,
      isEnabled: onlyLast(),
      measure,
      shapes: createShapeKit(),
      onSaveShape
    })
  })

  it('posée à la première place libre, avec son propre numéro', () => {
    const a = drop('diamond')
    const b = drop('rect')
    expect([a.dataset.node, b.dataset.node]).toEqual(['2', '3'])
    const boxes = Array.from(canvas().querySelectorAll('.node')).map(measure)
    boxes.forEach((m, i) =>
      boxes.slice(i + 1).forEach((o) => {
        const apart = m.x + m.w <= o.x || o.x + o.w <= m.x || m.y + m.h <= o.y || o.y + o.h <= m.y
        expect(apart).toBe(true)
      })
    )
    expect(canvas().querySelectorAll('.canvas')).toHaveLength(0)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(editor.current()).toBe(canvas())
  })

  it('une flèche part du contour d’un triangle, pas du coin de sa boîte', () => {
    const tri = drop('tri')
    tri.style.cssText = 'left: 400px; top: 100px; width: 120px; min-height: 100px;'
    const link = editor.connect(canvas(), tri, 'left', canvas().querySelector('.red')!, 'right')!
    expect(link.querySelector('.link-line')!.getAttribute('d')).toMatch(/^M 430 150 C/)
  })

  it('contour redessiné quand la taille change', () => {
    const rect = drop('rect')
    rect.style.width = '300px'
    editor.relayout(canvas())
    expect(rect.querySelector('path')!.getAttribute('d')).toBe('M 0 0 H 300 V 70 H 0 Z')
  })

  it('barre : fond, tirets, épaisseur, copie, Mes formes', () => {
    const rect = drop('rect')
    const press = (act: string): void => {
      document
        .querySelector('.nf-cv-bar [data-act="' + act + '"]')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    }
    press('fill')
    press('dash')
    press('width')
    expect(rect.className).toBe('node shape sh-rect blue shm-hollow shm-dashed shm-w3')
    rect.querySelector('p')!.textContent = 'Bonjour'
    press('save')
    expect(onSaveShape).toHaveBeenCalledWith({
      type: 'rect',
      w: 140,
      h: 70,
      color: 'blue',
      mods: ['shm-hollow', 'shm-dashed', 'shm-w3'],
      text: 'Bonjour',
      icons: [],
      name: 'Bonjour'
    })
    press('add')
    const copies = canvas().querySelectorAll('.sh-rect')
    expect(copies).toHaveLength(2)
    expect(copies[1].getAttribute('data-node')).toBe('3')
    expect(copies[1].className).toBe(rect.className)
  })

  it('Retour arrière au début du texte : rien n’est effacé ; au milieu : laissé au navigateur', () => {
    const rect = drop('rect')
    const p = rect.querySelector('p')!
    p.textContent = 'ab'
    const back = (offset: number): boolean => {
      const r = document.createRange()
      r.setStart(p.firstChild!, offset)
      r.collapse(true)
      document.getSelection()!.removeAllRanges()
      document.getSelection()!.addRange(r)
      const e = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
      p.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(back(0)).toBe(true)
    expect(back(1)).toBe(false)
  })

  it('lien entre classes : simple trait, puis sorte, sens et textes', () => {
    const k = drop('klass')
    const i = drop('iface')
    const link = editor.connect(canvas(), k, 'right', i, 'left')!
    expect(link.getAttribute('class')).toBe('link lk-plain')
    expect(link.querySelector('.link-head')).toBeNull()
    editor.setKind(link, 'realize')
    expect(link.getAttribute('class')).toBe('link lk-realize')
    expect(link.querySelector('.link-head')!.getAttribute('d')).toMatch(/ Z$/)
    editor.setLinkText(link, 'from', ' 1 ')
    editor.setLinkText(link, 'to', '0..*')
    editor.flipLink(link)
    expect(link.getAttribute('data-from')).toBe(i.dataset.node + ':left')
    expect(link.querySelector('.link-from')!.textContent).toBe('0..*')
    expect(link.querySelectorAll('text')).toHaveLength(2)
    editor.setLinkText(link, 'from', '   ')
    expect(link.querySelectorAll('text')).toHaveLength(1)
    editor.setKind(link, '')
    expect(link.getAttribute('class')).toBe('link')
  })

  it('ligne de vie : message vers elle-même, à deux hauteurs ; une autre carte jamais', () => {
    const a = drop('life')
    a.style.cssText = 'left: 0px; top: 100px; width: 100px; min-height: 200px;'
    const link = editor.connect(canvas(), a, 'right', a, 'right', 0.4, 0.7)!
    expect(link.querySelector('.link-line')!.getAttribute('d')).toMatch(/^M 50 180 C /)
    expect(link.querySelector('.link-head')!.getAttribute('d')).toMatch(/^M 50 240 /)
    expect(editor.connect(canvas(), a, 'right', a, 'right', 0.4, 0.4)).toBeNull()
    const rect = drop('rect')
    expect(editor.connect(canvas(), rect, 'right', rect, 'left')).toBeNull()
    // Survit à un recalcul
    editor.relayout(canvas())
    expect(link.isConnected).toBe(true)
    // Cliquable bien qu'elle soit dans la boîte de la ligne de vie
    const n = link
      .querySelector('.link-line')!
      .getAttribute('d')!
      .match(/-?[0-9.]+/g)!
      .map(Number)
    a.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: (n[0] + 3 * n[2] + 3 * n[4] + n[6]) / 8,
        clientY: (n[1] + 3 * n[3] + 3 * n[5] + n[7]) / 8
      })
    )
    expect(document.querySelector('.nf-cv-link')).not.toBeNull()
  })

  it('flèche qui vient d’être tirée : Retour arrière la laisse, Suppr l’efface', () => {
    const a = drop('rect')
    const b = drop('rect')
    b.style.left = '600px'
    const key = (k: string): void => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true }))
    }
    const pull = (): void => {
      const box = measure(b)
      a.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
      document
        .querySelector('.nf-cv-handle[data-side="right"]')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
      window.dispatchEvent(
        new PointerEvent('pointerup', { clientX: box.x + 5, clientY: box.y + 20 })
      )
    }
    pull()
    expect(document.querySelectorAll('g.link')).toHaveLength(1)
    key('Backspace')
    expect(document.querySelectorAll('g.link')).toHaveLength(1)
    expect(document.querySelector('.nf-cv-link')).toBeNull()
    pull()
    key('Delete')
    expect(document.querySelectorAll('g.link')).toHaveLength(0)
  })

  it('texte d’une flèche : du texte, jamais du HTML', () => {
    const link = editor.connect(canvas(), drop('rect'), 'right', drop('rect'), 'left')!
    editor.setLinkText(link, 'mid', '<img src=x>')
    expect(link.querySelector('img')).toBeNull()
    expect(link.querySelector('.link-mid')!.textContent).toBe('<img src=x>')
  })

  it('message entre lignes de vie, à sa hauteur, qui suit les déplacements', () => {
    const a = drop('life')
    const b = drop('life')
    a.style.cssText = 'left: 0px; top: 100px; width: 100px; min-height: 200px;'
    b.style.cssText = 'left: 300px; top: 100px; width: 100px; min-height: 200px;'
    const link = editor.connect(canvas(), a, 'right', b, 'left', 0.5, 0.5)!
    expect(link.getAttribute('data-from')).toBe(a.dataset.node + ':right@0.5')
    expect(link.querySelector('.link-line')!.getAttribute('d')).toMatch(/^M 50 200 C .* 339 200$/)
    b.style.left = '400px'
    editor.relayout(canvas())
    expect(link.querySelector('.link-line')!.getAttribute('d')).toMatch(/439 200$/)
    // Deux messages à des hauteurs différentes sont deux flèches
    expect(editor.connect(canvas(), a, 'right', b, 'left', 0.8, 0.8)).not.toBe(link)
  })

  it('barre d’une flèche : la saisie d’un champ ne touche que son texte', () => {
    const rect = drop('rect')
    const link = editor.connect(canvas(), rect, 'right', drop('rect'), 'left')!
    const line = link.querySelector('.link-line')!.getAttribute('d')!.split(' ').map(Number)
    canvas().dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: line[1],
        clientY: line[2]
      })
    )
    const input = document.querySelector<HTMLInputElement>('.nf-cv-link input[data-part="mid"]')!
    const seen = vi.fn()
    document.addEventListener('input', seen)
    document.addEventListener('keydown', seen)
    onChange.mockClear()
    input.value = 'lit'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    const key = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
    input.dispatchEvent(key)
    expect(key.defaultPrevented).toBe(false)
    expect(seen).not.toHaveBeenCalled()
    expect(link.querySelector('.link-mid')!.textContent).toBe('lit')
    expect(link.isConnected).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(document.querySelector('.nf-cv-link')).toBeNull()
    document.removeEventListener('input', seen)
    document.removeEventListener('keydown', seen)
  })

  it('Entrée dans le titre d’une classe : compartiment suivant', () => {
    const k = drop('klass')
    const title = k.querySelector('.node-title')!
    const r = document.createRange()
    r.setStart(title.firstChild!, 2)
    r.collapse(true)
    document.getSelection()!.removeAllRanges()
    document.getSelection()!.addRange(r)
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    title.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    const at = document.getSelection()!.anchorNode!
    expect(k.querySelector('.uml-sec')!.contains(at)).toBe(true)
  })

  it('icônes d’une forme décrites par leur nom, hors du texte', () => {
    const rect = drop('rect')
    rect.querySelector('p')!.outerHTML =
      '<p><svg class="ico ico-l r" aria-label="Serveur"></svg></p><p>Salle</p>'
    document
      .querySelector('.nf-cv-bar [data-act="save"]')!
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    expect(onSaveShape.mock.calls[0][0]).toMatchObject({
      text: 'Salle',
      icons: [{ label: 'Serveur', size: 'l', color: 'r' }]
    })
  })

  it('traits et cartes : chacun entraîne l’autre', () => {
    const strokes = { start: vi.fn(), move: vi.fn() }
    const both = installCanvasEditor(document, {
      geometry: geo,
      onChange,
      isEnabled: onlyLast(),
      measure,
      shapes: createShapeKit(),
      strokes
    })
    const card = canvas().querySelector<HTMLElement>('.red')!
    both.select([card])
    both.startGroup(canvas())
    both.moveGroupBy(10, 20)
    both.moveGroupBy(30, -500)
    expect([card.style.left, card.style.top]).toEqual(['54px', '0px'])
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    expect(strokes.start).toHaveBeenCalledWith(canvas())
    expect(strokes.move).toHaveBeenLastCalledWith(1, 0)
  })

  it('forme redressée : à sa place, une étape d’annulation', () => {
    const node = editor.addShape(canvas(), {
      type: 'ellipse',
      color: 'red',
      mods: ['shm-hollow'],
      x: 300.4,
      y: 80,
      w: 90,
      h: 60
    })!
    expect(node.className).toBe('node shape sh-ellipse red shm-hollow')
    expect((node as HTMLElement).style.left).toBe('300px')
    expect(node.querySelector('.shape-bg path')!.getAttribute('d')).toMatch(/^M 0 30 A/)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(
      editor.addShape(canvas(), { type: 'inconnu', color: '', mods: [], x: 0, y: 0, w: 9, h: 9 })
    ).toBeNull()
  })

  it('le canvas s’agrandit pour montrer tout le dessin', () => {
    canvas().insertAdjacentHTML(
      'beforeend',
      '<svg class="canvas-ink"><path class="ink" d="M 5 5 L 20 700"></path></svg>'
    )
    editor.grow(canvas())
    expect((canvas() as HTMLElement).style.height).toBe('720px')
  })

  it('carte ordinaire posée dans un canvas : comme avant', () => {
    const card = editor.dropNode(
      canvas(),
      { clientX: 300, clientY: 200 },
      { title: 'Carte', html: '' }
    )
    expect(card.querySelector('.node-title')!.textContent).toBe('Carte')
    expect(card.querySelector('.shape-bg')).toBeNull()
  })

  it('rien de l’interface n’est enregistré', () => {
    drop('cloud')
    const out = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(out).toContain('class="shape-bg"')
    expect(out).not.toContain('nf-cv')
  })
})
