import { notifyApiError } from './apiError'

// Erreur du fournisseur (non connecté, clé refusée…) : affichée une fois toutes les 5 minutes
let lastError = ''
let lastErrorAt = 0

// Diagnostic : les 5 premiers événements de chaque sorte, dans la console (terminal de développement)
const traced = new Map<string, number>()
function trace(what: string): void {
  const n = traced.get(what) || 0
  if (n >= 5) return
  traced.set(what, n + 1)
  console.warn('[Suggestion aperçu]', what)
}

/**
 * Demande de suggestion venue d'un aperçu (NF_INLINE_REQUEST) : interroge le fournisseur choisi dans
 * Extensions, puis renvoie la suite à cet aperçu (NF_INLINE_SUGGEST). Rien si les suggestions sont
 * désactivées.
 */
export async function answerPreviewInlineRequest(
  target: Window | null | undefined,
  request: { id: string; prefix: string; suffix: string },
  enabled: boolean
): Promise<void> {
  if (!enabled || !target || !window.api?.aiInlineComplete) {
    trace(enabled ? 'aperçu introuvable' : 'désactivée')
    return
  }
  trace('demande reçue de l’aperçu')
  try {
    const res = await window.api.aiInlineComplete({
      prefix: request.prefix,
      suffix: request.suffix,
      // Texte rédigé (pas de balises) : le fournisseur le traite comme une note Markdown
      language: 'markdown'
    })
    if (res.error) {
      const now = Date.now()
      if (res.error !== lastError || now - lastErrorAt > 5 * 60_000) {
        lastError = res.error
        lastErrorAt = now
        notifyApiError('Suggestion en ligne', res.error)
      }
      return
    }
    if (!res.text) {
      trace('réponse vide (aperçu)')
      return
    }
    trace('suggestion envoyée à l’aperçu')
    target.postMessage({ type: 'NF_INLINE_SUGGEST', id: request.id, text: res.text }, '*')
  } catch (err) {
    console.error('[Suggestion]', err)
  }
}
