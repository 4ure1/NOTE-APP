import { useSyncExternalStore } from 'react'
import { MAX_SAVED_SHAPES, sanitizeShape, type SavedShape } from './noteShapes'
import { notifyApiError } from './apiError'
import { receivePreviewMessage } from './previewMessages'

/**
 * « Mes formes » : liste du coffre ouvert, partagée par les barres d'insertion. Une forme y arrive par le
 * bouton d'une forme sélectionnée dans un aperçu (message NF_SAVE_SHAPE, données revalidées ici et au main).
 */
let shapes: SavedShape[] = []
let loaded = false
const listeners = new Set<() => void>()

function set(next: SavedShape[]): void {
  shapes = next
  listeners.forEach((run) => run())
}

async function load(): Promise<void> {
  try {
    const res = await window.api.getNoteShapes()
    if (res.success) set(res.shapes)
    else throw new Error(res.error)
  } catch (err) {
    notifyApiError('Mes formes', err)
  }
}

function subscribe(run: () => void): () => void {
  listeners.add(run)
  if (!loaded) {
    loaded = true
    void load()
  }
  return () => listeners.delete(run)
}

export function useMyShapes(): SavedShape[] {
  return useSyncExternalStore(subscribe, () => shapes)
}

async function save(change: (list: SavedShape[]) => SavedShape[]): Promise<boolean> {
  try {
    // Liste relue : une autre fenêtre ou un fichier copié a pu la changer
    const current = await window.api.getNoteShapes()
    if (!current.success) throw new Error(current.error)
    const res = await window.api.saveNoteShapes(change(current.shapes))
    if (!res.success) throw new Error(res.error)
    loaded = true
    set(res.shapes)
    return true
  } catch (err) {
    notifyApiError('Mes formes', err)
    return false
  }
}

export async function removeMyShape(id: string): Promise<boolean> {
  return save((list) => list.filter((s) => s.id !== id))
}

export async function addMyShape(raw: unknown): Promise<boolean> {
  const shape = sanitizeShape({
    ...(raw && typeof raw === 'object' ? raw : {}),
    id: 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
  })
  if (!shape) return false
  let full = false
  const done = await save((list) => {
    full = list.length >= MAX_SAVED_SHAPES
    return full ? list : [...list, shape]
  })
  if (full) notifyApiError('Mes formes', new Error('La liste est pleine : retire une forme.'))
  return done && !full
}

/** Écoute le bouton « Ajouter à Mes formes » des aperçus de l'app. */
export function installShapeSaver(win: Window): void {
  let busy = false
  win.addEventListener('message', (event) => {
    const received = receivePreviewMessage(event, { win })
    if (received?.message.type !== 'NF_SAVE_SHAPE' || busy) return
    const frame = received.frame
    if (!frame) return
    busy = true
    void addMyShape(received.message.shape).then((done) => {
      busy = false
      frame.contentWindow?.postMessage({ type: 'NF_SHAPE_SAVED', done }, '*')
    })
  })
}
