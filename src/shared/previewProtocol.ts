/**
 * Messages entre l'app et ses iframes d'aperçu (chantier 3b-2) : liste fermée, chaque message est relu et
 * reconstruit champ par champ. Un type inconnu, un champ du mauvais type ou une valeur hors bornes : refusé.
 *
 * Le JavaScript d'une note tourne dans la même iframe que le script de l'aperçu : il peut envoyer n'importe
 * lequel de ces messages. Ce filtre n'en fait pas un message sûr ; il garantit seulement que l'app ne reçoit
 * que des formes connues (la provenance, `event.source`, est vérifiée par `utils/previewMessages.ts`).
 */

/** Aperçu → app. */
export type PreviewMessage =
  | { type: 'PREVIEW_DOC_MUTATED'; html: string }
  | { type: 'HTML_SCROLL_UPDATE'; scrollY: number; ratio: number }
  | { type: 'HTML_EXIT_FULLSCREEN'; scrollY?: number; ratio?: number }
  | { type: 'HTML_TOGGLE_FULLSCREEN'; scrollY?: number; ratio?: number }
  | { type: 'SYNC_SCROLL_FROM_PREVIEW'; line: number; isAtTop: boolean; isAtBottom: boolean }
  | { type: 'OUTLINE_ACTIVE_HEADING'; id: string | null; line: number | null }
  | { type: 'OPEN_EXTERNAL_URL'; href: string }
  | { type: 'OPEN_PDF_PAGE'; href: string }
  | { type: 'REQUEST_ZOOM_CHANGE'; zoomChange: number }
  | { type: 'NF_SHORTCUT'; actionId: string }
  | { type: 'NF_BUSY'; busy: boolean }
  | { type: 'NF_SAVE_SHAPE'; shape: Record<string, unknown> }
  | { type: 'NF_CODE_HIGHLIGHT'; blocks: unknown[] }
  | { type: 'NF_RENDER_MATH'; id: string; tex: string; display: boolean }
  | { type: 'NF_OPEN_CHART'; rawData?: string; tableHtml?: string; chartSpec?: string; editId?: string }
  | { type: 'NF_RESIZE_CHART'; chartSpec: string; editId: string; width: number; height: number }
  | { type: 'NF_UPDATE_CHART'; chartSpec: string; editId: string }
  /** Suggestion en ligne : texte avant et après le curseur (src/shared/previewSuggest.ts). */
  | { type: 'NF_INLINE_REQUEST'; id: string; prefix: string; suffix: string }

export type PreviewMessageType = PreviewMessage['type']

export const PREVIEW_MESSAGE_TYPES: readonly PreviewMessageType[] = [
  'PREVIEW_DOC_MUTATED',
  'HTML_SCROLL_UPDATE',
  'HTML_EXIT_FULLSCREEN',
  'HTML_TOGGLE_FULLSCREEN',
  'SYNC_SCROLL_FROM_PREVIEW',
  'OUTLINE_ACTIVE_HEADING',
  'OPEN_EXTERNAL_URL',
  'OPEN_PDF_PAGE',
  'REQUEST_ZOOM_CHANGE',
  'NF_SHORTCUT',
  'NF_BUSY',
  'NF_SAVE_SHAPE',
  'NF_CODE_HIGHLIGHT',
  'NF_RENDER_MATH',
  'NF_OPEN_CHART',
  'NF_RESIZE_CHART',
  'NF_UPDATE_CHART',
  'NF_INLINE_REQUEST'
]

const MAX_HREF = 8192
const MAX_ID = 2000
const MAX_ACTION = 100
const MAX_LINE = 10_000_000
const MAX_SCROLL = 100_000_000
const MAX_BLOCKS = 1000

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k)

