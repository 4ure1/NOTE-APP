/**
 * Canvas d'une copie destinée au téléphone : sa largeur réelle (cartes placées à la main) est inscrite en
 * variable CSS, pour que le thème le réduise à la largeur de l'écran sans JavaScript (beaucoup de lecteurs
 * de fichiers le bloquent). Seule la copie est modifiée, et seulement la balise ouvrante de chaque canvas.
 */

const DEFAULT_CARD = 230
const MARGIN = 24

function px(value: string): number | null {
  const m = /^(-?[\d.]+)px$/.exec(value.trim())
  return m ? parseFloat(m[1]) : null
}

/** Bord droit du contenu d'un canvas, marge comprise. */
export function canvasContentWidth(canvas: Element): number {
  let right = 0
  for (const child of Array.from(canvas.children)) {
    if (!child.classList.contains('node')) continue
    const style = (child as HTMLElement).style
    right = Math.max(right, (px(style.left) ?? 0) + (px(style.width) ?? DEFAULT_CARD))
  }
  // Une flèche peut dépasser les cartes : extrémités et points de courbe de « M x y C x y x y x y »
  canvas.querySelectorAll('.canvas-links .link-line').forEach((path) => {
    const numbers = (path.getAttribute('d') || '').match(/-?\d+(\.\d+)?/g) || []
    numbers.forEach((n, i) => {
      if (i % 2 === 0) right = Math.max(right, parseFloat(n) - MARGIN)
    })
  })
  canvas.querySelectorAll('.canvas-ink .ink').forEach((path) => {
    const numbers = (path.getAttribute('d') || '').match(/-?\d+(\.\d+)?/g) || []
    numbers.forEach((n, i) => {
      if (i % 2 === 0) right = Math.max(right, parseFloat(n))
    })
  })
  return right ? Math.ceil(right + MARGIN) : 0
}

/** Copie du HTML avec --cw sur chaque canvas ; le HTML tel quel si ses canvas ne se retrouvent pas. */
export function markCanvasWidths(html: string, parse: (html: string) => Document): string {
  const tag = /<div\b[^>]*\bclass\s*=\s*(["'])(?:[^"']*\s)?canvas(?:\s[^"']*)?\1[^>]*>/gi
  const openings = html.match(tag)
  if (!openings) return html
  const canvases = Array.from(parse(html).querySelectorAll('div.canvas'))
  if (canvases.length !== openings.length) return html
  let i = 0
  return html.replace(tag, (open) => {
    const width = canvasContentWidth(canvases[i++])
    if (!width) return open
    const value = `--cw: ${width}px;`
    const styled = /(\sstyle\s*=\s*)(["'])([^"']*)\2/i
    if (styled.test(open)) {
      return open.replace(styled, (_all, name, quote, css) => {
        const before = css.trim().replace(/;?$/, css.trim() ? ';' : '')
        return `${name}${quote}${before}${before ? ' ' : ''}${value}${quote}`
      })
    }
    return open.replace(/>$/, ` style="${value}">`)
  })
}
