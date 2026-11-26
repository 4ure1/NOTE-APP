/**
 * Note HTML → blocs d'un document Word. Le document analysé est inerte (DOMParser) ; canvas, formules, icônes
 * et images y portent data-nf-pic, l'indice d'une image déjà dessinée (utils/exportDocx.ts). Le main reçoit ce
 * modèle (données seules), le revérifie (sanitizeDocxModel) et écrit le fichier (docxWriter.ts).
 */
export interface DocxPicture {
  /** data:image/png, jpeg ou gif, en base64. */
  data: string
  w: number
  h: number
  alt: string
  /** Pixels sous la ligne d'écriture, dans une phrase. */
  drop?: number
}

export interface DocxRun {
  text?: string
  bold?: boolean
  italics?: boolean
  underline?: boolean
  strike?: boolean
  code?: boolean
  sub?: boolean
  sup?: boolean
  /** Couleurs : 6 chiffres hexadécimaux. */
  color?: string
  fill?: string
  /** Demi-points. */
  size?: number
  link?: string
  break?: boolean
  picture?: number
}

export type DocxAlign = 'left' | 'center' | 'right' | 'both'
export type DocxStyle = 'h1' | 'h2' | 'h3' | 'h4' | 'quote' | 'caption' | 'label'

export interface DocxParagraph {
  t: 'p'
  runs: DocxRun[]
  style?: DocxStyle
  align?: DocxAlign
  list?: { id: number; ordered: boolean; level: number }
}
export interface DocxCode {
  t: 'code'
  lines: DocxRun[][]
}
export interface DocxBox {
  t: 'box'
  border: string
  fill: string
  kind: 'left' | 'all' | 'dashed'
  blocks: DocxBlock[]
}
export interface DocxCell {
  blocks: DocxBlock[]
  header?: boolean
  fill?: string
  border?: string
  colspan?: number
  rowspan?: number
}
export interface DocxTable {
  t: 'table'
  /** Colonnes sans bordure (côte à côte) ou vrai tableau. */
  grid: boolean
  rows: DocxCell[][]
}
export interface DocxRule {
  t: 'rule'
}
export type DocxBlock = DocxParagraph | DocxCode | DocxBox | DocxTable | DocxRule

export interface DocxModel {
  blocks: DocxBlock[]
  pictures: DocxPicture[]
}

// Teintes claires, lisibles sur une page blanche (voir printCss.ts)
const TEXT_COLORS: Record<string, string> = {
  b: '0B64AD',
  t: '0F766E',
  y: '7A6500',
  o: 'A04A22',
  l: '3F6F12',
  g: '39701F',
  p: '8A3D86',
  a: '0369A1',
  r: 'B3392B'
}
const CODE_COLORS: Record<string, string> = {
  k: '0B5CAD',
  t: '0F766E',
  f: '7A5C00',
  s: 'A04A22',
  n: '3F6F12',
  c: '4D7A38',
  v: '0369A1',
  m: '8A3D86'
}
const HIGHLIGHTS: Record<string, string> = {
  yellow: 'FFF3B0',
  green: 'D9EAD3',
  blue: 'D6EEFF',
  pink: 'F6DDF4',
  orange: 'FBE3D6'
}
const NAMED: Record<string, string> = {
  red: 'EF4444',
  orange: 'E0823D',
  yellow: 'D4B13A',
  green: '57AB5A',
  purple: 'A371F7',
  teal: '3FB9A8',
  blue: '4A8FE7',
  brown: 'A08065',
  gray: '8B949E'
}
const GRAY = '8B949E'
const SIZES: Record<string, number> = { small: 18, large: 28, xlarge: 36 }

/** Couleur mêlée à du blanc : amount = part de la couleur. */
export function tint(hex: string, amount: number): string {
  return [0, 2, 4]
    .map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16)
      return Math.round(v * amount + 255 * (1 - amount))
        .toString(16)
        .padStart(2, '0')
    })
    .join('')
    .toUpperCase()
}

