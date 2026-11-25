import { describe, it, expect } from 'vitest'
import { canvasContentWidth, markCanvasWidths } from './phoneCanvas'

const parse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html')
const CANVAS =
  '<div class="canvas" style="height: 220px;"><svg class="canvas-links"></svg>' +
  '<div class="node" style="left: 20px; top: 0px; width: 130px;">a</div>' +
  '<div class="node" style="left: 520px; top: 0px;">b</div></div>'

describe('canvas sur téléphone', () => {
  it('largeur du contenu : carte la plus à droite, largeur par défaut comprise', () => {
    expect(canvasContentWidth(parse(CANVAS).querySelector('.canvas')!)).toBe(774)
  })

  it('une flèche qui dépasse compte aussi', () => {
    const html = CANVAS.replace(
      '<svg class="canvas-links"></svg>',
      '<svg class="canvas-links"><g class="link"><path class="link-line" d="M 10 5 C 900 5 900 80 600 80"></path></g></svg>'
    )
    expect(canvasContentWidth(parse(html).querySelector('.canvas')!)).toBe(900)
  })

  it('un dessin qui dépasse compte aussi', () => {
    const html = CANVAS.replace(
      '</div></div>',
      '</div><svg class="canvas-ink"><path class="ink" d="M 5 5 L 1200 90"></path></svg></div>'
    )
    expect(canvasContentWidth(parse(html).querySelector('.canvas')!)).toBe(1224)
  })

  it('seule la balise ouvrante change, style et attributs gardés', () => {
    const out = markCanvasWidths('<p>a&nbsp;b</p>' + CANVAS + '<br/>', parse)
    expect(out).toBe(
      '<p>a&nbsp;b</p>' + CANVAS.replace('height: 220px;', 'height: 220px; --cw: 774px;') + '<br/>'
    )
    const bare =
      '<div id="x" class="canvas al-center"><div class="node" style="left: 0px;">a</div></div>'
    expect(markCanvasWidths(bare, parse)).toContain(
      '<div id="x" class="canvas al-center" style="--cw: 254px;">'
    )
  })

  it('canvas vide, classe voisine, ou exemple de code : rien', () => {
    for (const html of [
      '<div class="canvas"></div>',
      '<div class="canvas-box"><div class="node" style="left: 0px;">a</div></div>',
      '<pre>&lt;div class="canvas"&gt;</pre>',
      '<!-- <div class="canvas"> -->' + CANVAS
    ]) {
      expect(markCanvasWidths(html, parse)).toBe(html)
    }
  })
})
