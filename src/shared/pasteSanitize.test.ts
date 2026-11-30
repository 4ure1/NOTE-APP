import { describe, it, expect } from 'vitest'
import { sanitizePastedHtml } from './pasteSanitize'

function clean(html: string): string {
  const holder = document.createElement('div')
  holder.appendChild(sanitizePastedHtml(document, html))
  return holder.innerHTML
}

describe('sanitizePastedHtml', () => {
  it('page web : styles, polices et <span> retirés, structure gardée', () => {
    expect(
      clean(
        '<!--StartFragment--><div style="font-family: Arial"><span style="color: rgb(0,0,0); font-size: 16px;">Un <b style="font-weight:700">mot</b></span></div>' +
          '<ul class="list-xyz"><li style="margin:0">a</li></ul><!--EndFragment-->'
      )
    ).toBe('<p>Un <b>mot</b></p><ul><li>a</li></ul>')
  })

  it('copie d’une autre note : classes du thème gardées, les autres retirées', () => {
    expect(
      clean(
        '<div class="step purple foo"><span class="label">Titre</span><p>Texte <span class="o">orange</span></p></div>'
      )
    ).toBe(
      '<div class="step purple"><span class="label">Titre</span><p>Texte <span class="o">orange</span></p></div>'
    )
  })

  it('retire scripts, iframes, événements et liens javascript:', () => {
    expect(
      clean(
        '<p onclick="x()">a<script>alert(1)</script><iframe src="https://e"></iframe> <a href="javascript:alert(1)" onmouseover="y()">l</a> <a href="https://ok.fr" target="_blank">ok</a></p>'
      )
    ).toBe('<p>a <a>l</a> <a href="https://ok.fr">ok</a></p>')
  })

  it('tableaux : fusions de cases gardées, mise en forme retirée', () => {
    expect(
      clean(
        '<table border="1" style="width:100%"><tr><td colspan="2" class="x" bgcolor="red">c</td></tr></table>'
      )
    ).toMatch(/^<table>(<tbody>)?<tr><td colspan="2">c<\/td><\/tr>(<\/tbody>)?<\/table>$/)
  })

  it('texte nu à côté de blocs : regroupé en paragraphe', () => {
    expect(clean('Intro <b>gras</b><ul><li>x</li></ul>fin')).toBe(
      '<p>Intro <b>gras</b></p><ul><li>x</li></ul><p>fin</p>'
    )
  })

  it('reste autonome une fois sérialisée', () => {
    const rebuilt = new Function(
      `return (${sanitizePastedHtml.toString()})`
    )() as typeof sanitizePastedHtml
    const holder = document.createElement('div')
    holder.appendChild(rebuilt(document, '<span style="x">t</span>'))
    expect(holder.innerHTML).toBe('t')
  })
})

describe('collage d’un canvas', () => {
  const CANVAS =
    '<div class="canvas" style="height: 300px; color: rgb(1, 2, 3);">' +
    '<svg class="canvas-links" onload="x()"><g class="link lk-inherit red" data-from="1:right" data-to="2:left@0.5">' +
    '<path class="link-line" d="M 1 2 C 3 4 5 6 7 8" style="fill:url(javascript:1)"></path>' +
    '<text class="link-text link-mid" x="5" y="-6" text-anchor="middle">nom</text></g></svg>' +
    '<div class="node shape sh-rect blue shm-dashed" data-node="1" style="left: 40px; top: 60px; width: 140px; min-height: 70px; position: fixed;">' +
    '<svg class="shape-bg" viewBox="0 0 140 70" preserveAspectRatio="none"><path d="M 0 0 H 140 Z"></path></svg><p>A</p></div>' +
    '<svg class="canvas-ink"><path class="ink red ihl" d="M 1 1 L 9 9"></path></svg></div>'

  it('places, flèches, formes et dessin gardés ; le reste des styles retiré', () => {
    const box = document.createElement('div')
    box.appendChild(sanitizePastedHtml(document, CANVAS))
    const canvas = box.querySelector('.canvas')!
    expect(canvas.getAttribute('style')).toBe('height: 300px;')
    const node = box.querySelector('.node')!
    expect(node.getAttribute('style')).toBe(
      'left: 40px; top: 60px; width: 140px; min-height: 70px;'
    )
    expect(node.getAttribute('data-node')).toBe('1')
    expect(node.className).toBe('node shape sh-rect blue shm-dashed')
    expect(box.querySelector('.link')!.getAttribute('data-to')).toBe('2:left@0.5')
    expect(box.querySelector('.link')!.getAttribute('class')).toBe('link lk-inherit red')
    expect(box.querySelector('text')!.textContent).toBe('nom')
    expect(box.querySelector('.ink')!.getAttribute('class')).toBe('ink red ihl')
    expect(box.querySelector('.shape-bg')!.getAttribute('viewBox')).toBe('0 0 140 70')
    expect(box.innerHTML).not.toMatch(/onload|javascript|position|color:/)
  })

  it('carte collée seule : pas de place ; rien d’actif dans un dessin', () => {
    const box = document.createElement('div')
    box.appendChild(
      sanitizePastedHtml(
        document,
        '<div class="node red" style="left: 40px; top: 9px;"><p>A</p></div>' +
          '<svg class="canvas-ink"><image href="http://x"></image>' +
          '<path class="ink" d="M 1 1" onclick="b()" constructor="x"></path><a href="javascript:1"><path d="M 2 2"></path></a></svg>'
      )
    )
    expect(box.querySelector('.node')!.hasAttribute('style')).toBe(false)
    expect(box.querySelector('svg')!.innerHTML).toBe('<path d="M 1 1" class="ink"></path>')
  })

  it('préserve les formules mathématiques (mjx-container[data-nf-tex]) au collage en retirant le SVG étranger', () => {
    const box = document.createElement('div')
    box.appendChild(
      sanitizePastedHtml(
        document,
        '<p>Soit <mjx-container data-nf-tex="$\\bar{x}$" onclick="evil()"><svg><script>x</script></svg></mjx-container> ici</p>'
      )
    )
    const mjx = box.querySelector('mjx-container') as HTMLElement
    expect(mjx).not.toBeNull()
    expect(mjx.getAttribute('data-nf-tex')).toBe('$\\bar{x}$')
    expect(mjx.getAttribute('contenteditable')).toBe('false')
    expect(mjx.hasAttribute('onclick')).toBe(false)
    expect(mjx.querySelector('script')).toBeNull()
    expect(mjx.textContent).toBe('$\\bar{x}$')
  })
})