function field(data: object, key: string): unknown {
  return own(data, key) ? (data as Record<string, unknown>)[key] : undefined
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isLine = (v: unknown): v is number =>
  isNumber(v) && Number.isInteger(v) && v >= 0 && v <= MAX_LINE

/** Position de défilement : bornée plutôt que refusée (un léger débordement arrive au zoom). */
function scrollOf(data: object): { scrollY: number; ratio: number } | null {
  const y = field(data, 'scrollY')
  const r = field(data, 'ratio')
  if (!isNumber(y) || !isNumber(r)) return null
  return { scrollY: Math.min(Math.max(y, 0), MAX_SCROLL), ratio: Math.min(Math.max(r, 0), 1) }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/** Message d'un aperçu relu ; null s'il n'a pas une forme connue. */
export function readPreviewMessage(data: unknown): PreviewMessage | null {
  if (!isPlainObject(data)) return null
  const type = field(data, 'type')
  switch (type) {
    case 'PREVIEW_DOC_MUTATED': {
      // Pas de limite de taille : refuser ferait perdre la saisie d'une note lourde (images en data:)
      const html = field(data, 'html')
      return typeof html === 'string' && html ? { type, html } : null
    }
    case 'HTML_SCROLL_UPDATE': {
      const scroll = scrollOf(data)
      return scroll ? { type, ...scroll } : null
    }
    case 'HTML_EXIT_FULLSCREEN':
    case 'HTML_TOGGLE_FULLSCREEN': {
      // Sans position (Échap dans Monaco) : l'app relève elle-même la dernière connue
      if (field(data, 'scrollY') === undefined && field(data, 'ratio') === undefined)
        return { type }
      const scroll = scrollOf(data)
      return scroll ? { type, ...scroll } : null
    }
    case 'SYNC_SCROLL_FROM_PREVIEW': {
      const line = field(data, 'line')
      const top = field(data, 'isAtTop')
      const bottom = field(data, 'isAtBottom')
      if (!isLine(line)) return null
      if (top !== undefined && typeof top !== 'boolean') return null
      if (bottom !== undefined && typeof bottom !== 'boolean') return null
      return { type, line, isAtTop: top === true, isAtBottom: bottom === true }
    }
    case 'OUTLINE_ACTIVE_HEADING': {
      const id = field(data, 'id')
      const line = field(data, 'line')
      const okId = id === null || id === undefined || (isText(id, MAX_ID) && id !== '')
      const okLine = line === null || line === undefined || (isLine(line) && line > 0)
      if (!okId || !okLine || (!id && !line)) return null
      return { type, id: (id as string) || null, line: (line as number) || null }
    }
    case 'OPEN_EXTERNAL_URL': {
      const href = field(data, 'href')
      if (!isText(href, MAX_HREF)) return null
      const clean = href.trim()
      return /^https?:\/\//i.test(clean) ? { type, href: clean } : null
    }
    case 'OPEN_PDF_PAGE': {
      const href = field(data, 'href')
      return isText(href, MAX_HREF) && href.trim() ? { type, href } : null
    }
    case 'REQUEST_ZOOM_CHANGE': {
      const change = field(data, 'zoomChange')
      if (!isNumber(change) || change === 0) return null
      return { type, zoomChange: Math.min(Math.max(Math.round(change), -10), 10) }
    }
    case 'NF_SHORTCUT': {
      const actionId = field(data, 'actionId')
      return isText(actionId, MAX_ACTION) && /^[a-z0-9-]+$/.test(actionId)
        ? { type, actionId }
        : null
    }
    case 'NF_BUSY': {
      const busy = field(data, 'busy')
      return typeof busy === 'boolean' ? { type, busy } : null
    }
    case 'NF_SAVE_SHAPE': {
      // Forme revalidée ensuite par sanitizeShape (app) puis par le main
      const shape = field(data, 'shape')
      return isPlainObject(shape) ? { type, shape } : null
    }
    case 'NF_CODE_HIGHLIGHT': {
      // Blocs relus un par un par answerCodeRequest
      const blocks = field(data, 'blocks')
      return Array.isArray(blocks) && blocks.length <= MAX_BLOCKS ? { type, blocks } : null
    }
    case 'NF_RENDER_MATH': {
      const id = field(data, 'id')
      const tex = field(data, 'tex')
      const display = field(data, 'display')
      if (!isText(id, 100) || !id || !isText(tex, 8000) || typeof display !== 'boolean') return null
      return { type, id, tex, display }
    }
    case 'NF_OPEN_CHART': {
      const rawData = field(data, 'rawData')
      const tableHtml = field(data, 'tableHtml')
      const chartSpec = field(data, 'chartSpec')
      const editId = field(data, 'editId')
      if (rawData !== undefined && !isText(rawData, 50000)) return null
      if (tableHtml !== undefined && !isText(tableHtml, 200000)) return null
      if (chartSpec !== undefined && !isText(chartSpec, 50000)) return null
      if (editId !== undefined && !isText(editId, 100)) return null
      return {
        type,
        ...(rawData !== undefined ? { rawData } : {}),
        ...(tableHtml !== undefined ? { tableHtml } : {}),
        ...(chartSpec !== undefined ? { chartSpec } : {}),
        ...(editId !== undefined ? { editId } : {})
      }
    }
    case 'NF_RESIZE_CHART': {
      const chartSpec = field(data, 'chartSpec')
      const editId = field(data, 'editId')
      const width = field(data, 'width')
      const height = field(data, 'height')
      if (
        !isText(chartSpec, 50000) ||
        !isText(editId, 100) ||
        typeof width !== 'number' ||
        !Number.isFinite(width) ||
        typeof height !== 'number' ||
        !Number.isFinite(height)
      ) {
        return null
      }
      return { type, chartSpec, editId, width, height }
    }
    case 'NF_UPDATE_CHART': {
      const chartSpec = field(data, 'chartSpec')
      const editId = field(data, 'editId')
      if (!isText(chartSpec, 50000) || !isText(editId, 100)) return null
      return { type, chartSpec, editId }
    }
    case 'NF_INLINE_REQUEST': {
      const id = field(data, 'id')
      const prefix = field(data, 'prefix')
      const suffix = field(data, 'suffix')
      if (!isText(id, 100) || !id || !isText(prefix, 4000) || !isText(suffix, 2000)) return null
      return { type, id, prefix, suffix }
    }
    default:
      return null
  }
}

/** Type annoncé par un message, s'il fait partie du protocole (pour journaliser un refus). */
export function claimedPreviewType(data: unknown): PreviewMessageType | null {
  if (!data || typeof data !== 'object') return null
  const type = (data as { type?: unknown }).type
  return typeof type === 'string' && (PREVIEW_MESSAGE_TYPES as readonly string[]).includes(type)
    ? (type as PreviewMessageType)
    : null
}

/** App → aperçu. */
export type AppMessage =
  | { type: 'SET_SCROLL'; scrollY?: number; ratio?: number; preferRatio?: boolean }
  | { type: 'SYNC_SCROLL_FROM_CODE'; line: number; isAtTop: boolean; isAtBottom: boolean }
  | { type: 'SCROLL_TO_HEADING'; id?: string; line?: number; text?: string }
  | { type: 'SET_HTML_ZOOM'; zoom: number }
  | { type: 'SET_PREVIEW_THEME'; css: string }
  | { type: 'SET_SHORTCUTS'; combos: unknown[] }
  | { type: 'UPDATE_PREVIEW_SNIPPETS'; snippets: unknown[] }
  | { type: 'NF_INSERT'; item: unknown }
  | {
      type: 'NF_INSERT_DRAG'
      phase: 'move' | 'leave' | 'drop'
      x: number
      y: number
      item: unknown
    }
  | { type: 'NF_DRAW' }
  | { type: 'NF_SHAPE_SAVED'; done: boolean }
  | { type: 'NF_CODE_TOKENS'; blocks: unknown[] }
  | { type: 'NF_OPEN_MATH' }
  | { type: 'NF_MATH_SVG'; id: string; svg: string }
  | { type: 'NF_INSERT_CHART'; html: string; editId?: string }
  /** Nouveau contenu du <body> après une frappe dans le code : mis à jour sur place, sans recharger. */
  | { type: 'NF_SYNC_BODY'; html: string }
  /** Réponse à NF_INLINE_REQUEST : la suite proposée. */
  | { type: 'NF_INLINE_SUGGEST'; id: string; text: string }
  /** Ctrl+F tapé hors de l'aperçu (plein écran sans focus, aperçu seul) : ouvrir sa recherche. */
  | { type: 'NF_OPEN_FIND' }

/**
 * Côté aperçu : message de l'app relu, ou null. Fonction autonome (aucun import, aucune constante
 * externe) : sa source est injectée dans l'iframe (CodeWorkspace.tsx) via toString().
 */
export function readAppMessage(data: unknown): AppMessage | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const has = (k: string): boolean => Object.prototype.hasOwnProperty.call(data, k)
  const get = (k: string): unknown => (has(k) ? (data as Record<string, unknown>)[k] : undefined)
  const num = (v: unknown): boolean => typeof v === 'number' && isFinite(v)
  const optNum = (v: unknown): boolean => v === undefined || v === null || num(v)
  const optText = (v: unknown, max: number): boolean =>
    v === undefined || v === null || (typeof v === 'string' && v.length <= max)
  const bool = (v: unknown): boolean => v === true
  const type = get('type')
  if (type === 'SET_SCROLL') {
    const scrollY = get('scrollY')
    const ratio = get('ratio')
    if (!optNum(scrollY) || !optNum(ratio)) return null
    return {
      type,
      scrollY: num(scrollY) ? (scrollY as number) : 0,
      ratio: num(ratio) ? (ratio as number) : 0,
      preferRatio: bool(get('preferRatio'))
    }
  }
  if (type === 'SYNC_SCROLL_FROM_CODE') {
    const line = get('line')
    if (!num(line)) return null
    return {
      type,
      line: line as number,
      isAtTop: bool(get('isAtTop')),
      isAtBottom: bool(get('isAtBottom'))
    }
  }
  if (type === 'SCROLL_TO_HEADING') {
    const id = get('id')
    const line = get('line')
    const text = get('text')
    if (!optText(id, 2000) || !optNum(line) || !optText(text, 2000)) return null
    return {
      type,
      id: typeof id === 'string' ? id : undefined,
      line: num(line) ? (line as number) : undefined,
      text: typeof text === 'string' ? text : undefined
    }
  }
  if (type === 'SET_HTML_ZOOM') {
    const zoom = get('zoom')
    // Écrit dans une feuille de style : un nombre, rien d'autre
    if (!num(zoom) || (zoom as number) < 10 || (zoom as number) > 1000) return null
    return { type, zoom: zoom as number }
  }
  if (type === 'SET_PREVIEW_THEME') {
    const css = get('css')
    return typeof css === 'string' && css.length <= 500000 ? { type, css } : null
  }
  if (type === 'SET_SHORTCUTS') {
    const combos = get('combos')
    return Array.isArray(combos) && combos.length <= 500 ? { type, combos } : null
  }
  if (type === 'UPDATE_PREVIEW_SNIPPETS') {
    const snippets = get('snippets')
    return Array.isArray(snippets) ? { type, snippets } : null
  }
  if (type === 'NF_INSERT') {
    const item = get('item')
    return item && typeof item === 'object' ? { type, item } : null
  }
  if (type === 'NF_INSERT_DRAG') {
    const phase = get('phase')
    const item = get('item')
    const x = get('x')
    const y = get('y')
    if (phase !== 'move' && phase !== 'leave' && phase !== 'drop') return null
    if (!num(x) || !num(y) || !item || typeof item !== 'object') return null
    return { type, phase, x: x as number, y: y as number, item }
  }
  if (type === 'NF_DRAW') return { type }
  if (type === 'NF_SHAPE_SAVED') return { type, done: bool(get('done')) }
  if (type === 'NF_CODE_TOKENS') {
    const blocks = get('blocks')
    return Array.isArray(blocks) ? { type, blocks } : null
  }
  if (type === 'NF_OPEN_MATH') return { type }
  if (type === 'NF_OPEN_FIND') return { type }
  if (type === 'NF_MATH_SVG') {
    const id = get('id')
    const svg = get('svg')
    if (typeof id !== 'string' || !id || id.length > 100) return null
    if (typeof svg !== 'string' || svg.length > 500000) return null
    return { type, id, svg }
  }
  if (type === 'NF_INSERT_CHART') {
    const html = get('html')
    const editId = get('editId')
    if (typeof html !== 'string' || !html || html.length > 500000) return null
    if (editId !== undefined && (typeof editId !== 'string' || editId.length > 100)) return null
    return { type, html, ...(editId !== undefined ? { editId } : {}) }
  }
  if (type === 'NF_SYNC_BODY') {
    const html = get('html')
    // Une note entière (images en data: comprises) : même plafond que le texte d'une note lue
    if (typeof html !== 'string' || html.length > 50000000) return null
    return { type, html }
  }
  if (type === 'NF_INLINE_SUGGEST') {
    const id = get('id')
    const text = get('text')
    if (typeof id !== 'string' || !id || id.length > 100) return null
    if (typeof text !== 'string' || text.length > 4000) return null
    return { type, id, text }
  }
  return null
}