function cssColor(value: string): string {
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(value.trim())
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1]
    return h.toUpperCase()
  }
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(value.trim())
  if (!rgb) return ''
  return rgb
    .slice(1, 4)
    .map((v) => Math.min(255, Number(v)).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

/** Trop clair pour une page blanche : la couleur du texte est laissée. */
function readable(hex: string): boolean {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b < 165
}

function named(el: Element): string {
  for (const c of Object.keys(NAMED)) if (el.classList.contains(c)) return NAMED[c]
  return ''
}

const BLOCK =
  /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DETAILS|DIV|DL|DT|DD|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|SUMMARY|TABLE|UL)$/
const SKIP = /^(SCRIPT|STYLE|LINK|META|TITLE|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|VIDEO|AUDIO|HEAD)$/

type Format = Omit<DocxRun, 'text' | 'break' | 'picture'>

export function noteToDocx(doc: Document): DocxBlock[] {
  let listId = 0

  function formatOf(el: Element, base: Format, inCode: boolean): Format {
    const f: Format = { ...base }
    const tag = el.nodeName.toUpperCase()
    if (tag === 'B' || tag === 'STRONG') f.bold = true
    if (tag === 'I' || tag === 'EM' || tag === 'CITE') f.italics = true
    if (tag === 'U' || tag === 'INS') f.underline = true
    if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') f.strike = true
    if (tag === 'SUB') f.sub = true
    if (tag === 'SUP') f.sup = true
    if ((tag === 'CODE' || tag === 'KBD' || tag === 'SAMP') && !inCode) {
      f.code = true
      f.fill = 'ECEEF1'
    }
    if (tag === 'MARK') f.fill = HIGHLIGHTS.yellow
    const colors = inCode ? CODE_COLORS : TEXT_COLORS
    const tagged = el.classList.contains('tag')
    el.classList.forEach((c) => {
      if (colors[c] && (tag !== 'DIV' || inCode) && !tagged) f.color = colors[c]
      const hl = /^hl-(\w+)$/.exec(c)
      if (hl && HIGHLIGHTS[hl[1]]) f.fill = HIGHLIGHTS[hl[1]]
      const fs = /^fs-(\w+)$/.exec(c)
      if (fs) {
        const points = Number(fs[1])
        if (points >= 6 && points <= 96) f.size = points * 2
        else if (SIZES[fs[1]]) f.size = SIZES[fs[1]]
      }
    })
    if (tagged) f.fill = 'E8EEF5'
    const style = (el as HTMLElement).style
    if (style) {
      const color = cssColor(style.color || '')
      if (color && readable(color)) f.color = color
      if (/^(bold|[6-9]00)$/.test(style.fontWeight || '')) f.bold = true
      if (style.fontStyle === 'italic') f.italics = true
    }
    if (tag === 'A') {
      const href = (el.getAttribute('href') || '').trim()
      if (/^(https?:|mailto:)/i.test(href)) f.link = href
    }
    return f
  }

  function picture(el: Element): number | null {
    const v = el.getAttribute('data-nf-pic')
    return v !== null && /^\d+$/.test(v) ? Number(v) : null
  }

  /** Texte d'un nœud en ligne, espaces réduits comme à l'écran. */
  function inline(node: Node, base: Format, out: DocxRun[]): void {
    if (node.nodeType === 3) {
      const text = (node.nodeValue || '')
        .split('​')
        .join('')
        .replace(/[ \t\r\n]+/g, ' ')
      if (text) out.push({ ...base, text })
      return
    }
    if (node.nodeType !== 1) return
    const el = node as Element
    const tag = el.nodeName.toUpperCase()
    if (SKIP.test(tag)) return
    const pic = picture(el)
    if (pic !== null) {
      out.push({ picture: pic })
      return
    }
    if (tag === 'BR') {
      out.push({ break: true })
      return
    }
    if (tag === 'IMG') {
      const alt = el.getAttribute('alt') || 'image'
      out.push({ ...base, italics: true, text: `[${alt}]` })
      return
    }
    if (tag === 'SVG') return
    if (tag === 'INPUT') {
      const type = el.getAttribute('type')
      if (type === 'checkbox' || type === 'radio') {
        out.push({ ...base, text: el.hasAttribute('checked') ? '☑ ' : '☐ ' })
      }
      return
    }
    const f = formatOf(el, base, false)
    el.childNodes.forEach((c) => inline(c, f, out))
  }

  /** Espaces de début et de fin retirés, doubles espaces entre deux morceaux réduits. */
  function tidy(runs: DocxRun[]): DocxRun[] {
    let space = true
    const out: DocxRun[] = []
    for (const r of runs) {
      if (r.text === undefined) {
        if (r.break && out.length) {
          const last = out[out.length - 1]
          if (last.text) last.text = last.text.replace(/ $/, '')
        }
        out.push(r)
        space = !!r.break
        continue
      }
      const text = space ? r.text.replace(/^ /, '') : r.text
      if (!text) continue
      out.push({ ...r, text })
      space = text.endsWith(' ')
    }
    while (out.length) {
      const last = out[out.length - 1]
      if (last.break) out.pop()
      else if (last.text !== undefined) {
        last.text = last.text.replace(/ $/, '')
        if (last.text) break
        out.pop()
      } else break
    }
    return out
  }

  function alignOf(el: Element, inherited?: DocxAlign): DocxAlign | undefined {
    const map: Record<string, DocxAlign> = {
      'ta-left': 'left',
      'ta-center': 'center',
      'ta-right': 'right',
      'ta-justify': 'both'
    }
    for (const c of Object.keys(map)) if (el.classList.contains(c)) return map[c]
    const style = (el as HTMLElement).style ? (el as HTMLElement).style.textAlign : ''
    if (style === 'center' || style === 'right' || style === 'left') return style
    return inherited
  }

  interface Context {
    align?: DocxAlign
    format: Format
    list?: DocxParagraph['list']
  }

  function paragraph(
    runs: DocxRun[],
    ctx: Context,
    style?: DocxStyle,
    keepEmpty = false
  ): DocxParagraph[] {
    const list = tidy(runs)
    if (!list.length && !keepEmpty) return []
    const p: DocxParagraph = { t: 'p', runs: list }
    if (style) p.style = style
    if (ctx.align) p.align = ctx.align
    if (ctx.list) p.list = ctx.list
    return [p]
  }

  /** Contenu d'un élément : texte en ligne regroupé en paragraphes, blocs à leur place. */
  function children(el: Element, ctx: Context): DocxBlock[] {
    const out: DocxBlock[] = []
    let runs: DocxRun[] = []
    const flush = (): void => {
      const made = paragraph(runs, ctx)
      // Une puce par élément de liste : la suite est un simple retrait
      if (made.length && ctx.list) ctx = { ...ctx, list: undefined }
      out.push(...made)
      runs = []
    }
    el.childNodes.forEach((node) => {
      if (node.nodeType === 1 && isBlock(node as Element)) {
        flush()
        const made = block(node as Element, ctx)
        if (ctx.list && made.some((b) => b.t === 'p' && b.list === ctx.list)) {
          ctx = { ...ctx, list: undefined }
        }
        out.push(...made)
      } else inline(node, ctx.format, runs)
    })
    flush()
    return out
  }

  function isBlock(el: Element): boolean {
    const tag = el.nodeName.toUpperCase()
    if (SKIP.test(tag)) return false
    if (BLOCK.test(tag)) return true
    // Formule à part
    if (tag === 'MJX-CONTAINER') return el.getAttribute('display') === 'true'
    // <span class="label">, ou un élément en ligne qui contient un bloc
    return (
      el.classList.contains('label') || (tag !== 'SVG' && !!el.querySelector('p, div, ul, table'))
    )
  }

  function codeLines(pre: Element): DocxRun[][] {
    const lines: DocxRun[][] = [[]]
    const walk = (node: Node, base: Format): void => {
      if (node.nodeType === 3) {
        const parts = (node.nodeValue || '').split('​').join('').split(/\r?\n/)
        parts.forEach((text, i) => {
          if (i) lines.push([])
          if (text) lines[lines.length - 1].push({ ...base, text })
        })
        return
      }
      if (node.nodeType !== 1) return
      const el = node as Element
      if (el.nodeName.toUpperCase() === 'BR') {
        lines.push([])
        return
      }
      const f = formatOf(el, base, true)
      el.childNodes.forEach((c) => walk(c, f))
    }
    pre.childNodes.forEach((c) => walk(c, {}))
    while (lines.length > 1 && !lines[lines.length - 1].length) lines.pop()
    while (lines.length > 1 && !lines[0].length) lines.shift()
    return lines
  }

  function listItems(list: Element, ctx: Context, level: number): DocxBlock[] {
    const ordered = list.nodeName.toUpperCase() === 'OL'
    const id = ++listId
    const out: DocxBlock[] = []
    Array.from(list.children).forEach((li) => {
      const tag = li.nodeName.toUpperCase()
      if (tag === 'UL' || tag === 'OL') {
        out.push(...listItems(li, ctx, level + 1))
        return
      }
      if (tag !== 'LI') return
      const nested = Array.from(li.children).filter((c) => /^(UL|OL)$/i.test(c.nodeName))
      const copy = li.cloneNode(true) as Element
      Array.from(copy.children).forEach((c) => {
        if (/^(UL|OL)$/i.test(c.nodeName)) c.remove()
      })
      const item: Context = {
        align: alignOf(li, ctx.align),
        format: ctx.format,
        list: { id, ordered, level: Math.min(level, 8) }
      }
      const made = children(copy, item)
      out.push(...(made.length ? made : paragraph([], item, undefined, true)))
      nested.forEach((n) => out.push(...listItems(n, ctx, level + 1)))
    })
    return out
  }

  function table(el: Element, ctx: Context): DocxBlock[] {
    const rows: DocxCell[][] = []
    el.querySelectorAll('tr').forEach((tr) => {
      if (tr.closest('table') !== el) return
      const cells = Array.from(tr.children).filter((c) => /^T[DH]$/i.test(c.nodeName))
      if (!cells.length) return
      rows.push(
        cells.map((c) => {
          const header = c.nodeName.toUpperCase() === 'TH'
          const bg = /(?:^|\s)bg-(\w+)/.exec(c.getAttribute('class') || '')
          const fill = bg && NAMED[bg[1]] ? tint(NAMED[bg[1]], 0.25) : header ? 'E3F2FD' : ''
          const cell: DocxCell = {
            blocks: children(c, {
              align: alignOf(c, ctx.align),
              format: header ? { bold: true, color: TEXT_COLORS.b } : {}
            })
          }
          if (header) cell.header = true
          if (fill) cell.fill = fill
          const span = (name: string): number =>
            Math.max(1, Math.min(50, parseInt(c.getAttribute(name) || '1', 10) || 1))
          if (span('colspan') > 1) cell.colspan = span('colspan')
          if (span('rowspan') > 1) cell.rowspan = span('rowspan')
          return cell
        })
      )
    })
    return rows.length ? [{ t: 'table', grid: true, rows }] : []
  }

  /** Cartes ou colonnes côte à côte, trois par rangée au plus. */
  function columns(items: Element[], ctx: Context, perRow: number): DocxBlock[] {
    const rows: DocxCell[][] = []
    items.forEach((item, i) => {
      if (i % perRow === 0) rows.push([])
      const card = item.classList.contains('node')
      const color = card ? named(item) || GRAY : ''
      const cell: DocxCell = { blocks: card ? children(item, ctx) : block(item, ctx) }
      if (card) {
        cell.fill = tint(color, 0.12)
        cell.border = color
      }
      rows[rows.length - 1].push(cell)
    })
    return rows.length ? [{ t: 'table', grid: false, rows }] : []
  }

  function box(
    el: Element,
    ctx: Context,
    border: string,
    fill: string,
    kind: DocxBox['kind']
  ): DocxBlock[] {
    const blocks = children(el, ctx)
    return blocks.length ? [{ t: 'box', border, fill, kind, blocks }] : []
  }

  function block(el: Element, outer: Context): DocxBlock[] {
    const tag = el.nodeName.toUpperCase()
    if (SKIP.test(tag)) return []
    const has = (c: string): boolean => el.classList.contains(c)
    const pic = picture(el)
    const align = alignOf(el, outer.align)
    const ctx: Context = { ...outer, align, format: formatOf(el, outer.format, false) }
    if (pic !== null) {
      const own = ['left', 'center', 'right'].find((v) => has('al-' + v)) as DocxAlign | undefined
      const placed = own || (tag === 'MJX-CONTAINER' ? 'center' : align)
      return [{ t: 'p', runs: [{ picture: pic }], ...(placed ? { align: placed } : {}) }]
    }
    if (/^H[1-6]$/.test(tag)) {
      const level = Math.min(4, Number(tag[1]))
      const runs: DocxRun[] = []
      el.childNodes.forEach((c) => inline(c, {}, runs))
      return paragraph(runs, { align, format: {} }, ('h' + level) as DocxStyle)
    }
    if (tag === 'HR') return [{ t: 'rule' }]
    if (tag === 'PRE') {
      const lines = codeLines(el)
      return lines.some((l) => l.length) ? [{ t: 'code', lines }] : []
    }
    if (tag === 'UL' || tag === 'OL')
      return listItems(el, ctx, outer.list ? outer.list.level + 1 : 0)
    if (tag === 'TABLE') return table(el, ctx)
    if (tag === 'BLOCKQUOTE') {
      return children(el, ctx).map((b) => (b.t === 'p' && !b.style ? { ...b, style: 'quote' } : b))
    }
    if (tag === 'FIGCAPTION' || has('caption')) {
      const runs: DocxRun[] = []
      el.childNodes.forEach((c) => inline(c, {}, runs))
      return paragraph(runs, { align: align || 'center', format: {} }, 'caption')
    }
    if (has('subtitle'))
      return children(el, ctx).map((b) => (b.t === 'p' ? { ...b, style: 'caption' } : b))
    if (has('label') || has('node-title') || has('q-title') || tag === 'SUMMARY' || has('lang')) {
      const runs: DocxRun[] = []
      el.childNodes.forEach((c) => inline(c, {}, runs))
      return paragraph(runs, { align, format: {} }, 'label')
    }
    if (has('duo')) return columns(Array.from(el.children), ctx, 2)
    if (has('nodes')) return columns(Array.from(el.children), ctx, 3)
    if (has('step')) {
      const color = named(el) || NAMED.blue
      return box(el, ctx, color, 'F4F5F7', 'left')
    }
    if (has('result')) {
      const color = has('bad') ? NAMED.red : has('warn') ? NAMED.yellow : NAMED.green
      return box(el, { ...ctx, align: align || 'center' }, color, tint(color, 0.08), 'all')
    }
    if (has('note')) return box(el, ctx, NAMED.yellow, 'FFFDF2', 'dashed')
    if (has('quiz-item') || has('figure')) return box(el, ctx, 'CFD2D8', 'F8F9FA', 'all')
    if (has('node')) {
      const color = named(el) || GRAY
      return box(el, ctx, color, tint(color, 0.12), 'all')
    }
    if (tag === 'DETAILS') return box(el, ctx, NAMED.green, 'F5FAF3', 'left')
    if (has('divider')) {
      const made = children(el, { ...ctx, align: 'center' })
      return made.length ? made : [{ t: 'rule' }]
    }
    return children(el, ctx)
  }

  return doc.body ? children(doc.body, { format: {} }) : []
}

