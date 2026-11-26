import themeCss from '@renderer/assets/theme.css?raw'
import { canvasContentWidth } from './phoneCanvas'
import { exportCopyOf } from './exportCopy'
import { noteToDocx, type DocxModel, type DocxPicture } from '../../../shared/docxModel'

/**
 * Note HTML → modèle Word. Ce que Word ne sait pas dessiner (canvas, formules, icônes, SVG) devient une image.
 * Tout se passe sur une copie inerte ; les dessins sont faits par une image SVG, sans script ni réseau.
 */
const SCALE = 2
const MAX_PIXELS = 4000
const SVG_NS = 'http://www.w3.org/2000/svg'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Image illisible'))
    image.src = src
  })
}

const svgUrl = (svg: string): string =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)

async function toPng(src: string, w: number, h: number): Promise<string> {
  const image = await loadImage(src)
  const scale = Math.min(SCALE, MAX_PIXELS / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Dessin impossible')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

/** Canvas d'une note, tel que dans l'app, sur fond sombre. */
async function drawCanvas(el: HTMLElement): Promise<DocxPicture> {
  const w = Math.max(280, canvasContentWidth(el) || 700)
  const h = Math.max(120, parseFloat(el.style.height) || 320)
  const copy = el.cloneNode(true) as HTMLElement
  copy.style.cssText = `position:relative;margin:0;width:${w}px;height:${h}px;overflow:hidden;`
  const holder = document.implementation.createHTMLDocument('')
  const body = holder.createElement('div')
  body.setAttribute(
    'style',
    `width:${w}px;height:${h}px;background:#1e1e1e;color:#d4d4d4;font:16px/1.65 Georgia,serif;`
  )
  const style = holder.createElement('style')
  // L'image SVG a sa propre racine : les variables du thème y sont posées aussi
  style.textContent = themeCss + '\n' + themeCss.replace(/:root\s*\{/, '.nf-docx{')
  body.className = 'nf-docx'
  body.append(style, holder.importNode(copy, true))
  const xhtml = new XMLSerializer().serializeToString(body)
  const svg =
    `<svg xmlns="${SVG_NS}" width="${w}" height="${h}">` +
    `<foreignObject width="100%" height="100%">${xhtml}</foreignObject></svg>`
  return { data: await toPng(svgUrl(svg), w, h), w, h, alt: 'Canvas' }
}

const ICON_COLORS: Record<string, string> = {
  r: '#b3392b',
  o: '#a04a22',
  y: '#7a6500',
  g: '#39701f',
  t: '#0f766e',
  b: '#0b64ad',
  p: '#8a3d86'
}

/** Icône, formule ou autre SVG en ligne, en sombre sur fond transparent. */
async function drawSvg(svg: Element, kind: 'icon' | 'math' | 'other'): Promise<DocxPicture> {
  const copy = svg.cloneNode(true) as SVGElement
  const view = (copy.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number)
  let w = 0
  let h = 0
  if (kind === 'icon') {
    w = h = copy.classList.contains('ico-xl') ? 74 : copy.classList.contains('ico-l') ? 45 : 22
    const color = Object.keys(ICON_COLORS).find((c) => copy.classList.contains(c))
    copy.setAttribute(
      'style',
      'fill:none;stroke:' +
        (color ? ICON_COLORS[color] : '#1a1a1a') +
        ';stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round'
    )
  } else {
    // MathJax donne ses tailles en ex (8 px environ)
    const size = (name: string): number => {
      const v = copy.getAttribute(name) || ''
      const n = parseFloat(v)
      return v.endsWith('%') || !(n > 0) ? 0 : v.endsWith('ex') ? n * 8 : n
    }
    w = size('width')
    h = size('height')
    if (view.length === 4 && view[2] > 0 && view[3] > 0) {
      if (w && !h) h = (w * view[3]) / view[2]
      else if (h && !w) w = (h * view[2]) / view[3]
      else if (!w) {
        w = Math.min(640, view[2])
        h = (w * view[3]) / view[2]
      }
    }
    w = w || 300
    h = h || 150
    if (kind === 'math') copy.setAttribute('style', 'color:#1a1a1a')
  }
  w = Math.max(4, Math.round(w))
  h = Math.max(4, Math.round(h))
  copy.setAttribute('xmlns', SVG_NS)
  copy.setAttribute('width', String(w))
  copy.setAttribute('height', String(h))
  const text = new XMLSerializer().serializeToString(copy)
  const alt = svg.getAttribute('aria-label') || (kind === 'math' ? 'Formule' : 'Dessin')
  // Sous la ligne d'écriture : MathJax l'écrit en ex, une icône descend d'un quart
  const below = /vertical-align:\s*-([\d.]+)ex/.exec(svg.getAttribute('style') || '')
  const drop =
    kind === 'icon' ? Math.round(h * 0.24) : below ? Math.round(parseFloat(below[1]) * 8) : 0
  return { data: await toPng(svgUrl(text), w, h), w, h, alt, ...(drop ? { drop } : {}) }
}

/** Image de la note (déjà intégrée en data:) ; les formats que Word ne lit pas deviennent des PNG. */
async function drawImage(img: HTMLImageElement): Promise<DocxPicture> {
  const src = img.getAttribute('src') || ''
  if (!src.startsWith('data:image/')) throw new Error('Image en ligne')
  const image = await loadImage(src)
  const ratio = image.naturalWidth ? image.naturalHeight / image.naturalWidth : 1
  const style = img.style.width || ''
  const asked = style.endsWith('%')
    ? (640 * parseFloat(style)) / 100
    : parseFloat(style) || parseFloat(img.getAttribute('width') || '') || image.naturalWidth || 300
  const w = Math.max(8, Math.min(640, Math.round(asked)))
  const h = Math.max(8, Math.round(w * ratio))
  const native = /^data:image\/(png|jpeg|gif);base64,/.test(src)
  return { data: native ? src : await toPng(src, w, h), w, h, alt: img.getAttribute('alt') || '' }
}

/** Modèle Word d'une note ; html : note dont les images locales sont déjà intégrées. */
export async function docxModelOf(
  html: string,
  options: { math?: boolean } = {}
): Promise<DocxModel> {
  const copy = await exportCopyOf(html, options)
  const doc = new DOMParser().parseFromString(copy, 'text/html')
  const pictures: DocxPicture[] = []
  const put = async (el: Element, draw: () => Promise<DocxPicture>): Promise<void> => {
    try {
      const picture = await draw()
      el.setAttribute('data-nf-pic', String(pictures.length))
      pictures.push(picture)
    } catch (err) {
      // Pas d'image : son texte ou sa légende reste
      console.warn('[Export Word] dessin impossible', err)
    }
  }
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>('.canvas'))) {
    await put(el, () => drawCanvas(el))
  }
  const free = (el: Element): boolean => !el.closest('[data-nf-pic]')
  for (const el of Array.from(doc.querySelectorAll('mjx-container'))) {
    const svg = el.querySelector('svg')
    if (svg && free(el)) await put(el, () => drawSvg(svg, 'math'))
  }
  for (const svg of Array.from(doc.querySelectorAll('svg'))) {
    if (!free(svg) || svg.parentElement?.closest('svg')) continue
    await put(svg, () => drawSvg(svg, svg.classList.contains('ico') ? 'icon' : 'other'))
  }
  for (const img of Array.from(doc.querySelectorAll('img'))) {
    if (free(img)) await put(img, () => drawImage(img))
  }
  return { blocks: noteToDocx(doc), pictures }
}
