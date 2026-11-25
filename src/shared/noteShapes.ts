/**
 * Formes de la barre d'insertion : bibliothèque, « Mes formes » (enregistrées par coffre dans
 * .snippets/shapes.json) et HTML écrit dans la note. Une forme est une carte de canvas (.node.shape).
 */
import { createShapeKit } from './shapeKit'
import { ICON_COLORS, ICON_SIZES, NOTE_ICONS, noteIconSvg, type IconSize } from './noteIcons'

export interface ShapeModel {
  type: string
  label: string
  words: string
  w: number
  h: number
  /** Texte de départ ; « -- » sépare les compartiments d'une classe. */
  text: string
  color: string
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
  /** Dessin à main levée (type 'ink') : traits, dans une boîte de w × h. */
  paths?: InkStroke[]
  /** Icônes de la forme, par leur nom. */
  icons?: ShapeIcon[]
}

export interface ShapeIcon {
  label: string
  size: IconSize
  color: string
}

export interface InkStroke {
  d: string
  color: string
  width: string
  hl: boolean
}

export interface SavedShape extends ShapeStyle {
  id: string
  name: string
}

const model = (
  type: string,
  label: string,
  words: string,
  w: number,
  h: number,
  text = '',
  color = 'blue'
): ShapeModel => ({ type, label, words, w, h, text, color })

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
  },
  {
    label: 'UML',
    items: [
      model(
        'klass',
        'Classe',
        'objet attribut methode',
        180,
        130,
        'Classe\n--\n- attribut : type\n--\n+ méthode()'
      ),
      model('iface', 'Interface', 'objet methode', 180, 100, 'Interface\n--\n+ méthode()', 'teal'),
      model('actor', 'Acteur', 'utilisateur personne', 90, 112, 'Acteur', 'green'),
      model('ellipse', 'Cas d’utilisation', 'use case', 160, 70, 'Cas d’utilisation'),
      model('pack', 'Paquet', 'package dossier', 180, 110, 'Paquet', 'orange'),
      model('comp', 'Composant', 'module', 170, 70, 'Composant'),
      model('memo', 'Note', 'commentaire', 150, 76, 'Note', 'yellow'),
      model('life', 'Ligne de vie', 'sequence objet message', 130, 280, 'objet : Classe'),
      model('start', 'État initial', 'depart activite', 26, 26, '', ''),
      model('end', 'État final', 'fin activite', 30, 30, '', '')
    ]
  }
]

const COLORS = ['', 'red', 'orange', 'yellow', 'green', 'purple', 'teal', 'blue', 'brown']
export const SHAPE_MODS = ['shm-hollow', 'shm-dashed', 'shm-w1', 'shm-w3', 'shm-w5']
export const MAX_SAVED_SHAPES = 200
const MAX_TEXT = 1000
const MAX_STROKES = 200
const MAX_ICONS = 12
const MAX_INK = 60_000
const INK_COLORS: Record<string, string> = {
  '': '#e6e4df',
  blue: '#4fc1ff',
  green: '#57ab5a',
  yellow: '#d4b13a',
  orange: '#e0823d',
  red: '#ef4444',
  purple: '#a371f7'
}
const INK_WIDTHS = ['', 'iw2', 'iw6']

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

function iconHtml(icon: ShapeIcon): string {
  const found = NOTE_ICONS.find((i) => i.label === icon.label)
  return found ? noteIconSvg(found.id, icon.size, icon.color) : ''
}

