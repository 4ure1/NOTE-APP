import {
  claimedPreviewType,
  readPreviewMessage,
  type PreviewMessage
} from '../../../shared/previewProtocol'

/**
 * Réception des messages des iframes d'aperçu : seulement d'une iframe d'aperçu de cette fenêtre (attribut
 * `data-nf-preview`, valeur = chemin de la note affichée), et seulement sous une forme du protocole
 * (`src/shared/previewProtocol.ts`). Les refus sont signalés dans la console.
 */
export const PREVIEW_FRAME_ATTR = 'data-nf-preview'

export interface ReceivedPreviewMessage {
  message: PreviewMessage
  /** null : message de la fenêtre elle-même (Échap dans Monaco), accepté seulement si demandé. */
  frame: HTMLIFrameElement | null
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
  }
  return null
}

/**
 * Message d'un aperçu relu, ou null. Les messages étrangers au protocole sont ignorés sans bruit (autres
 * scripts de la page) ; ceux du protocole venus d'ailleurs ou mal formés sont refusés.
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
  const message = readPreviewMessage(event.data)
  if (!message) return refuse(event, type, 'forme invalide')
  return { message, frame }
}
