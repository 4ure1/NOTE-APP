/**
 * Blocs d'une note déjà écrite (cartes, tableaux, canvas, code…), pour en réutiliser une copie depuis la
 * barre d'insertion. La note d'origine n'est jamais modifiée.
 */
import { computePosixRelativePath, getDirname, resolvePosixPath } from './linkUpdater'

export interface NoteBlock {
  /** Sorte affichée : « Tableau », « Carte »… */
  kind: string
  label: string
  html: string
}

// Sorte et sélecteur, du plus précis au plus général
const KINDS: Array<[string, string]> = [
  ['Canvas', '.canvas'],
  ['Cartes', '.nodes'],
  ['Colonnes', '.duo'],
  ['Carte', '.step, .node'],
  ['Encadré', '.note, .result'],
  ['Question', '.quiz-item'],
  ['Tableau', 'table'],
  ['Code', 'pre'],
  ['Repliable', 'details'],
  ['Figure', 'figure, .figure'],
  ['Citation', 'blockquote'],
  ['Liste', 'ul, ol'],
  ['Image', 'p > img, p > svg.ico, img']
]
const ALL = KINDS.map((k) => k[1]).join(', ')
const ACTIVE = 'script, style, link, meta, iframe, object, embed, base, noscript, form, template'
const MAX_BLOCKS = 200

function isLocal(url: string): boolean {
  return !!url && !/^([a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(url)
}

/** Lien relatif d'une note, recalculé pour une note rangée ailleurs. */
export function rebaseHref(href: string, fromNote: string, toNote: string): string {
  if (!isLocal(href)) return href
  const cut = href.search(/[?#]/)
  const path = cut === -1 ? href : href.slice(0, cut)
  const suffix = cut === -1 ? '' : href.slice(cut)
  let decoded = path
  try {
    decoded = decodeURIComponent(path)
  } catch (err) {
    console.debug('[Blocs de note] Lien non décodable', err)
  }
  const target = resolvePosixPath(getDirname(fromNote), decoded)
  return encodeURI(computePosixRelativePath(getDirname(toNote), target)) + suffix
}

/** Copie d'un bloc sans rien d'actif (scripts, cadres, gestionnaires) ni identifiant en double. */
function cleanCopy(block: Element, fromNote: string, toNote: string): string {
  const copy = block.cloneNode(true) as Element
  copy.querySelectorAll(ACTIVE).forEach((el) => el.remove())
  for (const el of [copy, ...Array.from(copy.querySelectorAll('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase()
      const value = attr.value.trim().toLowerCase().replace(/\s/g, '')
      if (
        name.startsWith('on') ||
        name === 'id' ||
        name === 'contenteditable' ||
        name === 'srcdoc'
      ) {
        el.removeAttribute(attr.name)
      } else if (name === 'href' || name === 'src' || name === 'xlink:href') {
        if (value.startsWith('javascript:') || value.startsWith('vbscript:')) {
          el.removeAttribute(attr.name)
        } else {
          el.setAttribute(attr.name, rebaseHref(attr.value, fromNote, toNote))
        }
      }
    }
  }
  return copy.outerHTML
}

function labelOf(block: Element): string {
  const title = block.querySelector(
    '.label, .node-title, .q-title, summary, caption, th, h2, h3, h4'
  )
  const text = ((title && title.textContent) || block.textContent || '').replace(/\s+/g, ' ').trim()
  if (text) return text.length > 60 ? text.slice(0, 59) + '…' : text
  const image = block.matches('img, svg') ? block : block.querySelector('img, svg')
  return image?.getAttribute('alt') || image?.getAttribute('aria-label') || 'Sans texte'
}

/** Blocs d'une note (document analysé, inerte), dans l'ordre ; un bloc contenu dans un autre n'est pas répété. */
export function extractNoteBlocks(doc: Document, fromNote: string, toNote: string): NoteBlock[] {
  const blocks: NoteBlock[] = []
  let last: Element | null = null
  for (const el of Array.from(doc.body ? doc.body.querySelectorAll(ALL) : [])) {
    if (blocks.length >= MAX_BLOCKS) break
    if ((last && last.contains(el)) || el.closest('.nf-credit')) continue
    const kind = KINDS.find(([, selector]) => el.matches(selector))
    if (!kind) continue
    last = el
    // Ligne vide d'une liste ou d'un tableau sans rien : sans intérêt
    const empty = !(el.textContent || '').trim() && !el.matches('img, svg, .canvas')
    if (empty && !el.querySelector('img, svg')) continue
    blocks.push({ kind: kind[0], label: labelOf(el), html: cleanCopy(el, fromNote, toNote) })
  }
  return blocks
}

/** Lien vers une note ou un PDF, à insérer dans une autre note. */
export function noteLinkHtml(target: string, fromNote: string): string {
  const href = encodeURI(computePosixRelativePath(getDirname(fromNote), target))
  const name = (target.split('/').pop() || target).replace(/\.[^.]+$/, '')
  const escape = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  return `<a href="${escape(href)}">${escape(name)}</a>`
}
