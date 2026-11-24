import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createNoteStyle } from './noteStyle'
import { installFormatToolbar } from './formatToolbar'
import { installBlockDrag } from './blockDrag'
import { installTableTools } from './tableTools'
import { cleanPreviewDocument } from './previewClean'
import { sanitizePastedHtml } from './pasteSanitize'

const style = createNoteStyle(document)
const onChange = vi.fn()
const beforeChange = vi.fn()
const options = { onChange, beforeChange, isEnabled: () => true, style }
const toolbar = installFormatToolbar(document, options)
const drag = installBlockDrag(document, options)
installTableTools(document, options)

const $ = (selector: string): Element => document.querySelector(selector)!
function select(start: Node, from: number, end: Node, to: number): void {
  const r = document.createRange()
  r.setStart(start, from)
  r.setEnd(end, to)
  const sel = document.getSelection()!
  sel.removeAllRanges()
  sel.addRange(r)
}
const press = (root: Element, title: string): void => {
  const b = Array.from(root.querySelectorAll('button')).find(
    (x) => x.getAttribute('title') === title
  )!
  b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
}

beforeEach(() => {
  drag.select([])
  document.body.innerHTML = ''
  onChange.mockClear()
  beforeChange.mockClear()
})

describe('createNoteStyle', () => {
  it('alignement : une seule valeur à la fois, la même valeur la retire', () => {
    document.body.innerHTML = '<p>a</p><p class="ta-right">b</p>'
    const ps = Array.from(document.querySelectorAll('p'))
    expect(style.textAlignOf(ps)).toBe('')
    style.setTextAlign(ps, 'center')
    expect(ps.map((p) => p.className)).toEqual(['ta-center', 'ta-center'])
    expect(style.textAlignOf(ps)).toBe('center')
    style.setTextAlign(ps, 'center')
    expect(document.body.innerHTML).toBe('<p>a</p><p>b</p>')
    expect(style.setTextAlign(ps, 'ailleurs')).toEqual([])
  })

  it('place d’un bloc : les autres classes restent', () => {
    document.body.innerHTML = '<div class="step green">x</div>'
    style.setBlockAlign([$('div')], 'right')
    expect($('div').className).toBe('step green al-right')
    style.setBlockAlign([$('div')], '')
    expect($('div').className).toBe('step green')
  })

  it('bordure : un réglage par groupe, les valeurs par défaut n’ajoutent rien', () => {
    document.body.innerHTML = '<p>x</p>'
    const p = [$('p')]
    style.setBorder(p, 'bd-gray')
    expect($('p').className).toBe('bd')
    style.setBorder(p, 'bd-blue')
    style.setBorder(p, 'bd-dashed')
    style.setBorder(p, 'bd-red')
    style.setBorder(p, 'bd-pill')
    expect($('p').className.split(' ').sort()).toEqual(['bd', 'bd-dashed', 'bd-pill', 'bd-red'])
    expect(style.borderOf($('p'))).toEqual(['bd-red', 'bd-dashed', 'bd-thin', 'bd-pill'])
    style.setBorder(p, 'bd-solid')
    expect(style.borderOf($('p'))).toContain('bd-solid')
    style.setBorder(p, 'none')
    expect(document.body.innerHTML).toBe('<p>x</p>')
    expect(style.borderOf($('p'))).toEqual([])
  })

  it('blocs touchés par une sélection', () => {
    document.body.innerHTML =
      '<div class="container"><h2>t</h2>\n<p>a <b>b</b></p><ul><li>c</li></ul><pre>d</pre><p>e</p></div>'
    select($('h2').firstChild!, 0, $('p:last-child').firstChild!, 0)
    const r = document.getSelection()!.getRangeAt(0)
    expect(style.textBlocks(r).map((b) => b.nodeName)).toEqual(['H2', 'P', 'LI'])
  })

  it('reste autonome une fois sérialisé (injection dans l’iframe)', () => {
    const rebuilt = new Function(`return (${createNoteStyle.toString()})`)()(document)
    document.body.innerHTML = '<p>x</p>'
    rebuilt.setBorder([$('p')], 'bd-blue')
    expect($('p').className).toBe('bd bd-blue')
    expect(rebuilt.borderPanel(() => [], vi.fn()).querySelectorAll('button')).toHaveLength(19)
  })
})