// ---------- Vérification côté main ----------
const MAX_BLOCKS = 20_000
const MAX_TEXT = 4_000_000
const MAX_PICTURES = 500
const MAX_PICTURE_DATA = 80 * 1024 * 1024
const HEX = /^[0-9A-F]{6}$/

/** Modèle reçu de l'interface : formes et tailles revérifiées ; null s'il n'est pas lisible. */
export function sanitizeDocxModel(raw: unknown): DocxModel | null {
  if (!raw || typeof raw !== 'object') return null
  const input = raw as Record<string, unknown>
  if (!Array.isArray(input.blocks) || !Array.isArray(input.pictures)) return null
  let count = 0
  let text = 0
  let data = 0
  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  const hex = (v: unknown): string => (typeof v === 'string' && HEX.test(v) ? v : '')
  const int = (v: unknown, min: number, max: number): number | undefined =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.round(Math.max(min, Math.min(max, v)))
      : undefined

  const pictures: DocxPicture[] = []
  for (const p of input.pictures.slice(0, MAX_PICTURES)) {
    const s = obj(p)
    const src = typeof s.data === 'string' ? s.data : ''
    const ok = /^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(src)
    data += src.length
    // Indices gardés : une image refusée reste à sa place, vide
    pictures.push({
      data: ok && data <= MAX_PICTURE_DATA ? src : '',
      w: int(s.w, 1, 4000) ?? 1,
      h: int(s.h, 1, 4000) ?? 1,
      alt: typeof s.alt === 'string' ? s.alt.slice(0, 200) : '',
      ...(int(s.drop, 0, 200) ? { drop: int(s.drop, 0, 200) } : {})
    })
  }

  // Caractères interdits en XML : le fichier ne s'ouvrirait pas
  const clean = (v: string): string =>
    // eslint-disable-next-line no-control-regex
    v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')

  const run = (r: unknown): DocxRun[] => {
    const s = obj(r)
    if (s.break === true) return [{ break: true }]
    if (typeof s.picture === 'number') {
      const i = s.picture
      return Number.isInteger(i) && pictures[i] && pictures[i].data ? [{ picture: i }] : []
    }
    if (typeof s.text !== 'string') return []
    const value = clean(s.text)
    text += value.length
    if (!value || text > MAX_TEXT) return []
    const out: DocxRun = { text: value }
    for (const k of ['bold', 'italics', 'underline', 'strike', 'code', 'sub', 'sup'] as const) {
      if (s[k] === true) out[k] = true
    }
    if (hex(s.color)) out.color = hex(s.color)
    if (hex(s.fill)) out.fill = hex(s.fill)
    const size = int(s.size, 8, 200)
    if (size) out.size = size
    if (typeof s.link === 'string' && /^(https?:|mailto:)[^\s"<>]+$/i.test(s.link)) {
      out.link = s.link.slice(0, 2000)
    }
    return [out]
  }
  const runs = (v: unknown): DocxRun[] => arr(v).flatMap(run)
  const STYLES = ['h1', 'h2', 'h3', 'h4', 'quote', 'caption', 'label']
  const ALIGNS = ['left', 'center', 'right', 'both']

  const block = (b: unknown, depth: number): DocxBlock[] => {
    if (++count > MAX_BLOCKS || depth > 12) return []
    const s = obj(b)
    if (s.t === 'rule') return [{ t: 'rule' }]
    if (s.t === 'code') return [{ t: 'code', lines: arr(s.lines).map(runs) }]
    if (s.t === 'box') {
      const kind = s.kind === 'all' || s.kind === 'dashed' ? s.kind : 'left'
      const blocks = arr(s.blocks).flatMap((c) => block(c, depth + 1))
      return [
        { t: 'box', border: hex(s.border) || GRAY, fill: hex(s.fill) || 'F4F5F7', kind, blocks }
      ]
    }
    if (s.t === 'table') {
      const rows = arr(s.rows)
        .map((r) =>
          arr(r)
            .slice(0, 60)
            .map((c) => {
              const v = obj(c)
              const cell: DocxCell = { blocks: arr(v.blocks).flatMap((x) => block(x, depth + 1)) }
              if (v.header === true) cell.header = true
              if (hex(v.fill)) cell.fill = hex(v.fill)
              if (hex(v.border)) cell.border = hex(v.border)
              const cols = int(v.colspan, 1, 50)
              const lines = int(v.rowspan, 1, 200)
              if (cols && cols > 1) cell.colspan = cols
              if (lines && lines > 1) cell.rowspan = lines
              return cell
            })
        )
        .filter((r) => r.length)
      return rows.length ? [{ t: 'table', grid: s.grid === true, rows }] : []
    }
    if (s.t === 'p') {
      const p: DocxParagraph = { t: 'p', runs: runs(s.runs) }
      if (STYLES.includes(s.style as string)) p.style = s.style as DocxStyle
      if (ALIGNS.includes(s.align as string)) p.align = s.align as DocxAlign
      const l = obj(s.list)
      if (typeof l.id === 'number') {
        p.list = {
          id: int(l.id, 0, 1_000_000) ?? 0,
          ordered: l.ordered === true,
          level: int(l.level, 0, 8) ?? 0
        }
      }
      return [p]
    }
    return []
  }
  return { blocks: input.blocks.flatMap((b) => block(b, 0)), pictures }
}
