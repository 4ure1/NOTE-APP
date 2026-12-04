import {
  claimedPreviewType,
  readPreviewMessage,
  type PreviewMessage,
  type PreviewMessageType
} from '../../../shared/previewProtocol'
import { PREVIEW_GESTURE_FIELD, PREVIEW_TOKEN_FIELD } from '../../../shared/previewSender'

/**
 * Réception des messages des iframes d'aperçu (chantier 3b-2) :
 * - seulement d'une iframe d'aperçu de cette fenêtre (attribut `data-nf-preview`, valeur = chemin de la note
 *   affichée) ;
 * - seulement avec un jeton émis par l'app pour un rendu (`issuePreviewToken`, posé par l'émetteur de
 *   l'aperçu, `src/shared/previewSender.ts`) : un `postMessage` écrit par le script d'une note n'en a pas ;
 * - seulement sous une forme du protocole (`src/shared/previewProtocol.ts`) ;
 * - et, pour ce qui agit hors de l'aperçu, juste après un vrai geste dans l'aperçu.
 * Les refus sont signalés dans la console et au main (journal, débit limité).
 */
export const PREVIEW_FRAME_ATTR = 'data-nf-preview'

/** Ces messages n'arrivent qu'à la suite d'un clic ou d'une touche dans l'aperçu. */
export const GESTURE_TYPES: ReadonlySet<PreviewMessageType> = new Set<PreviewMessageType>([
  'OPEN_EXTERNAL_URL',
  'OPEN_PDF_PAGE',
  'NF_SHORTCUT',
  'HTML_TOGGLE_FULLSCREEN',
  'NF_SAVE_SHAPE',
  // Envoie le texte de la note au fournisseur de suggestions : seulement juste après une vraie frappe
  'NF_INLINE_REQUEST'
])

export interface ReceivedPreviewMessage {
  message: PreviewMessage
  /** null : message de la fenêtre elle-même (Échap dans Monaco), accepté seulement si demandé. */
  frame: HTMLIFrameElement | null
}

// Jetons des derniers rendus, rangés par aperçu (« slot » : aperçu d'un CodeWorkspace, plein écran…).
// Une liste par aperçu : les rendus fréquents de l'un (frappe dans le code, aperçu caché sous le plein
// écran) ne font plus expirer le jeton d'un autre resté figé. Avant, une liste commune de 64 : après
// 64 rendus de l'aperçu caché, le plein écran perdait son jeton et toute sa saisie était refusée.
const MAX_TOKENS_PER_SLOT = 16
const MAX_SLOTS = 16
export const DEFAULT_PREVIEW_SLOT = 'main'
// Liste gardée sur la fenêtre de l'app : un rechargement à chaud de ce module (développement) la
// vidait, et tous les messages des aperçus déjà ouverts, saisies comprises, étaient refusés
// « sans jeton ». Les aperçus (origine opaque) n'ont pas accès à cette fenêtre.
const tokenHost = globalThis as unknown as { __nfPreviewTokenSlots?: Map<string, string[]> }
const slots: Map<string, string[]> =
  tokenHost.__nfPreviewTokenSlots ?? (tokenHost.__nfPreviewTokenSlots = new Map())

/** Jeton d'un nouveau rendu d'aperçu, gardé avec ceux du même aperçu (`slot`). */
export function issuePreviewToken(slot: string = DEFAULT_PREVIEW_SLOT): string {
  const token =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36)
  const list = slots.get(slot) ?? []
  list.push(token)
  if (list.length > MAX_TOKENS_PER_SLOT) list.shift()
  // L'aperçu rendu en dernier passe en fin d'ordre : on oublie d'abord celui rendu il y a le plus longtemps
  slots.delete(slot)
  slots.set(slot, list)
  if (slots.size > MAX_SLOTS) {
    const oldest = slots.keys().next().value
    if (oldest !== undefined) slots.delete(oldest)
  }
  return token
}

export function isPreviewToken(value: unknown): boolean {
  if (typeof value !== 'string' || value === '') return false
  for (const list of slots.values()) if (list.includes(value)) return true
  return false
}

/** Iframe d'aperçu de la fenêtre d'où vient un message, ou null. */
export function previewFrameOf(
  source: unknown,
  doc: Document = document
): HTMLIFrameElement | null {
  if (!source) return null
  for (const frame of Array.from(doc.querySelectorAll('iframe'))) {
    if (frame.hasAttribute(PREVIEW_FRAME_ATTR) && frame.contentWindow === source) return frame
  }
  return null
}

/** L'iframe affiche-t-elle cette note ? */
export function frameShowsFile(frame: HTMLIFrameElement | null, file: string | null): boolean {
  return !!frame && !!file && frame.getAttribute(PREVIEW_FRAME_ATTR) === file
}

// Un même message passe par plusieurs écouteurs : un seul avertissement
const reported = new WeakSet<object>()

function refuse(event: MessageEvent, type: string, reason: string): null {
  const key = event as unknown as object
  if (!reported.has(key)) {
    reported.add(key)
    console.warn('[Aperçu] message refusé', type, reason)
    try {
      window.api?.logPreviewRefusal?.(type, reason)?.catch(() => undefined)
    } catch (err) {
      console.debug('[Aperçu] journal', err)
    }
  }
  return null
}

function field(data: unknown, key: string): unknown {
  return data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, key)
    ? (data as Record<string, unknown>)[key]
    : undefined
}

/**
 * Message d'un aperçu relu, ou null. Les messages étrangers au protocole sont ignorés sans bruit (autres
 * scripts de la page) ; ceux du protocole venus d'ailleurs, sans jeton, sans geste ou mal formés sont refusés.
 */
export function receivePreviewMessage(
  event: MessageEvent,
  options: { allowSelf?: boolean; win?: Window } = {}
): ReceivedPreviewMessage | null {
  const type = claimedPreviewType(event.data)
  if (!type) return null
  const win = options.win ?? window
  const self = event.source === win
  const frame = self ? null : previewFrameOf(event.source, win.document)
  if (!frame && !(self && options.allowSelf)) return refuse(event, type, 'provenance inconnue')
  if (frame) {
    if (!isPreviewToken(field(event.data, PREVIEW_TOKEN_FIELD))) {
      return refuse(event, type, 'sans jeton')
    }
    if (GESTURE_TYPES.has(type) && field(event.data, PREVIEW_GESTURE_FIELD) !== true) {
      return refuse(event, type, 'sans geste')
    }
  }
  const message = readPreviewMessage(event.data)
  if (!message) return refuse(event, type, 'forme invalide')
  return { message, frame }
}