/** Carte d'une forme, sans place (posée par l'aperçu) ou à left / top. */
export function shapeNodeHtml(shape: ShapeStyle, left: number, top: number): string {
  const classes = ['node', 'shape', 'sh-' + shape.type]
  if (shape.color) classes.push(shape.color)
  classes.push(...shape.mods)
  const paragraphs = (text: string): string[] =>
    text.split('\n').map((l) => `<p>${l.trim() ? escapeText(l) : '<br>'}</p>`)
  const icons = (shape.icons ?? []).map((i) => iconHtml(i)).join('')
  let lines = paragraphs(shape.text)
  // Icônes au-dessus du texte ; seules si la forme n'en a pas
  if (icons) lines = [`<p>${icons}</p>`, ...(shape.text.trim() ? lines : [])]
  const count = kit.sections(shape.type)
  if (count) {
    // Classe : titre puis compartiments
    const parts = shape.text.split(/\n?--\n?/)
    const title = (parts[0] || '').replace(/\n/g, ' ').trim()
    const before = icons ? icons + ' ' : ''
    lines = [`<div class="node-title">${before}${title ? escapeText(title) : '<br>'}</div>`]
    for (let i = 1; i <= count; i++) {
      lines.push(`<div class="uml-sec">${paragraphs(parts[i] || '').join('')}</div>`)
    }
  }
  const outline = shape.paths?.length
    ? shape.paths
        .map((p) => {
          const cls = ['ink', p.color, p.hl ? 'ihl' : p.width].filter(Boolean).join(' ')
          return `<path class="${cls}" d="${p.d}"></path>`
        })
        .join('')
    : `<path d="${kit.path(shape.type, shape.w, shape.h)}"></path>`
  return (
    `<div class="${classes.join(' ')}" data-node="1" ` +
    `style="left: ${left}px; top: ${top}px; width: ${shape.w}px; min-height: ${shape.h}px;">\n` +
    `    <svg class="shape-bg" preserveAspectRatio="none" viewBox="0 0 ${shape.w} ${shape.h}">` +
    `${outline}</svg>\n` +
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
  return { type: m.type, w: m.w, h: m.h, color: m.color, mods: [], text: m.text }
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
  const paths = s.type === 'ink' ? sanitizeStrokes(s.paths) : undefined
  if (s.type === 'ink' && !paths?.length) return null
  const icons = (Array.isArray(s.icons) ? s.icons : []).slice(0, MAX_ICONS).flatMap((raw) => {
    const i = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const known = NOTE_ICONS.find((n) => n.label === i.label)
    if (!known) return []
    const iconSize = ICON_SIZES.find((z) => z.id === i.size)?.id ?? ''
    const color = ICON_COLORS.find((c) => c.id === i.color)?.id ?? ''
    return [{ label: known.label, size: iconSize, color }]
  })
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
    text,
    ...(paths ? { paths } : {}),
    ...(icons.length ? { icons } : {})
  }
}

/** Traits reçus : des nombres et les lettres M, L, Q seulement ; couleurs et épaisseurs connues. */
function sanitizeStrokes(raw: unknown): InkStroke[] {
  if (!Array.isArray(raw)) return []
  const out: InkStroke[] = []
  let total = 0
  for (const item of raw.slice(0, MAX_STROKES)) {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    if (typeof p.d !== 'string' || !/^M [-0-9. MLQ]+$/.test(p.d)) continue
    total += p.d.length
    if (total > MAX_INK) break
    out.push({
      d: p.d,
      color: typeof p.color === 'string' && Object.hasOwn(INK_COLORS, p.color) ? p.color : '',
      width: typeof p.width === 'string' && INK_WIDTHS.includes(p.width) ? p.width : '',
      hl: p.hl === true
    })
  }
  return out
}

function labelOfType(type: string): string {
  for (const g of SHAPE_GROUPS) for (const i of g.items) if (i.type === type) return i.label
  return type === 'ink' ? 'Dessin' : 'Forme'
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
export function shapePicture(shape: Pick<ShapeStyle, 'type' | 'w' | 'h' | 'paths'>): string {
  const k = Math.min(30 / shape.w, 24 / shape.h)
  const w = shape.w * k
  const h = shape.h * k
  // Compartiments d'une classe : écrits par le thème, dessinés ici pour la vignette
  const count = kit.sections(shape.type)
  let lines = ''
  for (let i = 0; i < count; i++) {
    const y = Math.round(shape.h * (0.3 + (0.36 * i * 2) / Math.max(1, count)))
    lines += ` M 0 ${y} H ${shape.w}`
  }
  const place =
    `<g transform="translate(${((34 - w) / 2).toFixed(2)} ${((28 - h) / 2).toFixed(2)}) ` +
    `scale(${k.toFixed(4)})">`
  if (shape.paths?.length) {
    const strokes = shape.paths.map(
      (p) =>
        `<path d="${p.d}" stroke="${INK_COLORS[p.color]}"` +
        (p.hl ? ' stroke-opacity="0.4" stroke-width="4"' : '') +
        ' vector-effect="non-scaling-stroke"/>'
    )
    return place + strokes.join('') + '</g>'
  }
  // Les détails de taille fixe (arrondis, barres) sont tracés en grand puis réduits
  return (
    place +
    `<path d="${kit.path(shape.type, shape.w, shape.h)}${lines}" ` +
    `vector-effect="non-scaling-stroke"/></g>`
  )
}
