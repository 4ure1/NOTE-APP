import { receivePreviewMessage } from './previewMessages'

/**
 * Un aperçu est occupé (dessin, traits sélectionnés, choix d'une icône) : Échap y sert d'abord. Échap arrive
 * aussi à l'app par le main, avant ou après l'aperçu : elle l'ignore pendant, et juste après.
 */
const AFTER_MS = 300
const TWICE_MS = 700

let busyFrame: unknown = null
let freeAt = -Infinity
let lastEscape = -Infinity

export function noteBusy(source: unknown, busy: boolean, now = Date.now()): void {
  if (busy) busyFrame = source
  else if (busyFrame === source) {
    busyFrame = null
    freeAt = now
  }
}

/**
 * true : l'aperçu garde cet Échap. Deux Échap rapprochés passent toujours : une note ne peut pas retenir
 * l'utilisateur en plein écran.
 */
export function previewKeepsEscape(now = Date.now()): boolean {
  if (!busyFrame && now - freeAt >= AFTER_MS) return false
  // Un même appui arrive par plusieurs chemins en quelques millisecondes
  const since = now - lastEscape
  if (since >= 60 && since < TWICE_MS && busyFrame) {
    busyFrame = null
    lastEscape = -Infinity
    return false
  }
  if (since >= 60) lastEscape = now
  return true
}

export function installPreviewBusy(win: Window): void {
  win.addEventListener('message', (event) => {
    const received = receivePreviewMessage(event, { win })
    if (received?.message.type === 'NF_BUSY' && received.frame) {
      noteBusy(event.source, received.message.busy)
    }
  })
}
