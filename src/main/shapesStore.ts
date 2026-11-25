import fs from 'fs'
import path from 'path'
import { writeFileAtomic } from './atomicWrite'
import { sanitizeShapes, type SavedShape } from '../shared/noteShapes'

/** « Mes formes » d'un coffre : .snippets/shapes.json, { "shapes": [...] }. */
export const SHAPES_FILE_NAME = 'shapes.json'

function parse(raw: string): unknown[] | null {
  try {
    const data = JSON.parse(raw)
    const list = Array.isArray(data) ? data : data?.shapes
    return Array.isArray(list) ? list : null
  } catch (err) {
    console.error('[Formes] shapes.json illisible :', err)
    return null
  }
}

export function readShapes(snippetsDir: string): SavedShape[] {
  const file = path.join(snippetsDir, SHAPES_FILE_NAME)
  if (!fs.existsSync(file)) return []
  return sanitizeShapes(parse(fs.readFileSync(file, 'utf-8')) ?? [])
}

/** Écrit la liste ; un fichier illisible est mis de côté, jamais écrasé. */
export function writeShapes(snippetsDir: string, shapes: unknown, now = Date.now()): SavedShape[] {
  if (!Array.isArray(shapes)) throw new Error('Liste de formes invalide.')
  const list = sanitizeShapes(shapes)
  fs.mkdirSync(snippetsDir, { recursive: true })
  const file = path.join(snippetsDir, SHAPES_FILE_NAME)
  if (fs.existsSync(file) && parse(fs.readFileSync(file, 'utf-8')) === null) {
    fs.renameSync(file, path.join(snippetsDir, `shapes.corrupt-${now}.json`))
  }
  writeFileAtomic(file, JSON.stringify({ shapes: list }, null, 2) + '\n')
  return list
}
