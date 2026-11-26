/**
 * Envoi des messages de l'aperçu vers l'app (chantier 3b-2d). Le JavaScript d'une note tourne dans la même
 * page que le script de l'aperçu : il peut tout lui emprunter, sauf ce qui est posé avant lui et gardé dans
 * une fermeture. D'où cet émetteur, installé par le tout premier script du document :
 * - il garde le jeton du rendu (l'app refuse tout message sans un jeton qu'elle a émis) ;
 * - il ne marque « geste » qu'un message envoyé peu après un vrai clic ou une vraie touche dans l'aperçu
 *   (`isTrusted`, impossible à imiter par script) ;
 * - il prend au moment de l'installation les fonctions dont il se sert, pour qu'un script de la note ne
 *   puisse pas les remplacer et lire le jeton au passage.
 * Le script de la note peut appeler l'émetteur lui aussi : il n'obtient alors que ce qu'un vrai geste permet.
 */

/** Champs ajoutés par l'émetteur (mêmes noms en dur dans installPreviewSender, qui est autonome). */
export const PREVIEW_TOKEN_FIELD = '__nfToken'
export const PREVIEW_GESTURE_FIELD = '__nfGesture'
/** Nom de l'émetteur dans la page de l'aperçu. */
export const PREVIEW_SENDER = '__nfSend'

/**
 * Pose `window.__nfSend(message)`. Fonction autonome (aucun import, aucune constante externe) : sa source
 * est injectée dans l'iframe avant tout script de la note.
 */
export function installPreviewSender(win: Window, token: string, gestureMs: number): void {
  const apply = Reflect.apply
  const create = Object.create
  const define = Object.defineProperty
  const now = Date.now
  const target = win.parent
  const post = target.postMessage
  let lastGesture = -Infinity
  const mark = (event: Event): void => {
    if (event.isTrusted) lastGesture = apply(now, Date, [])
  }
  for (const type of ['pointerdown', 'mousedown', 'keydown', 'touchstart']) {
    win.addEventListener(type, mark, true)
  }
  const send = (message: Record<string, unknown>): void => {
    if (!message || typeof message !== 'object') return
    const out = create(null) as Record<string, unknown>
    for (const key in message) out[key] = message[key]
    out.__nfToken = token
    out.__nfGesture = apply(now, Date, []) - lastGesture <= gestureMs
    apply(post, target, [out, '*'])
  }
  define(win, '__nfSend', { value: send, writable: false, configurable: false })
}