describe('barre de mise en forme', () => {
  it('aligne le paragraphe entier sans découper son texte', () => {
    document.body.innerHTML = '<p>un deux trois</p>'
    select($('p').firstChild!, 3, $('p').firstChild!, 7)
    toolbar.apply('align', 'center')
    expect(document.body.innerHTML).toBe('<p class="ta-center">un deux trois</p>')
    expect($('p').childNodes).toHaveLength(1)
    expect(beforeChange).toHaveBeenCalledTimes(1)
  })

  it('bordure autour d’une partie du texte, modifiée puis retirée sur place', () => {
    document.body.innerHTML = '<p>un deux trois</p>'
    select($('p').firstChild!, 3, $('p').firstChild!, 7)
    toolbar.apply('border', 'bd-blue')
    expect(document.body.innerHTML).toBe('<p>un <span class="bd bd-blue">deux</span> trois</p>')
    toolbar.apply('border', 'bd-thick')
    expect($('span').className).toBe('bd bd-blue bd-thick')
    toolbar.apply('border', 'none')
    expect(document.body.innerHTML).toBe('<p>un deux trois</p>')
  })

  it('bordure : les espaces au bord de la sélection restent dehors', () => {
    document.body.innerHTML = '<p>un deux trois</p>'
    select($('p').firstChild!, 2, $('p').firstChild!, 8)
    toolbar.apply('border', 'bd-blue')
    expect(document.body.innerHTML).toBe('<p>un <span class="bd bd-blue">deux</span> trois</p>')
  })

  it('retirer la bordure garde la couleur', () => {
    document.body.innerHTML = '<p><span class="o bd">mot</span></p>'
    select($('span').firstChild!, 0, $('span').firstChild!, 3)
    toolbar.apply('border', 'none')
    expect(document.body.innerHTML).toBe('<p><span class="o">mot</span></p>')
  })

  it('bordure du paragraphe', () => {
    document.body.innerHTML = '<p>mot</p>'
    select($('p').firstChild!, 0, $('p').firstChild!, 3)
    toolbar.apply('block-border', 'bd-green')
    expect(document.body.innerHTML).toBe('<p class="bd bd-green">mot</p>')
  })
})

describe('blocs sélectionnés', () => {
  it('place et borde toute la sélection', () => {
    document.body.innerHTML = '<div class="container"><pre>a</pre><table></table></div>'
    drag.select([$('pre'), $('table')])
    const bar = $('.nf-bd-bar')
    press(bar, 'Placer à la fin')
    expect($('pre').className).toBe('al-right')
    expect($('table').className).toBe('al-right')
    drag.borderSelected('bd-teal')
    expect($('pre').className).toBe('al-right bd bd-teal')
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(beforeChange).toHaveBeenCalledTimes(2)
  })
})

describe('clic droit', () => {
  const menu = (target: Element): Element => {
    target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    return $('.nf-ctx')
  }

  it('case : texte centré, place du tableau ; le menu reste ouvert', () => {
    document.body.innerHTML = '<table><tr><td>1</td><td>2</td></tr></table>'
    const m = menu($('td'))
    press(m, 'Centrer le texte')
    press(m, 'Centrer dans la page')
    expect($('td').className).toBe('ta-center')
    expect($('table').className).toBe('al-center')
    expect(document.querySelector('.nf-ctx')).not.toBeNull()
  })

  it('image : place et bordure', () => {
    document.body.innerHTML = '<p><img src="x.png"></p>'
    const m = menu($('img'))
    press(m, 'Placer au début')
    press(m, 'Bordure : rouge')
    expect($('img').className).toBe('al-left bd bd-red')
  })

  it('carte d’un canvas : pas de place (elle se déplace à la main)', () => {
    document.body.innerHTML = '<div class="canvas"><div class="node">x</div></div>'
    expect(menu($('.node')).textContent).not.toContain('Place de la carte')
  })
})

it('les boutons ne sont jamais enregistrés, les classes si', () => {
  document.body.innerHTML = '<table><tr><td class="ta-right">1</td></tr></table>'
  $('td').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  drag.select([$('table')])
  const html = cleanPreviewDocument(document, {
    hadHtmlTag: false,
    hadDoctype: false,
    originalBodyStyle: null
  })
  expect(html).not.toContain('nf-')
  expect(html).toContain('class="ta-right"')
})

it('collage d’une note à l’autre : mise en forme gardée, classes inconnues retirées', () => {
  const f = sanitizePastedHtml(
    document,
    '<p class="ta-center bd bd-blue MsoNormal">a <span class="hl-yellow fs-14 x">b</span></p>' +
      '<p><img class="al-right bd-pill" src="i.png"></p>'
  )
  const div = document.createElement('div')
  div.appendChild(f)
  expect(div.innerHTML).toBe(
    '<p class="ta-center bd bd-blue">a <span class="hl-yellow fs-14">b</span></p>' +
      '<p><img src="i.png" class="al-right bd-pill"></p>'
  )
})
