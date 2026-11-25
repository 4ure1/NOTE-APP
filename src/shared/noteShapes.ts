/**
 * Formes de la barre d'insertion : bibliothèque, « Mes formes » (enregistrées par coffre dans
 * .snippets/shapes.json) et HTML écrit dans la note. Une forme est une carte de canvas (.node.shape).
 */
import { createShapeKit } from './shapeKit'

export interface ShapeModel {
  type: string
  label: string
  words: string
  w: number
  h: number
}

export interface ShapeStyle {
  type: string
  w: number
  h: number
  /** Couleur d'une carte ('' = gris). */
  color: string
  /** Réglages : shm-hollow, shm-dashed, shm-w1… */
  mods: string[]
  text: string
}

export interface SavedShape extends ShapeStyle {
  id: string
  name: string
}

const model = (type: string, label: string, words: string, w: number, h: number): ShapeModel => ({
  type,
  label,
  words,
  w,
  h
})

export const SHAPE_GROUPS: Array<{ label: string; items: ShapeModel[] }> = [
  {
    label: 'De base',
    items: [
      model('rect', 'Rectangle', 'carre boite', 140, 70),
      model('round', 'Rectangle arrondi', 'carre boite', 140, 70),
      model('ellipse', 'Ellipse', 'cercle rond ovale', 140, 80),
      model('tri', 'Triangle', '', 120, 100),
      model('diamond', 'Losange', '', 140, 94),
      model('hexa', 'Hexagone', '', 140, 80),
      model('star', 'Étoile', 'favori', 110, 104),
      model('arrow', 'Flèche pleine', 'direction', 140, 70),
      model('bubble', 'Bulle', 'dialogue parole', 150, 94),
      model('cloud', 'Nuage', 'internet cloud', 150, 100)
    ]
  },
  {
    label: 'Organigramme',
    items: [
      model('pill', 'Début / fin', 'depart arret', 140, 48),
      model('rect', 'Action', 'traitement etape', 150, 60),
      model('diamond', 'Condition', 'test si', 160, 100),
      model('para', 'Entrée / sortie', 'lire afficher', 160, 60),
      model('db', 'Base de données', 'bdd stockage cylindre', 110, 100),
      model('docu', 'Document', 'fichier', 140, 84),
      model('sub', 'Sous-programme', 'fonction procedure', 160, 60)
    ]
  }
]

const COLORS = ['', 'red', 'orange', 'yellow', 'green', 'purple', 'teal', 'blue', 'brown']
export const SHAPE_MODS = ['shm-hollow', 'shm-dashed', 'shm-w1', 'shm-w3', 'shm-w5']
export const MAX_SAVED_SHAPES = 200
const MAX_TEXT = 400

const kit = createShapeKit()

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

export function searchShapes(query: string): Array<{ label: string; items: ShapeModel[] }> {
  const q = plain(query.trim())
  if (!q) return SHAPE_GROUPS
  return SHAPE_GROUPS.map((g) => ({
    label: g.label,
    items: g.items.filter((i) => plain([i.label, i.words, g.label].join(' ')).includes(q))
  })).filter((g) => g.items.length)
}

export function searchSavedShapes(shapes: SavedShape[], query: string): SavedShape[] {
  const q = plain(query.trim())
  return q ? shapes.filter((s) => plain(s.name + ' ' + s.text).includes(q)) : shapes
}

const escapeText = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Carte d'une forme, sans place (posée par l'aperçu) ou à left / top. */
export function shapeNodeHtml(shape: ShapeStyle, left: number, top: number): string {
  const classes = ['node', 'shape', 'sh-' + shape.type]
  if (shape.color) classes.push(shape.color)
  classes.push(...shape.mods)
  const lines = shape.text.split('\n').map((l) => `<p>${l.trim() ? escapeText(l) : '<br>'}</p>`)
  return (
    `<div class="${classes.join(' ')}" data-node="1" ` +
    `style="left: ${left}px; top: ${top}px; width: ${shape.w}px; min-height: ${shape.h}px;">\n` +
    `    <svg class="shape-bg" preserveAspectRatio="none" viewBox="0 0 ${shape.w} ${shape.h}">` +
    `<path d="${kit.path(shape.type, shape.w, shape.h)}"></path></svg>\n` +
    `    ${lines.join('\n    ')}\n  </div>`
  )
}

/** Forme dans un nouveau canvas. */
export function shapeCanvasHtml(shape: ShapeStyle): string {
  const height = Math.max(340, Math.round(shape.h) + 120)
  return (
    `<div class="canvas" style="height: ${height}px;">\n` +
    `  <svg class="canvas-links"></svg>\n` +
    `  ${shapeNodeHtml(shape, 60, 60)}\n</div>`
  )
}

export function styleOfModel(m: ShapeModel): ShapeStyle {
  return { type: m.type, w: m.w, h: m.h, color: 'blue', mods: [], text: '' }
}

function size(value: unknown): number | null {
  return typeof value === 'number' && isFinite(value)
    ? Math.round(Math.max(20, Math.min(1200, value)))
    : null
}

/** Forme reçue de l'aperçu ou lue dans le fichier ; null si elle n'a pas la forme attendue. */
export function sanitizeShape(raw: unknown): SavedShape | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const w = size(s.w)
  const h = size(s.h)
  if (typeof s.type !== 'string' || !kit.has(s.type) || w === null || h === null) return null
  const text = typeof s.text === 'string' ? s.text.slice(0, MAX_TEXT) : ''
  const name = (typeof s.name === 'string' ? s.name : '').replace(/\s+/g, ' ').trim().slice(0, 60)
  const id = typeof s.id === 'string' && /^[\w-]{1,40}$/.test(s.id) ? s.id : ''
  const mods = Array.isArray(s.mods)
    ? SHAPE_MODS.filter((m) => (s.mods as unknown[]).includes(m))
    : []
  return {
    id,
    name: name || labelOfType(s.type),
    type: s.type,
    w,
    h,
    color: typeof s.color === 'string' && COLORS.includes(s.color) ? s.color : '',
    mods,
    text
  }
}

function labelOfType(type: string): string {
  for (const g of SHAPE_GROUPS) for (const i of g.items) if (i.type === type) return i.label
  return 'Forme'
}

/** Liste valide, identifiants uniques. */
export function sanitizeShapes(raw: unknown): SavedShape[] {
  if (!Array.isArray(raw)) return []
  const out: SavedShape[] = []
  const ids = new Set<string>()
  for (const item of raw) {
    if (out.length >= MAX_SAVED_SHAPES) break
    const shape = sanitizeShape(item)
    if (!shape || !shape.id || ids.has(shape.id)) continue
    ids.add(shape.id)
    out.push(shape)
  }
  return out
}

/** Vignette (contenu d'un <svg viewBox="0 0 34 28">). */
export function shapePicture(shape: Pick<ShapeStyle, 'type' | 'w' | 'h'>): string {
  const k = Math.min(30 / shape.w, 24 / shape.h)
  const w = shape.w * k
  const h = shape.h * k
  // Les détails de taille fixe (arrondis, barres) sont tracés en grand puis réduits
  return (
    `<g transform="translate(${((34 - w) / 2).toFixed(2)} ${((28 - h) / 2).toFixed(2)}) ` +
    `scale(${k.toFixed(4)})"><path d="${kit.path(shape.type, shape.w, shape.h)}" ` +
    `vector-effect="non-scaling-stroke"/></g>`
  )
}
